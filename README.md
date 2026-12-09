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

The first visit opens an editable order-fulfillment example. Use **Workspace** to create or open diagrams. Two browsers can collaborate by opening the same diagram from this menu. Shape and connection changes autosave, and disconnected browsers keep a local copy. Separate concurrent edits merge against the shared revision. An overlapping edit to the same property displays a save conflict and preserves the local copy for export.

Use **Simulate** to follow a path and choose decision branches. **Version history** records named snapshots. Restoring a snapshot creates an editable working copy. JSON preserves all pages, geometry, layers, metadata, and viewports. Mermaid import and export support flowchart node declarations and directed, optionally labeled connections in TB, TD, or LR orientation. PNG and SVG export the active canvas.

Use **Find a shape** (`Ctrl K` or `⌘ K`) to search visible shapes across all pages by label, type, or page name. Select a result to open its page and center the shape. On an empty page, choose **Linear process** or **Decision flow** to insert a connected, editable starter. Each insertion takes one undo step.

## Agent access through MCP

Agents can connect to the Streamable HTTP endpoint at `http://localhost:5080/mcp`
to list, read, create, update, and snapshot diagrams. Diagram links now open a
specific workspace with `/?diagram=<id>`. See [MCP setup and tool examples](docs/mcp.md)
for client configuration, document format, access controls, and integration tests.

## Publish

```sh
dotnet publish backend/FlowStudio.Api -c Release -o ./publish
cd publish
dotnet FlowStudio.Api.dll
```

Publishing installs the locked frontend dependencies, builds Vite assets, and places them in the API's wwwroot directory. Set ASPNETCORE_URLS for the listening address and ConnectionStrings__FlowStudio for the SQLite connection string. The default database is flow-studio.db in the working directory. Workspaces use a shared access model in which connected clients can list, edit, and delete diagrams.
