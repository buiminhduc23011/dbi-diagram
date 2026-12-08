# MASTER SPECIFICATION: FLOW-STUDIO (FULL-STACK ENTERPRISE FLOWCHART EDITOR)

## 1. Role & Objective
Act as a Senior Full-Stack Software Architect. Build a production-ready, high-performance Flowchart & Diagramming Editor (`flow-studio`) using **ASP.NET Core 8 (C#)** for the backend and **React + TypeScript + Ant Design v5** for the frontend.
The application must feature a crisp, high-contrast **Light Mode / Industrial Gray** design system, 60fps canvas interactions, multi-page workspaces, deterministic auto-layout, logic validation, interactive flow simulation, version history, and real-time collaboration.

---

## 2. Tech Stack & Standards

### Backend (`/backend` - ASP.NET Core 8)
- **Framework:** .NET 8 Web API (C#), Minimal APIs or Clean Controller-Service architecture.
- **Database & ORM:** Entity Framework Core 8 with **SQLite** (auto-migration on startup; easily swappable to PostgreSQL/SQL Server).
- **Real-Time:** ASP.NET Core **SignalR** (`/hubs/diagram`) for live multi-user sync and cursors.
- **Validation & Docs:** FluentValidation + Swagger / OpenAPI enabled in Development.
- **CORS:** Allow Vite frontend origin (`http://localhost:5173`) with credentials for SignalR.

### Frontend (`/frontend` - React + Ant Design v5)
- **Core:** React 18+, TypeScript, Vite.
- **UI Library:** **Ant Design (`antd` v5+)** + `@ant-design/icons` + `lucide-react` (for technical flowchart/CAD icons).
- **Styling:** Tailwind CSS configured with `corePlugins: { preflight: false }` to prevent conflicts with Ant Design resets.
- **Canvas Engine:** `@xyflow/react` (React Flow v12+) + `@dagrejs/dagre` for deterministic auto-layout (`TB` / `LR`).
- **State Management:** `zustand` for canvas state, multi-page tabs, layers, and Undo/Redo command history.
- **HTTP & Realtime:** `axios` + `@microsoft/signalr`.

---

## 3. UI/UX & Ant Design Theme Tokens (Strict Light / Industrial Gray)
Configure Ant Design `<ConfigProvider>` in `src/theme/antdTheme.ts` with these exact tokens:
- **Typography:** `fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif"`, `fontFamilyCode: "'JetBrains Mono', monospace"`.
- **Colors:**
  - `colorPrimary`: `#2563EB` (Industrial Blue)
  - `colorBgLayout`: `#F4F5F7` (Canvas background with `#D1D5DB` 16px dot grid)
  - `colorBgContainer`: `#FFFFFF` (Header, Left Palette, Right Inspector)
  - `colorBorder`: `#E2E8F0` (`1px` crisp structural borders, `borderRadius: 6`, flat industrial aesthetic without heavy shadows)
  - `colorText`: `#0F172A`, `colorTextSecondary`: `#475569`

---

## 4. Database Schema & API Contract (.NET 8)

### Entities
1. **`DiagramDocument`**
   - `Id` (`Guid`, PK)
   - `Title` (`string`, required, max 200)
   - `Description` (`string?`)
   - `SchemaVersion` (`string`, default `"1.0"`)
   - `PagesJson` (`string`, serialized JSON array of pages: `[{ id, name, nodes, edges, layers, viewport }]`)
   - `CreatedAt` (`DateTime`, UTC)
   - `UpdatedAt` (`DateTime`, UTC)
2. **`DiagramVersion`**
   - `Id` (`Guid`, PK)
   - `DiagramId` (`Guid`, FK -> `DiagramDocument`)
   - `VersionNumber` (`int`)
   - `CommitMessage` (`string`, max 300)
   - `PagesJson` (`string`, full snapshot)
   - `CreatedAt` (`DateTime`, UTC)

### REST Endpoints & SignalR
- `GET /api/diagrams` — List diagrams (metadata: `Id`, `Title`, `UpdatedAt`).
- `GET /api/diagrams/{id}` — Load full diagram (`PagesJson`).
- `POST /api/diagrams` — Create new diagram workspace.
- `PUT /api/diagrams/{id}` — Auto-save `Title` and `PagesJson`.
- `DELETE /api/diagrams/{id}` — Delete diagram.
- `GET /api/diagrams/{id}/versions` — List version history snapshots.
- `POST /api/diagrams/{id}/versions` — Save a named version snapshot.
- `SignalR Hub (/hubs/diagram)` — Join/Leave `diagramId` group, broadcast node/edge deltas and live user cursors.

---

## 5. Functional Requirements

### A. 3-Pane Ant Design Workspace
1. **Top Header (`<Layout.Header>`, height `48px`):**
   - Left: Workspace switcher `<Drawer>` (create/open/delete diagrams), inline editable `<Typography.Text>` title, save status `<Tag>` (`Saved` / `Saving...`).
   - Center: Undo/Redo (`Ctrl+Z`/`Ctrl+Y`), Auto-Layout (`Vertical TB` / `Horizontal LR`), Zoom controls (`Zoom In`, `Zoom Out`, `Fit View`), **Validate Flow** button, **Simulate** mode toggle.
   - Right: **Mermaid Code** split-view toggle, **Version History** drawer button, **Export/Import** `<Dropdown>` (PNG, SVG, JSON, Mermaid.js).
2. **Left Sider (`<Layout.Sider>`, width `230px`, collapsible):**
   - **Shapes Tab:** HTML5 drag-and-drop palette with 7 crisp SVG-backed shapes:
     1. `Start / End` (Stadium / Pill)
     2. `Process / Step` (Rounded Rectangle)
     3. `Decision / Condition` (Diamond with True/False handle indicators)
     4. `Input / Output` (Parallelogram)
     5. `Subroutine / Module` (Double-bordered Rectangle; supports linking to another Page ID for drill-down)
     6. `Database / Storage` (Cylinder)
     7. `Group / Swimlane` (Resizable dashed container)
   - **Layers Tab:** Add/rename layers, toggle visibility, toggle lock, assign selected nodes to a layer.
3. **Center Infinite Canvas (`<Layout.Content>`):**
   - 16px snap-to-grid, toggleable `<MiniMap />`, smart alignment guides.
   - **Quick-Add Handles:** Hovering a selected node shows 4 directional `+` buttons to spawn and auto-connect the next node with automatic spacing.
   - **Floating Alignment Toolbar:** When 2+ nodes are selected, show Align (Left, Center, Right, Top, Middle, Bottom) & Distribute (Horizontal, Vertical) controls.
   - **Bottom Page Tabs:** Ant Design `<Tabs type="editable-card">` for Multi-Page diagrams.
   - **Shortcuts:** `Delete`/`Backspace` remove, `Ctrl+D` duplicate, `Ctrl+S` force save, `Ctrl+Z`/`Ctrl+Y` Undo/Redo, double-click node/edge for inline text edit.
4. **Right Properties Inspector (`<Layout.Sider>`, width `280px`):**
   - Built with Ant Design `<Form layout="vertical" size="small">`:
     - **Node Selected:** Label, Font Size, Fill Color (`<ColorPicker>` with presets: White, Slate, Blue, Emerald, Amber, Rose), Border Style (`Solid`/`Dashed`), exact `X/Y/W/H`, Linked Page (for `Subroutine`), and **Custom Metadata** (`<Form.List>` Key-Value pairs like `owner`, `duration`, `status` — displays corner status badges on the node).
     - **Edge Selected:** Label, Routing (`SmoothStep`, `Straight`, `Bezier`), Line Style (`Solid`/`Dashed`), Animated flow `<Switch>`.
     - **Canvas (Nothing Selected):** Grid size, Snap toggle, Background grid toggle, Diagram statistics.

### B. Advanced Intelligence & Collaboration
- **Flow Linter / Validator:** Drawer listing structural issues (missing Start/End, orphan nodes, Decision nodes with fewer than 2 outgoing edges, unlabeled decision branches). Clicking an issue highlights and pans to the node.
- **Interactive Dry-Run Simulator:** Steps a glowing visual token from `Start` through connected edges. At `Decision` nodes, prompts the user to pick a branch and logs the step-by-step execution trace.
- **Bidirectional Mermaid.js Split View:** Toggleable code drawer syncing Mermaid flowchart syntax with the React Flow canvas.
- **Version History:** Save snapshots with commit messages and restore any previous version.

---

## 6. Monorepo Folder Structure
```text
flow-studio/
├── backend/
│   ├── FlowStudio.Api/
│   │   ├── Data/AppDbContext.cs
│   │   ├── Models/ (DiagramDocument.cs, DiagramVersion.cs)
│   │   ├── DTOs/DiagramDtos.cs
│   │   ├── Endpoints/DiagramEndpoints.cs
│   │   ├── Hubs/DiagramHub.cs
│   │   └── Program.cs
│   └── FlowStudio.sln
├── frontend/
│   ├── src/
│   │   ├── api/ (diagramApi.ts, signalrClient.ts)
│   │   ├── components/
│   │   │   ├── layout/ (TopToolbar.tsx, ShapePalette.tsx, PropertiesInspector.tsx, PageTabs.tsx)
│   │   │   ├── nodes/ (CustomShapeNode.tsx, shapeSvgs.tsx, QuickAddHandles.tsx)
│   │   │   ├── panels/ (LayersPanel.tsx, ValidatorDrawer.tsx, SimulatorPanel.tsx, VersionHistoryDrawer.tsx, MermaidDrawer.tsx)
│   │   │   └── modals/ (ExportImportModal.tsx)
│   │   ├── store/useFlowStore.ts
│   │   ├── utils/ (autoLayout.ts, exportUtils.ts, flowValidator.ts, mermaidConverter.ts)
│   │   ├── theme/antdTheme.ts
│   │   └── App.tsx
│   └── package.json
└── SPEC.md