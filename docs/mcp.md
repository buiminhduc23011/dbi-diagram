# Use Flow Studio from an agent

Flow Studio serves MCP Streamable HTTP at `/mcp`, using the official
[MCP C# SDK](https://github.com/modelcontextprotocol/csharp-sdk/tree/v1.4.2).
It uses stateless requests; legacy SSE transport and stdio are not exposed.
An agent needs an MCP client connection, not just the web editor URL.

## Local connection

Start the API and frontend as described in the README. Configure your agent's
MCP client with HTTP URL `http://localhost:5080/mcp`. A common client configuration
looks like this (the exact keys depend on the client):

```json
{
  "mcpServers": {
    "flow-studio": {
      "type": "http",
      "url": "http://localhost:5080/mcp"
    }
  }
}
```

The client discovers these nine tools:

| Tool | Arguments | Result |
| --- | --- | --- |
| `list_projects` | Optional `q`, `includeArchived` | IDs, names, colors, diagram counts, web links |
| `create_project` | `name`, optional `description`, `color` | Created project and web link |
| `update_project` | `id`, `name`, optional `description`, `color`, `isArchived` | Updated project; set `isArchived` to archive |
| `move_diagram` | `id`, `projectId` | Diagram moved into the project |
| `list_diagrams` | Optional `limit` (1–100), `offset`, `projectId` | IDs, titles, projects, revisions, web links |
| `get_diagram` | `id` | Full pages, title, project, `updatedAt`, web link |
| `create_diagram` | `title`, `pages`, optional `projectId` | Created diagram and web link |
| `update_diagram` | `id`, `title`, `pages`, `expectedUpdatedAt`, optional `projectId` | Updated diagram; `projectId` moves it |
| `create_snapshot` | `id`, `commitMessage` | Snapshot ID and version number |

Example instruction to an agent:

> Use Flow Studio to create a diagram named Order processing. Include Start,
> Check stock, and a decision with Yes leading to Ship order and No leading to
> Notify customer. Space the nodes so the labels do not overlap. Return the
> diagram's web link.

## Data and editing

`pages` is a JSON array, not a JSON-encoded string. Unlike the REST API's
`pagesJson`, MCP exposes the parsed document directly. A minimal example:

```json
{
  "title": "Example",
  "pages": [{
    "id": "main-page",
    "name": "Main",
    "direction": "TB",
    "layers": [{"id": "main", "name": "Default layer", "visible": true, "locked": false}],
    "viewport": {"x": 0, "y": 0, "zoom": 1},
    "nodes": [{
      "id": "start",
      "type": "shape",
      "position": {"x": 200, "y": 0},
      "width": 172,
      "height": 54,
      "data": {
        "shape": "terminal",
        "label": "Start",
        "fill": "#e5f5ec",
        "stroke": "#4a9a74",
        "fontSize": 14,
        "dashed": false,
        "layer": "main",
        "metadata": []
      }
    }],
    "edges": []
  }]
}
```

Shapes: `terminal`, `process`, `decision`, `io`, `module`, `database`, `group`.
For a decision, use approximately width 186 and height 88. Place nodes explicitly;
MCP does not run the frontend's auto-layout. Mermaid is still available through
the web editor but is not accepted by these MCP tools.

An edge can be represented as:

```json
{
  "id": "start-to-next",
  "source": "start",
  "target": "next",
  "sourceHandle": "bottom",
  "targetHandle": "top",
  "type": "smoothstep",
  "label": "Yes",
  "markerEnd": {"type": "arrowclosed"}
}
```

Both endpoints must exist on the same page. Page IDs, and node/edge/layer IDs
within each page, must be unique. Nodes must reference an existing layer.

Before editing, call `get_diagram`. Preserve unmodified pages, geometry, styles,
and metadata. `update_diagram` replaces the entire title and pages; it is not a
patch operation. Send the exact returned `updatedAt` string as
`expectedUpdatedAt`. A stale revision produces a tool error without overwriting
the newer diagram. Read again and reapply the intended edit; do not blindly retry
with a new timestamp. Create a snapshot before large edits. Snapshots can be
restored from Version history in the web editor.

Web and MCP use the same validation and persistence service. Successful updates
send the existing SignalR `Saved` event. An editor with unsaved local edits keeps
its existing merge/conflict behavior.

Links use `/?diagram=<id>`. The editor loads that diagram before enabling
autosave. An unavailable link shows an error with Retry instead of creating or
saving a different diagram. Switching workspaces updates the address bar.

## Configuration and access

ASP.NET configuration supports these environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `Mcp__Enabled` | `true` | Set `false` to remove the MCP endpoint |
| `Mcp__PublicBaseUrl` | `http://localhost:5173` | Frontend base URL used in returned links; set to the deployed web URL in production |
| `Mcp__ApiKey` | Unset | Require `Authorization: Bearer <key>` on every MCP request |
| `Mcp__AllowedOrigins__0` | `http://localhost:5173` | Allowed browser Origin; add numbered entries for more origins |

With no key, MCP requires both a loopback connection and a localhost/loopback
Host header. If an Origin header is present it must match the configured allowlist.
With a key, all MCP clients, including local clients, must send the bearer header.
Use a client that supports custom authorization headers; this implementation does
not provide OAuth discovery or an OAuth login flow. Keep the key in the client's
secret/environment facility, not in committed configuration.

For remote access, configure a key, set the public web URL, and terminate HTTPS
at the server or a trusted proxy. Do not forward an unauthenticated public MCP
route to the local server. Browser clients additionally need an appropriate
ASP.NET CORS policy; the default CORS policy allows the local Vite frontend only.

The instance MCP key and local loopback access operate as the active account selected by `Mcp__OwnerUsername` (defaults to the configured administrator). Users can create and revoke personal tokens in the account menu under **Token cá nhân (MCP + API)**. A personal token is displayed once. Send it as `Authorization: Bearer <token>` to access that user's projects. Blocking a user also blocks their tokens. Web links require a signed-in browser session belonging to the diagram owner.

A personal token is not limited to `/mcp`: the REST API accepts the same bearer
header, with the token owner's permissions. For example, an agent can create a
project and move a diagram without a browser session:

```sh
curl -X POST https://flow.example/api/projects \
  -H "Authorization: Bearer fs_pat_..." \
  -H "Content-Type: application/json" \
  -d '{"name":"AGV ↔ Slitter","color":"#2563EB"}'

curl -X PATCH https://flow.example/api/diagrams/<diagram-id>/move \
  -H "Authorization: Bearer fs_pat_..." \
  -H "Content-Type: application/json" \
  -d '{"targetProjectId":"<project-id>"}'
```

Requests authenticated with a bearer token do not need the
`X-Requested-With: XMLHttpRequest` CSRF header that cookie-authenticated browser
requests must send.

## Verification

```sh
dotnet build backend/FlowStudio.Api
python tests/mcp_smoke.py
cd frontend
npm run build
```

The integration tests start isolated API instances with temporary databases;
they do not change your normal workspace data. They cover MCP initialization,
tool discovery, creation, reading, revision conflicts, snapshots, shared REST
validation, Origin/Host checks, API keys, and disabling MCP.

With Python Playwright and Microsoft Edge installed, run
`python tests/mcp_browser_smoke.py` after both builds. This opens an isolated
instance in a headless browser and verifies diagram links, live MCP updates,
reload persistence, and missing-link handling without unintended autosaves.
