"""Integration checks against a real server and isolated SQLite database.
Run: dotnet build backend/FlowStudio.Api && python tests/mcp_smoke.py
"""
import http.cookiejar
import copy
import json
import os
from pathlib import Path
import socket
import shutil
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.request

DLL = Path(__file__).resolve().parents[1] / 'backend/FlowStudio.Api/bin/Debug/net10.0/FlowStudio.Api.dll'


def pages():
    return [{"id": "page1", "name": "Main", "nodes": [
        {"id": "start", "type": "shape", "position": {"x": 0, "y": 0},
         "width": 172, "height": 54,
         "data": {"shape": "terminal", "label": "Start", "fill": "#eaf1ff", "stroke": "#5884d9",
                  "fontSize": 14, "dashed": False, "layer": "main", "metadata": []}}],
        "edges": [], "layers": [{"id": "main", "name": "Default", "visible": True, "locked": False}],
        "viewport": {"x": 0, "y": 0, "zoom": 1}}]


class Server:
    def __init__(self, key=None, enabled=True, web_assets=False, initialize_db=None):
        self.client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        self.temp = tempfile.TemporaryDirectory()
        if web_assets:
            shutil.copytree(Path(__file__).resolve().parents[1] / 'frontend/dist', Path(self.temp.name) / 'wwwroot')
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0))
            port = s.getsockname()[1]
        self.url = f'http://127.0.0.1:{port}'
        env = dict(os.environ, ASPNETCORE_ENVIRONMENT='Development',
                   ConnectionStrings__FlowStudio=f'Data Source={self.temp.name}/test.db',
                   Mcp__PublicBaseUrl='https://flow.example', Mcp__Enabled=str(enabled).lower(),
                   Mcp__ApiKey=key or '')
        if initialize_db:
            initialize_db(Path(self.temp.name) / "test.db")
        self.log = open(Path(self.temp.name) / 'server.log', 'w+')
        self.process = subprocess.Popen(['dotnet', str(DLL), '--urls', self.url], cwd=self.temp.name,
                                        env=env, stdout=self.log, stderr=self.log,
                                        creationflags=subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0)
        for _ in range(100):
            try:
                if self.http('/api/auth/me')[0] == 401:
                    assert self.http('/api/auth/admin/login', {'username':'ducne','password':'202699'})[0] == 200
                    return
            except OSError:
                pass
            time.sleep(.1)
        self.close()
        raise RuntimeError('Server did not start')

    def close(self):
        self.process.terminate()
        self.process.wait(timeout=10)
        self.log.close()
        self.temp.cleanup()

    def http(self, path, body=None, headers=None, method=None):
        data = None if body is None else json.dumps(body).encode()
        request = urllib.request.Request(self.url + path, data=data, method=method,
                                         headers={'Content-Type': 'application/json', 'X-Requested-With':'XMLHttpRequest', **(headers or {})})
        try:
            response = self.client.open(request, timeout=10)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            text = response.read().decode()
            if 'text/event-stream' in response.headers.get('Content-Type', ''):
                text = next(line[6:] for line in text.splitlines() if line.startswith('data: '))
            try:
                result = json.loads(text)
            except ValueError:
                result = text
            return response.status, result

    def rpc(self, method, params=None, headers=None):
        return self.http('/mcp', {'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params or {}},
                         {'Accept': 'application/json, text/event-stream',
                          'MCP-Protocol-Version': '2025-11-25', **(headers or {})})

    def raw(self, path, body=None, headers=None, method=None):
        """Request without the login cookie or the X-Requested-With header."""
        data = None if body is None else json.dumps(body).encode()
        request = urllib.request.Request(self.url + path, data=data, method=method,
                                         headers={'Content-Type': 'application/json', **(headers or {})})
        try:
            response = urllib.request.urlopen(request, timeout=10)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            text = response.read().decode()
            try:
                result = json.loads(text)
            except ValueError:
                result = text
            return response.status, result

    def tool(self, tool_name, headers=None, **arguments):
        status, result = self.rpc('tools/call', {'name': tool_name, 'arguments': arguments}, headers=headers)
        assert status == 200, (status, result)
        assert 'error' not in result, result
        return result['result']


def content(result):
    assert not result.get('isError'), result
    return json.loads(result['content'][0]['text'])


class McpIntegration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = Server()

    @classmethod
    def tearDownClass(cls):
        cls.server.close()

    def create(self):
        return content(self.server.tool('create_diagram', title='Agent flow', pages=pages()))

    def test_initialize_and_tools(self):
        status, result = self.server.rpc('initialize', {'protocolVersion': '2025-11-25', 'capabilities': {},
                                                       'clientInfo': {'name': 'smoke', 'version': '1.0'}})
        self.assertEqual(status, 200)
        self.assertIn('tools', result['result']['capabilities'])
        _, listed = self.server.rpc('tools/list')
        tools = {t['name']: t for t in listed['result']['tools']}
        self.assertEqual(set(tools), {'list_projects', 'create_project', 'update_project', 'move_diagram',
                                      'list_diagrams', 'get_diagram', 'create_diagram', 'update_diagram',
                                      'create_snapshot'})
        self.assertIn('expectedUpdatedAt', tools['update_diagram']['inputSchema']['required'])
        self.assertIn('projectId', tools['update_diagram']['inputSchema']['properties'])
        self.assertIn('projectId', tools['create_diagram']['inputSchema']['properties'])

    def test_project_tools_and_move(self):
        doc = self.create()
        project = content(self.server.tool('create_project', name='AGV ↔ Slitter', color='#2563EB'))
        self.assertEqual(project['name'], 'AGV ↔ Slitter')
        self.assertEqual(project['url'], 'https://flow.example/projects/' + project['id'])
        listed = content(self.server.tool('list_projects'))
        self.assertTrue(any(p['id'] == project['id'] and p['diagramCount'] == 0 for p in listed))
        moved = content(self.server.tool('move_diagram', id=doc['id'], projectId=project['id']))
        self.assertEqual(moved['projectId'], project['id'])
        self.assertEqual(content(self.server.tool('get_diagram', id=doc['id']))['projectId'], project['id'])
        self.assertEqual(content(self.server.tool('list_projects'))[0]['diagramCount'], 1)
        other = content(self.server.tool('create_project', name='Second'))
        updated = content(self.server.tool('update_diagram', id=doc['id'], title='Moved', pages=doc['pages'],
                                           expectedUpdatedAt=content(self.server.tool('get_diagram', id=doc['id']))['updatedAt'],
                                           projectId=other['id']))
        self.assertEqual(updated['projectId'], other['id'])
        archived = content(self.server.tool('update_project', id=project['id'], name=project['name'],
                                            description=project.get('description'), color=project.get('color'), isArchived=True))
        self.assertTrue(archived['isArchived'])
        self.assertFalse(any(p['id'] == project['id'] for p in content(self.server.tool('list_projects'))))
        self.assertTrue(self.server.tool('move_diagram', id=doc['id'],
                                         projectId='00000000-0000-0000-0000-000000000001')['isError'])

    def test_create_read_update_snapshot_and_conflict(self):
        doc = self.create()
        self.assertEqual(doc['url'], 'https://flow.example/?diagram=' + doc['id'])
        self.assertEqual(content(self.server.tool('get_diagram', id=doc['id']))['pages'], pages())
        snapshot = content(self.server.tool('create_snapshot', id=doc['id'], commitMessage='Before edit'))
        self.assertEqual(snapshot['versionNumber'], 1)
        changed = copy.deepcopy(doc['pages'])
        changed[0]['nodes'][0]['data']['label'] = 'Updated'
        updated = content(self.server.tool('update_diagram', id=doc['id'], title='Changed', pages=changed,
                                           expectedUpdatedAt=doc['updatedAt']))
        self.assertNotEqual(updated['updatedAt'], doc['updatedAt'])
        stale = self.server.tool('update_diagram', id=doc['id'], title='Stale', pages=pages(), expectedUpdatedAt=doc['updatedAt'])
        self.assertTrue(stale['isError'])
        _, remote = self.server.http('/api/diagrams/' + doc['id'])
        self.assertEqual(remote['title'], 'Changed')
        _, versions = self.server.http('/api/diagrams/' + doc['id'] + '/versions')
        self.assertEqual(json.loads(versions[0]['pagesJson']), pages())
        self.assertTrue(any(d['id'] == doc['id'] for d in content(self.server.tool('list_diagrams'))))

    def test_invalid_graphs_rejected_by_both_transports(self):
        variants = [None, [], [{}]]
        bad = pages(); bad[0]['edges'] = [{'id': 'broken', 'source': 'start', 'target': 'missing'}]; variants.append(bad)
        bad = pages(); bad[0]['nodes'].append(copy.deepcopy(bad[0]['nodes'][0])); variants.append(bad)
        bad = pages(); bad[0]['nodes'][0]['data']['layer'] = 'missing'; variants.append(bad)
        bad = pages(); bad[0]['viewport']['zoom'] = 0; variants.append(bad)
        for invalid in variants:
            with self.subTest(invalid=invalid):
                self.assertTrue(self.server.tool('create_diagram', title='Invalid', pages=invalid)['isError'])
                status, _ = self.server.http('/api/diagrams', {'title': 'Invalid', 'pagesJson': json.dumps(invalid)})
                self.assertEqual(status, 400)

    def test_missing_diagram_and_invalid_snapshot(self):
        self.assertTrue(self.server.tool('get_diagram', id='00000000-0000-0000-0000-000000000001')['isError'])
        doc = self.create()
        self.assertTrue(self.server.tool('create_snapshot', id=doc['id'], commitMessage='')['isError'])

    def test_origin_and_host_checks(self):
        self.assertEqual(self.server.rpc('tools/list', headers={'Origin': 'https://evil.example'})[0], 403)
        self.assertEqual(self.server.rpc('tools/list', headers={'Host': 'evil.example'})[0], 403)
        self.assertEqual(self.server.rpc('tools/list', headers={'Origin': 'http://localhost:5173'})[0], 200)

    def test_key_and_disable_configuration(self):
        server = Server(key='integration-test-key')
        try:
            self.assertEqual(server.rpc('tools/list')[0], 401)
            self.assertEqual(server.rpc('tools/list', headers={'Authorization': 'Bearer wrong'})[0], 401)
            self.assertEqual(server.rpc('tools/list', headers={'Authorization': 'Bearer integration-test-key'})[0], 200)
        finally:
            server.close()
        server = Server(enabled=False)
        try:
            self.assertEqual(server.rpc('tools/list')[0], 404)
        finally:
            server.close()


if __name__ == '__main__':
    unittest.main(verbosity=2)
