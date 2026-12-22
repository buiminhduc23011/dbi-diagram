"""Exercise the ownership migration and workspace APIs against temporary SQLite databases."""
from contextlib import closing
import json
import sqlite3
import unittest
import uuid
from pathlib import Path

from mcp_smoke import Server, pages


def legacy_database(path):
    with closing(sqlite3.connect(path)) as db, db:
        db.executescript("""
            CREATE TABLE __EFMigrationsHistory(MigrationId TEXT PRIMARY KEY,ProductVersion TEXT NOT NULL);
            INSERT INTO __EFMigrationsHistory VALUES('20260101000000_InitialSchema','10.0.16');
            CREATE TABLE Diagrams(Id TEXT PRIMARY KEY,Title TEXT,Description TEXT,SchemaVersion TEXT,PagesJson TEXT,CreatedAt TEXT,UpdatedAt TEXT);
            CREATE TABLE Versions(Id TEXT PRIMARY KEY,DiagramId TEXT REFERENCES Diagrams(Id) ON DELETE CASCADE,VersionNumber INTEGER,CommitMessage TEXT,PagesJson TEXT,CreatedAt TEXT);
            CREATE UNIQUE INDEX IX_Versions_DiagramId_VersionNumber ON Versions(DiagramId,VersionNumber);
        """)
        diagram = str(uuid.uuid4()).upper()
        db.execute("INSERT INTO Diagrams VALUES(?, 'Legacy', NULL,'1.0',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",(diagram,json.dumps(pages())))
        db.execute("INSERT INTO Versions VALUES(?,?,1,'Original',?,CURRENT_TIMESTAMP)",(str(uuid.uuid4()).upper(),diagram,json.dumps(pages())))


class WorkspaceTests(unittest.TestCase):
    def test_stars_and_bounded_previews(self):
        s = Server()
        self.addCleanup(s.close)
        data = pages()
        first = data[0]
        first["nodes"][0]["data"]["payload"] = "sensitive payload"
        first["layers"].append(dict(id="hidden", name="Private", visible=False, locked=False))
        first["nodes"].append(dict(first["nodes"][0], id="private",
            data=dict(first["nodes"][0]["data"], layer="hidden")))
        first["edges"].append(dict(id="wire", source="start", target="private"))
        doc = s.http('/api/diagrams', dict(title="Preview", pagesJson=json.dumps(data)))[1]
        diagram = '/api/diagrams/' + doc['id']
        project = '/api/projects/' + doc['projectId']
        for path in [diagram, project]:
            self.assertFalse(s.http(path)[1]['isStarred'])
            self.assertEqual(s.http(path+'/star', {'isStarred':True}, method='PATCH')[0], 204)
            self.assertTrue(s.http(path)[1]['isStarred'])
        self.assertEqual(s.http(diagram)[1]['updatedAt'], doc['updatedAt'])
        self.assertTrue(s.http(project)[1]['diagrams'][0]['isStarred'])
        url = '/api/diagrams/previews?ids=' + doc['id']
        self.assertEqual(s.raw(url)[0], 401)
        self.assertEqual(s.http(url + ('&ids='+doc['id'])*12)[0], 400)
        self.assertEqual(s.http(url)[1], [dict(id=doc['id'],pageCount=1,
            nodes=[dict(x=0,y=0,w=172,h=54,shape='terminal')],edges=[])])

    def test_version_summaries_and_revision_guard(self):
        s = Server()
        self.addCleanup(s.close)
        data = dict(title="Release", pagesJson=json.dumps(pages()))
        doc = s.http("/api/diagrams", data)[1]
        other = s.http("/api/diagrams", data)[1]
        path = "/api/diagrams/" + doc["id"]
        versions = path + "/versions"
        payload = dict(commitMessage="Reviewed", expectedUpdatedAt=doc["updatedAt"])
        status, version = s.http(versions, payload)
        self.assertEqual(status, 200)
        self.assertEqual(s.http(versions+"?summary=true")[1], [
            {k:version[k] for k in ("id","versionNumber","commitMessage","createdAt")}])
        self.assertEqual(s.http(versions+"/"+version["id"])[1], version)
        self.assertEqual(s.raw(versions+"/"+version["id"])[0], 401)
        self.assertEqual(s.http("/api/diagrams/"+other["id"]+"/versions/"+version["id"])[0], 404)
        self.assertEqual(s.http(path, dict(data, title="Changed"), method="PUT")[0], 200)
        self.assertEqual(s.http(versions, payload)[0], 409)
        self.assertEqual(len(s.http(versions)[1]), 1)
        invalid = pages()
        invalid[0]["nodes"][0]["data"]["protocol"] = ["GET"]
        self.assertEqual(s.http(path, dict(data, pagesJson=json.dumps(invalid)), method="PUT")[0], 400)

    def test_migration_projects_and_moderation(self):
        s=Server(initialize_db=legacy_database)
        self.addCleanup(s.close)
        status,projects=s.http('/api/projects')
        self.assertEqual(status,200)
        self.assertEqual(projects[0]['name'],'Legacy Diagrams')
        old=projects[0]['id']
        status,project=s.http('/api/projects/'+old)
        self.assertEqual(status,200,project)
        diagram=project['diagrams'][0]['id']
        self.assertEqual(project['diagrams'][0]['pageCount'],1)
        self.assertEqual(s.http(f'/api/diagrams/{diagram}/versions')[1][0]['commitMessage'],'Original')
        new=s.http('/api/projects',{'name':'New','color':'#000000'})[1]['id']
        self.assertEqual(s.http(f'/api/diagrams/{diagram}/move',{'targetProjectId':new},method='PATCH')[0],200)
        self.assertEqual(s.http('/api/projects/'+new,{'name':'Archived','isArchived':True},method='PUT')[0],200)
        self.assertEqual(s.http('/api/projects?archived=true')[1][0]['id'],new)
        other=str(uuid.uuid4()).upper()
        foreign=str(uuid.uuid4()).upper()
        foreign_doc=str(uuid.uuid4()).upper()
        with closing(sqlite3.connect(Path(s.temp.name)/'test.db')) as db, db:
            db.execute("INSERT INTO Users(Id,AuthProvider,GoogleSub,Email,DisplayName,Role,Status,SecurityStamp,CreatedAt) VALUES(?,'Google','other','other@example.test','Other','User','Active','other',CURRENT_TIMESTAMP)",(other,))
            db.execute("INSERT INTO Projects(Id,OwnerId,Name,Description,Color,IsArchived,CreatedAt,UpdatedAt) VALUES(?,?,'Other',NULL,'#2563EB',0,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",(foreign,other))
            db.execute('INSERT INTO Diagrams(Id,Title,Description,SchemaVersion,PagesJson,CreatedAt,UpdatedAt,OwnerId,ProjectId) SELECT ?,Title,Description,SchemaVersion,PagesJson,CreatedAt,UpdatedAt,?,? FROM Diagrams LIMIT 1',(foreign_doc,other,foreign))
        for path in ['/api/projects/'+foreign,'/api/diagrams/'+foreign_doc]:
            self.assertEqual(s.http(path+'/star',{'isStarred':True},method='PATCH')[0],404)
        self.assertEqual(s.http('/api/diagrams/'+foreign_doc+'/versions?summary=true')[0],404)
        self.assertEqual(s.http('/api/diagrams/previews?ids='+foreign_doc)[1],[])
        self.assertEqual(s.http('/api/diagrams?archived=false')[1],[])
        self.assertEqual(s.http('/api/diagrams?archived=true')[1][0]['id'],diagram)
        for path in ['/api/projects/'+foreign,'/api/diagrams/'+foreign_doc,'/api/diagrams/'+foreign_doc+'/versions']:
            self.assertEqual(s.http(path)[0],404)
        self.assertTrue(s.tool('get_diagram',id=foreign_doc)['isError'])
        self.assertEqual(s.http(f'/api/diagrams/{diagram}/move',{'targetProjectId':foreign},method='PATCH')[0],404)
        admin=s.http('/api/auth/me')[1]['id']
        self.assertEqual(s.http(f'/api/admin/users/{admin}/block',{})[0],400)
        self.assertEqual(s.http(f'/api/admin/users/{admin}',method='DELETE')[0],400)
        path='/api/admin/users/'+other
        self.assertEqual(s.http(path+'/block',{'reason':'test'})[0],204)
        self.assertEqual(s.http('/api/admin/users?status=Blocked')[1]['total'],1)
        self.assertEqual(s.http(path+'/unblock',{})[0],204)
        self.assertEqual(s.http(path+'?banEmail=true',method='DELETE')[0],204)
        email=s.http('/api/admin/blocked-emails')[1][0]
        self.assertEqual(email['email'],'other@example.test')
        self.assertEqual(s.http('/api/admin/blocked-emails/'+email['id'],method='DELETE')[0],204)
        self.assertEqual(s.http('/api/admin/audit-logs')[1]['total'],4)
        self.assertEqual(s.http('/api/projects/'+new,method='DELETE')[0],204)
        with closing(sqlite3.connect(Path(s.temp.name)/'test.db')) as db, db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM Versions').fetchone()[0],0)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM Diagrams').fetchone()[0],0)
            self.assertFalse(db.execute('PRAGMA foreign_key_check').fetchall())

    def test_sessions_tokens_and_login_limit(self):
        s=Server(key='configured')
        self.addCleanup(s.close)
        token=s.http('/api/auth/tokens',{'name':'Test'})[1]['token']
        headers={'Authorization':'Bearer '+token}
        self.assertEqual(s.rpc('tools/list',headers=headers)[0],200)
        # The same personal token authenticates the REST API, without a cookie
        # or the browser CSRF header.
        self.assertEqual(s.raw('/api/projects')[0],401)
        self.assertEqual(s.raw('/api/projects',{'name':'No csrf'},method='POST')[0],403)
        self.assertEqual(s.raw('/api/auth/logout',{},headers=headers,method='POST')[0],204)
        self.assertEqual(s.raw('/api/projects',headers=headers)[0],200)
        status,project=s.raw('/api/projects',{'name':'AGV ↔ Slitter','color':'#2563EB'},headers=headers)
        self.assertEqual(status,200,project)
        status,doc=s.raw('/api/diagrams',{'title':'Agent diagram','pagesJson':json.dumps(pages())},headers=headers)
        self.assertIn(status,(200,201),doc)
        status,moved=s.raw(f"/api/diagrams/{doc['id']}/move",{'targetProjectId':project['id']},headers=headers,method='PATCH')
        self.assertEqual(status,200,moved)
        self.assertEqual(moved['projectId'],project['id'])
        self.assertTrue(any(p['id']==project['id'] for p in
                            json.loads(s.tool('list_projects',headers=headers)['content'][0]['text'])))
        tid=s.http('/api/auth/tokens')[1][0]['id']
        self.assertEqual(s.http('/api/auth/tokens/'+tid,method='DELETE')[0],204)
        self.assertEqual(s.rpc('tools/list',headers=headers)[0],401)
        self.assertEqual(s.raw('/api/projects',headers=headers)[0],401)
        self.assertEqual(s.http('/api/auth/admin/change-password',{'currentPassword':'202699','newPassword':'test-password'})[0],204)
        self.assertEqual(s.http('/api/auth/logout',{})[0],204)
        self.assertEqual(s.http('/api/auth/me')[0],401)
        for i in range(5):
            self.assertEqual(s.http('/api/auth/admin/login',{'username':'ducne','password':'wrong'})[0],401)
        self.assertEqual(s.http('/api/auth/admin/login',{'username':'ducne','password':'test-password'})[0],429)


if __name__=='__main__':
    unittest.main(verbosity=2)
