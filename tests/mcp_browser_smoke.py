"""Optional browser integration test; requires Python Playwright and Microsoft Edge.
Build backend and frontend first, then: python tests/mcp_browser_smoke.py
"""
from playwright.sync_api import sync_playwright, expect
from mcp_smoke import Server, content, pages
import traceback
import json
import time


server = Server(web_assets=True)
try:
    doc = content(server.tool('create_diagram', title='MCP browser test', pages=pages()))
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel='msedge', headless=True)
        try:
            page = browser.new_page()
            errors = []
            joined = set()
            joining = set()
            def watch_socket(socket):
                def sent(payload):
                    for chunk in str(payload).split('\x1e'):
                        if chunk:
                            frame = json.loads(chunk)
                            if frame.get('target') == 'Join':
                                joining.add(frame.get('invocationId'))
                def received(payload):
                    for chunk in str(payload).split('\x1e'):
                        if chunk:
                            frame = json.loads(chunk)
                            if frame.get('type') == 3 and frame.get('invocationId') in joining and 'error' not in frame:
                                joined.add(frame['invocationId'])
                socket.on('framesent', sent)
                socket.on('framereceived', received)
            page.on('websocket', watch_socket)
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto(server.url + '/?diagram=' + doc['id'])
            page.get_by_label('Username').fill('ducne')
            page.get_by_label('Password',exact=True).fill('202699')
            page.get_by_role('button',name='Sign in').click()
            expect(page.locator('.react-flow__node')).to_contain_text('Start', timeout=20000)
            print('PASS: opened diagram link', flush=True)
            deadline = time.monotonic() + 15
            while not joined and time.monotonic() < deadline:
                page.wait_for_timeout(100)
            assert joined, 'Editor did not join the SignalR diagram group'
            current = content(server.tool('get_diagram', id=doc['id']))
            changed = current['pages']
            changed[0]['nodes'][0]['data']['label'] = 'Updated by MCP'
            content(server.tool('update_diagram', id=doc['id'], title=current['title'], pages=changed,
                                expectedUpdatedAt=current['updatedAt']))
            expect(page.locator('.react-flow__node')).to_contain_text('Updated by MCP', timeout=15000)
            print('PASS: realtime update', flush=True)
            page.reload()
            expect(page.locator('.react-flow__node')).to_contain_text('Updated by MCP', timeout=15000)
            assert '?diagram=' + doc['id'] in page.url
            assert len(server.http('/api/diagrams')[1]) == 1, 'Opening a link created an extra diagram'
            page.goto(server.url + '/?diagram=00000000-0000-0000-0000-000000000001')
            expect(page.get_by_text('Cannot open the diagram')).to_be_visible()
            page.wait_for_timeout(1000)
            assert len(server.http('/api/diagrams')[1]) == 1, 'Failed link triggered autosave'
            page.goto(server.url+'/projects')
            page.get_by_role('button',name='New project',exact=True).click()
            page.get_by_label('Project name').fill('Browser project')
            page.get_by_role('dialog').get_by_role('button',name='Create project').click()
            expect(page.get_by_role('heading', name='Browser project')).to_be_visible()
            page.get_by_role('button',name='New diagram', exact=True).first.click()
            page.get_by_role('dialog').get_by_role('button', name='Create diagram').click()
            expect(page.locator('.doc-title')).to_contain_text('New diagram')
            page.goto(server.url+'/admin')
            expect(page.get_by_role('heading',name='System administration')).to_be_visible()
            expect(page.get_by_role('cell',name='Local')).to_be_visible()
            assert not errors, errors
            print('PASS: deep link, MCP-to-web SignalR update, reload, missing link without autosave, no browser errors')
        except Exception:
            traceback.print_exc()
            raise
        finally:
            browser.close()
finally:
    server.close()
