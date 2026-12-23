# Flow Studio

Flow Studio is a multi-page flowchart editor built with ASP.NET Core 10, SQLite, SignalR, React, TypeScript, Ant Design, and React Flow.

Flow Studio is an English-first multi-page flowchart editor: the interface defaults to English and can be switched to Vietnamese from the language menu on the login, workspace, editor and admin screens. The choice is saved in the browser.

[Ghi chú thiết kế, hướng dẫn sử dụng và kiểm thử bằng tiếng Việt](docs/ux-workspace.md)

[Workspace](docs/screenshots/workspace.webp) · [Diagram editor](docs/screenshots/editor.webp) · [Mobile dark mode](docs/screenshots/mobile-dark.webp)

## Run locally

Use a .NET SDK that can target .NET 10, the ASP.NET Core 10 runtime, and Node.js 22 or later. From the repository root, start the API in one terminal.

```sh
dotnet run --project backend/FlowStudio.Api
```

Start Vite in a second terminal.

```sh
cd frontend
npm ci
npm run dev
```

Open [Flow Studio](http://localhost:5173). Vite proxies API and SignalR requests to port 5080. The API applies its EF migration at startup. [Swagger UI](http://localhost:5080/swagger) is available in Development.

## Workspaces

Sign in with Google to open your projects. Each new Google account receives **My First Project**. Choose a template, start with a blank diagram, star important items, or archive completed projects. Search titles with or without Vietnamese accents using `Ctrl K` or `⌘ K`. Grid view shows geometry previews for visible cards. List view shows more metadata. A link such as `/?diagram=<id>&page=<pageId>` opens a specific page for the diagram owner. Copying a link preserves the existing permissions.

The editor autosaves and syncs changes across browsers signed in to the same account. A pending draft is kept separately from the last synced revision when browser storage allows it. On a conflict, save a copy or download JSON. Reopening a document with a pending draft offers recovery into a new diagram. A network connection is needed to authenticate and initially load the workspace.

In the editor, use `Ctrl K` or `⌘ K` to search visible blocks, metadata, protocols and endpoints across pages. Prefix a query with `>` to search commands. Double-click the canvas or press `/` to insert a block. Press `?` to see shortcuts. **Mô phỏng** lets you follow a path and choose decision branches. **Lịch sử phiên bản** saves named snapshots. Preview any snapshot before restoring all pages. Restoration saves a safety snapshot of the current state and supports undo.

JSON preserves all pages, geometry, layers, metadata, and viewports. Importing JSON creates a new diagram. Importing a Mermaid file adds a new page. The Mermaid panel edits the current page and supports a subset of flowchart syntax with node declarations and directed, optionally labeled connections in TB, TD, or LR orientation.

PNG and SVG export the visible layers on the active page with an optional transparent background. The SVG uses editable shapes, paths and text. PNG normally renders at 2×, scaling down for large pages to stay within browser canvas limits. Both omit hidden layers, their connections and internal JSON payloads. Check visible labels and endpoint addresses before sharing an image.

## Agent access through MCP

Agents can connect to the Streamable HTTP endpoint at `http://localhost:5080/mcp`
to manage projects, list, read, create, update, move, and snapshot diagrams.
The same personal token also authenticates the REST API, so an agent can use
project and diagram endpoints without a browser session. Diagram links open a
specific workspace with `/?diagram=<id>`. See [MCP setup and tool examples](docs/mcp.md)
for client configuration, document format, access controls, and integration tests.

## Publish

For a new production database set `Auth__DefaultAdmin__Password` through the host secret store before starting the app. Set `ConnectionStrings__FlowStudio` to a database outside the publish directory. Back up the database before applying migrations. The production instance behind a local proxy uses a self-contained Windows x64 build.

```sh
dotnet publish backend/FlowStudio.Api -c Release -r win-x64 --self-contained true -o ./publish-win64
```

Publishing installs the locked frontend dependencies, builds Vite assets, and places them in the API's wwwroot directory. Set ASPNETCORE_URLS for the listening address and ConnectionStrings__FlowStudio for the SQLite connection string. The default database is flow-studio.db in the working directory. Serve production over HTTPS so browsers can send the secure session cookie.

## Authentication and administration

Set `Auth__Google__ClientId` and `Auth__Google__ClientSecret` in the API environment. Register the public callback URL in Google Cloud, for example `http://localhost:5173/api/auth/google/callback` for Vite development. The callback path can be changed with `Auth__Google__CallbackPath`. Use `Auth__FrontendBaseUrl` when the SPA runs at a different public origin.

The single form on `/login` accepts local administrator accounts. Google appears when the server has a configured OAuth provider. New **Development** databases default to `ducne` / `202699`. Set `Auth__DefaultAdmin__Username` and `Auth__DefaultAdmin__Password` before the first startup to override them. Existing accounts retain their password. Change it in **Đổi mật khẩu** at `/admin`. On upgrade from the original schema, existing diagrams and versions move into the administrator's **Legacy Diagrams** project.

## Verification

Run the following from the repository root. Browser tests require the Python `playwright` package, Microsoft Edge and a fresh frontend build. Each integration suite uses an isolated temporary database. The OAuth tests simulate Google's backchannel.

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
