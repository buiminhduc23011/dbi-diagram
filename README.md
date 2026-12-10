# Flow Studio

Flow Studio is a multi-page flowchart editor built with ASP.NET Core 10, SQLite, SignalR, React, TypeScript, Ant Design, and React Flow.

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

Sign in with Google to open your projects. Each new Google account receives **My First Project**. Create a diagram from its project page. Two browsers signed in to the same account can open the same diagram. The editor workspace drawer switches between your projects. Shape and connection changes autosave, and disconnected browsers keep a local copy. Separate concurrent edits merge against the shared revision. An overlapping edit to the same property displays a save conflict and preserves the local copy for export.

Use **Simulate** to follow a path and choose decision branches. **Version history** records named snapshots. Restoring a snapshot creates an editable working copy. JSON preserves all pages, geometry, layers, metadata, and viewports. Mermaid import and export support flowchart node declarations and directed, optionally labeled connections in TB, TD, or LR orientation. PNG and SVG export the active canvas.

Use **Find a shape** (`Ctrl K` or `⌘ K`) to search visible shapes across all pages by label, type, or page name. Select a result to open its page and center the shape. On an empty page, choose **Linear process** or **Decision flow** to insert a connected, editable starter. Each insertion takes one undo step.

## Agent access through MCP

Agents can connect to the Streamable HTTP endpoint at `http://localhost:5080/mcp`
to manage projects, list, read, create, update, move, and snapshot diagrams.
The same personal token also authenticates the REST API, so an agent can use
project and diagram endpoints without a browser session. Diagram links open a
specific workspace with `/?diagram=<id>`. See [MCP setup and tool examples](docs/mcp.md)
for client configuration, document format, access controls, and integration tests.

## Publish

```sh
dotnet publish backend/FlowStudio.Api -c Release -o ./publish
cd publish
dotnet FlowStudio.Api.dll
```

Publishing installs the locked frontend dependencies, builds Vite assets, and places them in the API's wwwroot directory. Set ASPNETCORE_URLS for the listening address and ConnectionStrings__FlowStudio for the SQLite connection string. The default database is flow-studio.db in the working directory. Serve production over HTTPS so browsers can send the secure session cookie.

## Authentication and administration

Set `Auth__Google__ClientId` and `Auth__Google__ClientSecret` in the API environment. Register the public callback URL in Google Cloud, for example `http://localhost:5173/api/auth/google/callback` for Vite development. The callback path can be changed with `Auth__Google__CallbackPath`. Use `Auth__FrontendBaseUrl` when the SPA runs at a different public origin.

The administrator tab on `/login` accepts the initial credentials `ducne` / `202699`. Set `Auth__DefaultAdmin__Username` and `Auth__DefaultAdmin__Password` before the first startup to override them. For an existing installation, change the password in the security tab at `/admin`. On upgrade, existing diagrams and versions move into the administrator's **Legacy Diagrams** project.

Run `dotnet run --project backend/FlowStudio.Auth.Tests` to exercise OAuth with a simulated Google backchannel, including SignalR ownership and forced logout. Run `python tests/workspace_smoke.py` after the backend build to check legacy migration, projects, sessions and moderation against isolated databases.
