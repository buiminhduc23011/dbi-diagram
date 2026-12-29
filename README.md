<p align="center">
  <img src="docs/images/hero.svg" alt="dbi-diagram" width="100%">
</p>

<p align="center"><img alt=".NET 10" src="https://img.shields.io/badge/.NET%2010-512BD4?style=for-the-badge&logo=dotnet&logoColor=white"> <img alt="React · TypeScript" src="https://img.shields.io/badge/React%20·%20TypeScript-61DAFB?style=for-the-badge&logo=react&logoColor=white"> <img alt="SignalR · MCP" src="https://img.shields.io/badge/SignalR%20·%20MCP-0B1F4B?style=for-the-badge"> <img alt="Self-hosted" src="https://img.shields.io/badge/Self--hosted-059669?style=for-the-badge"></p>

---

# Flow Studio

**A multi-page flowchart and diagram editor for technical teams — with workspaces, version history, real-time sync, and agent access through MCP.**

Flow Studio is a self-hosted web application built with ASP.NET Core 10, SQLite, SignalR, React, TypeScript, Ant Design, and React Flow. It is English-first, with a Vietnamese interface switch available on the login, workspace, editor, and admin screens.

![Flow Studio workspace](docs/screenshots/workspace.webp)

[Workspace](docs/screenshots/workspace.webp) · [Diagram editor](docs/screenshots/editor.webp) · [Mobile dark mode](docs/screenshots/mobile-dark.webp)

## Screenshots

<p align="center"><img src="docs/screenshots/editor.webp" alt="Flow Studio — trình vẽ đa trang" width="100%"></p>

<p align="center"><em>Flow Studio — trình vẽ đa trang</em></p>

<p align="center"><img src="docs/screenshots/mobile-dark.webp" alt="Flow Studio — giao diện mobile dark mode" width="100%"></p>

<p align="center"><em>Flow Studio — giao diện mobile dark mode</em></p>

<p align="center"><img src="docs/screenshots/workspace.webp" alt="Flow Studio — workspace dự án" width="100%"></p>

<p align="center"><em>Flow Studio — workspace dự án</em></p>

## Highlights

### Workspace and projects

- Sign in with Google or a local administrator account. Each account receives its own **My First Project** and keeps projects and diagrams private.
- Choose from templates, start from a blank diagram, star important items, archive completed projects, and search titles with or without Vietnamese accents using `Ctrl K` or `⌘ K`.
- Switch between grid view with live geometry previews and list view with more metadata.
- Share a direct link such as `/?diagram=<id>&page=<pageId>`; links respect existing permissions.

### Multi-page diagram editor

- Build flowcharts, system diagrams, and technical workflows across multiple pages with layers, metadata, layers visibility, and locking.
- Drag from the palette, double-click the canvas, press `/`, or drag a connector into empty space to add blocks quickly.
- Search visible blocks, metadata, protocols, and endpoints across pages with `Ctrl K` / `⌘ K`. Prefix a query with `>` to run commands.
- Simulate a path and choose decision branches to walk through a process.
- Save named snapshots in **Version history**, preview any snapshot, and restore with a safety snapshot and undo support.
- Autosave and sync changes across browsers signed in to the same account. Pending drafts are kept separately from the last synced revision; on conflict, save a copy or download JSON.
- Import JSON as a new diagram or import Mermaid flowcharts as a new page. Export the active page as editable SVG or high-resolution PNG, with optional transparent background and hidden layers omitted.

### Agent and automation access

- Streamable HTTP MCP endpoint at `http://localhost:5080/mcp`.
- Manage projects and list, read, create, update, move, and snapshot diagrams from an agent.
- Personal tokens authenticate both MCP and the REST API without needing a browser session.
- See [MCP setup and tool examples](docs/mcp.md) for client configuration, document format, access control, and integration tests.

### Administration

- Local administrator accounts and optional Google OAuth.
- Block or remove user accounts, manage access, and change the administrator password from `/admin`.
- Production uses cookie-based sessions and should be served over HTTPS.

## Run locally

Use a .NET SDK that targets .NET 10, the ASP.NET Core 10 runtime, and Node.js 22 or later.

```sh
dotnet run --project backend/FlowStudio.Api
```

In a second terminal:

```sh
cd frontend
npm ci
npm run dev
```

Open <http://localhost:5173>. Vite proxies API and SignalR requests to port `5080`. The API applies EF migrations at startup, and Swagger UI is available at <http://localhost:5080/swagger> in Development.

## Configure authentication

Set `Auth__Google__ClientId` and `Auth__Google__ClientSecret` to enable Google sign-in, and register the callback URL in Google Cloud (for example `http://localhost:5173/api/auth/google/callback` in Vite development). Use `Auth__FrontendBaseUrl` when the SPA runs on a different public origin.

For a new database, set `Auth__DefaultAdmin__Username` and `Auth__DefaultAdmin__Password` before the first startup. Existing accounts keep their password; change it in **Đổi mật khẩu** at `/admin`.

## Publish

Back up the database before applying migrations. Set `ConnectionStrings__FlowStudio` to a database outside the publish directory, and configure `Auth__DefaultAdmin__Password` through the host secret store for a new production database.

```sh
dotnet publish backend/FlowStudio.Api -c Release -r win-x64 --self-contained true -o ./publish-win64
```

Publishing installs locked frontend dependencies, builds Vite assets into the API's `wwwroot`, and produces a self-contained Windows x64 build. Set `ASPNETCORE_URLS` for the listening address and serve production over HTTPS.

## Verification

```sh
dotnet build backend/FlowStudio.sln
dotnet run --project backend/FlowStudio.Auth.Tests
npm --prefix frontend ci
npm --prefix frontend run build
python tests/workspace_smoke.py
python tests/mcp_smoke.py
python tests/workspace_browser_smoke.py
python tests/mcp_browser_smoke.py
```

Browser tests require the Python `playwright` package, Microsoft Edge, and a fresh frontend build. Each integration suite uses an isolated temporary database.

## Documentation

- [MCP setup and tool reference](docs/mcp.md)
- [Workspace and editor guide (Vietnamese)](docs/ux-workspace.md)

---

<p align="center"><img src="docs/images/dbi-logo.png" alt="DBI" height="36"> <strong>DBI</strong> · <a href="https://dbivn.com">dbivn.com</a></p>
