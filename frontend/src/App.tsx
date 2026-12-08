import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  App as AntApp,
  Button,
  Dropdown,
  Layout,
  Tabs,
  Tooltip,
  Typography,
} from "antd";
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  MiniMap,
  ConnectionMode,
  SelectionMode,
  ViewportPortal,
  useReactFlow,
  useViewport,
  type NodeChange,
  type XYPosition,
  type Edge,
} from "@xyflow/react";
import {
  Workflow,
  ChevronDown,
  FolderOpen,
  CloudUpload,
  Download,
  History,
  Code2,
  Undo2,
  Redo2,
  MousePointer2,
  Hand,
  Network,
  ShieldCheck,
  Play,
  Minus,
  Plus,
  Scan,
  Map as MapIcon,
  PanelLeftOpen,
  FileStack,
  Keyboard,
  Layers3,
  AlignHorizontalJustifyStart,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  BetweenHorizontalStart,
  BetweenVerticalStart,
  SlidersHorizontal,
} from "lucide-react";
import { useFlowStore, current, removeSelection } from "./store/useFlowStore";
import {
  blank,
  node,
  edge,
  uid,
  shapes,
  parsePages,
  type Shape,
  type FNode,
} from "./model";
import CustomShapeNode from "./components/nodes/CustomShapeNode";
import ShapePalette from "./components/layout/ShapePalette";
import PropertiesInspector from "./components/layout/PropertiesInspector";
import { Panels } from "./components/panels/Panels";
import { layout } from "./utils/autoLayout";
import { download } from "./utils/exportUtils";
import { fromMermaid } from "./utils/mermaidConverter";
import {
  save,
  cache,
  accept,
  decode,
  conflict,
  isSynced,
  type Remote,
} from "./api/diagramApi";
import { connect } from "./api/signalrClient";
function applyDelta<T extends { id: string }>(
  base: T[],
  updates: T[],
  removed: string[],
) {
  const byId = new Map(base.map((v) => [v.id, v]));
  for (const id of removed) byId.delete(id);
  for (const v of updates) byId.set(v.id, v);
  return [...byId.values()];
}
function diff<T extends { id: string }>(before: T[], after: T[]) {
  const byId = new Map(before.map((v) => [v.id, v]));
  const ids = new Set(after.map((v) => v.id));
  return {
    updates: after.filter(
      (v) => JSON.stringify(byId.get(v.id)) !== JSON.stringify(v),
    ),
    removed: before.filter((v) => !ids.has(v.id)).map((v) => v.id),
  };
}
const types = { shape: CustomShapeNode };
function Tool({
  title,
  onClick,
  children,
  active = false,
  disabled = false,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <Tooltip title={title} mouseEnterDelay={0.5}>
      <button
        aria-label={title}
        className={"tool " + (active ? "active" : "")}
        disabled={disabled}
        onClick={onClick}
      >
        {children}
      </button>
    </Tooltip>
  );
}
function Zoom() {
  const { zoom } = useViewport();
  return <span className="zoom-value">{Math.round(zoom * 100)}%</span>;
}
export default function App() {
  const s = useFlowStore(),
    p = current(),
    rf = useReactFlow<FNode>(),
    { message } = AntApp.useApp(),
    [panel, setPanel] = useState(""),
    [lib, showLib] = useState(true),
    [inspect, showInspector] = useState(window.innerWidth > 760),
    [hand, setHand] = useState(false),
    [token, setToken] = useState(""),
    [status, setStatus] = useState("Saving"),
    [settings, configure] = useState({
      grid: 16,
      snap: true,
      dots: true,
      map: true,
    }),
    [drag, setDrag] = useState<Record<string, XYPosition>>({}),
    [guide, setGuide] = useState<{ x?: number; y?: number }>({}),
    [edgeEdit, setEdgeEdit] = useState<{
      id: string;
      x: number;
      y: number;
    } | null>(null);
  const [preview, setPreview] = useState<{
    page: string;
    nodes: FNode[];
    edges: Edge[];
  } | null>(null);
  const previous = useRef(s.doc);
  const [cursors, setCursors] = useState<
      Record<string, { page: string; x: number; y: number; time: number }>
    >({}),
    hub = useRef<ReturnType<typeof connect> | null>(null),
    moveAt = useRef(0),
    file = useRef<HTMLInputElement>(null),
    canvas = useRef<HTMLDivElement>(null),
    chain = useRef(Promise.resolve(true)),
    [retry, tick] = useState(0),
    mountedPage = useRef(""),
    dragging = useRef(false);
  const flush = useCallback(() => {
    const d = useFlowStore.getState().doc;
    chain.current = chain.current
      .catch(() => false)
      .then(async () => {
        if (d !== useFlowStore.getState().doc) return true;
        setStatus("Saving");
        try {
          const fresh = await save(d);
          if (d === useFlowStore.getState().doc) {
            if (JSON.stringify(fresh) !== JSON.stringify(d)) {
              useFlowStore.getState().open(fresh);
              cache(fresh);
            }
            setStatus("Saved");
          }
          return true;
        } catch (e) {
          setStatus(conflict(e) ? "Save conflict" : "Saved locally");
          if (conflict(e))
            message.warning(
              "A newer server revision exists. Your edits are saved locally. Export a copy before reopening the workspace.",
            );
          return false;
        }
      });
    return chain.current;
  }, [message]);
  useEffect(() => {
    try {
      cache(s.doc);
    } catch {
      setStatus("Storage full");
      return;
    }
    setStatus("Saving");
    const t = setTimeout(flush, 650);
    return () => clearTimeout(t);
  }, [s.doc, retry, flush]);
  useEffect(() => {
    const online = () => tick((i) => i + 1);
    window.addEventListener("online", online);
    const timer = setInterval(() => {
      if (!hub.current || hub.current.state === "Disconnected") online();
    }, 15000);
    return () => {
      window.removeEventListener("online", online);
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    const h = connect();
    hub.current = h;
    let live = true;
    const id = s.doc.id;
    h.on("Saved", (r: Remote) => {
      setPreview(null);
      setDrag({});
      const st = useFlowStore.getState(),
        d = decode(r);
      if (st.doc.id !== id || JSON.stringify(st.doc) === JSON.stringify(d))
        return;
      if (isSynced(st.doc)) {
        accept(r);
        useFlowStore.setState({
          doc: d,
          pageId: d.pages.some((p) => p.id === st.pageId)
            ? st.pageId
            : d.pages[0].id,
          past: [],
          future: [],
        });
        cache(d);
      }
    });
    h.on("Cursor", (peer: string, page: string, x: number, y: number) =>
      setCursors((c) => ({ ...c, [peer]: { page, x, y, time: Date.now() } })),
    );
    h.on(
      "Delta",
      (
        page: string,
        delta: {
          positions?: Record<string, XYPosition>;
          nodes?: FNode[];
          edges?: Edge[];
          removedNodes?: string[];
          removedEdges?: string[];
        },
      ) => {
        if (page !== useFlowStore.getState().pageId || dragging.current) return;
        if (delta.positions) setDrag(delta.positions);
        if (delta.nodes && delta.edges) {
          setPreview((old) => {
            const base = old?.page === page ? old : current();
            return {
              page,
              nodes: applyDelta(
                base.nodes,
                delta.nodes!,
                delta.removedNodes ?? [],
              ),
              edges: applyDelta(
                base.edges,
                delta.edges!,
                delta.removedEdges ?? [],
              ),
            };
          });
        }
      },
    );
    const join = () => h.invoke("Join", id);
    h.onreconnected(join);
    async function attempt() {
      if (live && h.state === "Disconnected")
        try {
          await h.start();
          if (live) await join();
        } catch {}
    }
    void attempt();
    const timer = setInterval(attempt, 10000),
      prune = setInterval(
        () =>
          setCursors((c) =>
            Object.fromEntries(
              Object.entries(c).filter(([, v]) => Date.now() - v.time < 5500),
            ),
          ),
        3000,
      );
    return () => {
      live = false;
      clearInterval(timer);
      clearInterval(prune);
      void h.stop();
      setCursors({});
      setDrag({});
    };
  }, [s.doc.id]);
  useEffect(() => {
    if (mountedPage.current === p.id) return;
    mountedPage.current = p.id;
    const t = setTimeout(() => {
      if (p.viewport.zoom === 1 && p.viewport.x === 0 && p.viewport.y === 0)
        rf.fitView({ padding: 0.23, maxZoom: 1.1 });
      else rf.setViewport(p.viewport);
    }, 80);
    return () => clearTimeout(t);
  }, [p.id]);
  const fit = () => rf.fitView({ padding: 0.23, maxZoom: 1.1, duration: 250 });
  const connected = (event: string, ...args: unknown[]) => {
    if (hub.current?.state === "Connected")
      void hub.current.invoke(event, s.doc.id, ...args).catch(() => {});
  };
  const add = (shape: Shape, pos?: XYPosition) => {
    const rect = canvas.current!.getBoundingClientRect(),
      pt =
        pos ??
        rf.screenToFlowPosition({
          x: rect.left + rect.width * 0.5,
          y: rect.top + rect.height * 0.48,
        });
    const n = node(
      shape,
      {
        process: "New process",
        decision: "Condition?",
        terminal: "Start / End",
        io: "Input / Output",
        module: "Subroutine",
        database: "Database",
        group: "Group",
      }[shape],
      Math.round((pt.x - 86) / 16) * 16,
      Math.round((pt.y - 27) / 16) * 16,
    );
    s.pageEdit((page) => page.nodes.push(n));
    s.select([n.id]);
  };
  const duplicate = () => {
    const ids = new Map(s.selected.map((id) => [id, uid()]));
    s.pageEdit((p) => {
      p.nodes.push(
        ...p.nodes
          .filter((n) => ids.has(n.id))
          .map((n) => ({
            ...structuredClone(n),
            id: ids.get(n.id)!,
            position: { x: n.position.x + 32, y: n.position.y + 32 },
          })),
      );
      p.edges.push(
        ...p.edges
          .filter((e) => ids.has(e.source) && ids.has(e.target))
          .map((e) => ({
            ...e,
            id: uid(),
            source: ids.get(e.source)!,
            target: ids.get(e.target)!,
          })),
      );
    });
    s.select([...ids.values()]);
  };
  useEffect(() => {
    const shortcuts = () => setPanel("shortcuts");
    const key = (e: KeyboardEvent) => {
      if (
        (e.target as HTMLElement).closest(
          "input,textarea,[contenteditable],.ant-select,.ant-modal,.ant-drawer",
        )
      )
        return;
      const ctrl = e.ctrlKey || e.metaKey,
        k = e.key.toLowerCase();
      if (ctrl && ["z", "y", "s", "d"].includes(k)) {
        e.preventDefault();
        if (k === "s") void flush();
        if (k === "d") duplicate();
        if (k === "y" || k === "z") s.undo(k === "y" || e.shiftKey);
      } else if (k === "delete" || k === "backspace") {
        e.preventDefault();
        removeSelection();
      } else if (k === "h" || k === "v") setHand(k === "h");
      else if (k === "escape") {
        setPanel("");
        s.select([]);
      }
    };
    window.addEventListener("shortcuts", shortcuts);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("shortcuts", shortcuts);
    };
  }, [s, flush]);
  useEffect(() => {
    const prior = previous.current;
    previous.current = s.doc;
    if (prior.id !== s.doc.id || prior === s.doc || isSynced(s.doc)) return;
    const before = prior.pages.find((pg) => pg.id === p.id);
    if (!before) return;
    const ns = diff(before.nodes, p.nodes),
      es = diff(before.edges, p.edges);
    if (
      ns.updates.length ||
      ns.removed.length ||
      es.updates.length ||
      es.removed.length
    )
      connected("Delta", p.id, {
        nodes: ns.updates,
        edges: es.updates,
        removedNodes: ns.removed,
        removedEdges: es.removed,
      });
  }, [s.doc]);
  useEffect(() => {
    if (!preview) return;
    const timeout = setTimeout(() => setPreview(null), 4000);
    return () => clearTimeout(timeout);
  }, [preview]);
  const visiblePage = preview?.page === p.id ? preview : p;
  const nodes = useMemo(
    () =>
      visiblePage.nodes.map((n) => {
        const layer = p.layers.find((l) => l.id === n.data.layer);
        return {
          ...n,
          position: drag[n.id] ?? n.position,
          selected: s.selected.includes(n.id),
          hidden: layer?.visible === false,
          draggable: !layer?.locked,
          connectable: !layer?.locked,
          className: token === n.id ? "running" : "",
        };
      }),
    [p, visiblePage, drag, s.selected, token],
  );
  const hiddenIds = useMemo(() => {
    const layers = new Set(p.layers.filter((l) => !l.visible).map((l) => l.id));
    return new Set(
      visiblePage.nodes
        .filter((n) => layers.has(n.data.layer))
        .map((n) => n.id),
    );
  }, [p.layers, visiblePage.nodes]);
  const edges = useMemo(
    () =>
      visiblePage.edges.map((e) => ({
        ...e,
        hidden: hiddenIds.has(e.source) || hiddenIds.has(e.target),
        selected: e.id === s.edgeId,
      })),
    [visiblePage.edges, hiddenIds, s.edgeId],
  );
  function changes(cs: NodeChange<FNode>[]) {
    const sel = cs.filter((c) => c.type === "select");
    if (sel.length) {
      const ids = new Set(useFlowStore.getState().selected);
      for (const c of sel) c.selected ? ids.add(c.id) : ids.delete(c.id);
      s.select([...ids]);
    }
    const ps = cs.filter((c) => c.type === "position" && c.position);
    if (ps.length) {
      const positions: Record<string, XYPosition> = {};
      for (const c of ps)
        if (c.type === "position" && c.position) positions[c.id] = c.position;
      setDrag((old) => ({ ...old, ...positions }));
      if (Date.now() - moveAt.current > 65) {
        connected("Delta", p.id, { positions });
        moveAt.current = Date.now();
      }
    }
  }
  function align(i: number) {
    const targets = p.nodes.filter(
      (n) =>
        s.selected.includes(n.id) &&
        !p.layers.find((l) => l.id === n.data.layer)?.locked,
    );
    if (targets.length < 2) return;
    const axis = i < 3 || i === 6 ? "x" : "y",
      dim = axis === "x" ? "width" : "height",
      a = Math.min(...targets.map((n) => n.position[axis])),
      b = Math.max(...targets.map((n) => n.position[axis] + (n[dim] ?? 0)));
    const sorted = [...targets].sort(
      (u, v) => u.position[axis] - v.position[axis],
    );
    let pos = a;
    const gap =
      (b - a - targets.reduce((sum, n) => sum + (n[dim] ?? 0), 0)) /
      (targets.length - 1);
    s.pageEdit((pg) =>
      sorted.forEach((n) => {
        const dst = pg.nodes.find((t) => t.id === n.id)!;
        dst.position[axis] =
          i >= 6
            ? pos
            : i % 3 === 0
              ? a
              : i % 3 === 1
                ? (a + b - (n[dim] ?? 0)) / 2
                : b - (n[dim] ?? 0);
        pos += (n[dim] ?? 0) + gap;
      }),
    );
  }
  const toggle = (v: string) => setPanel(panel === v ? "" : v);
  async function importFile(f?: File) {
    if (!f) return;
    try {
      const raw = await f.text();
      if (/\.json$/i.test(f.name)) {
        const d = JSON.parse(raw);
        s.open({
          id: uid(),
          title: String(d.title || f.name).slice(0, 200),
          pages: parsePages(d.pages ?? JSON.parse(d.pagesJson)),
        });
      } else {
        s.pageEdit((pg) => fromMermaid(raw, pg));
        setTimeout(fit, 60);
      }
      message.success("Imported " + f.name);
    } catch (e) {
      message.error(String(e));
    }
  }
  return (
    <Layout className="studio">
      <Layout.Header className="header">
        <div className="brand">
          <span className="logo">
            <Workflow size={22} />
          </span>
          Flow Studio
        </div>
        <i className="divider" />
        <button
          className="workspace-link"
          onClick={() => {
            void flush();
            setPanel("workspace");
          }}
        >
          <FolderOpen size={16} />
          Workspace
          <ChevronDown size={12} />
        </button>
        <span className="crumb-slash">/</span>
        <Typography.Text
          className="doc-title"
          editable={{
            triggerType: ["text"],
            maxLength: 200,
            onChange: (v) => {
              if (v.trim()) s.edit((d) => (d.title = v.trim()));
            },
          }}
        >
          {s.doc.title}
        </Typography.Text>
        <span className="save-status">
          <CloudUpload size={14} />
          {status}
        </span>
        <div className="header-right">
          <button
            className={"text-tool " + (panel === "mermaid" ? "accent" : "")}
            onClick={() => toggle("mermaid")}
          >
            <Code2 size={16} />
            <span>Mermaid</span>
          </button>
          <Tool title="Version history" onClick={() => setPanel("history")}>
            <History size={17} />
          </Tool>
          <Dropdown
            trigger={["click"]}
            menu={{
              items: ["png", "svg", "json", "mmd"]
                .map((k, i) => ({
                  key: k,
                  label:
                    "Export " +
                    [
                      "PNG image",
                      "SVG image",
                      "JSON workspace",
                      "Mermaid code",
                    ][i],
                }))
                .concat([{ key: "import", label: "Import file…" }]),
              onClick: ({ key }) =>
                key === "import"
                  ? file.current?.click()
                  : void download(key, s.doc, p).catch((e) =>
                      message.error(String(e)),
                    ),
            }}
          >
            <Button type="primary" icon={<Download size={14} />}>
              Export <ChevronDown size={12} />
            </Button>
          </Dropdown>
        </div>
      </Layout.Header>
      <div className="command-bar">
        <div className="tool-pair">
          <Tool
            title="Select (V)"
            active={!hand}
            onClick={() => setHand(false)}
          >
            <MousePointer2 size={17} />
          </Tool>
          <Tool title="Pan (H)" active={hand} onClick={() => setHand(true)}>
            <Hand size={16} />
          </Tool>
        </div>
        <i className="divider" />
        <Tool
          title="Undo (Ctrl Z)"
          disabled={!s.past.length}
          onClick={() => s.undo()}
        >
          <Undo2 size={16} />
        </Tool>
        <Tool
          title="Redo (Ctrl Y)"
          disabled={!s.future.length}
          onClick={() => s.undo(true)}
        >
          <Redo2 size={16} />
        </Tool>
        <i className="divider" />
        <Dropdown
          trigger={["click"]}
          menu={{
            items: [
              { key: "TB", label: "Vertical • Top to bottom" },
              { key: "LR", label: "Horizontal • Left to right" },
            ],
            onClick: ({ key }) => {
              s.pageEdit((p) => layout(p, key as "TB" | "LR"));
              setTimeout(fit, 70);
            },
          }}
        >
          <button className="text-tool">
            <Network size={16} />
            Auto-layout
            <ChevronDown size={12} />
          </button>
        </Dropdown>
        <button className="text-tool" onClick={() => setPanel("validate")}>
          <ShieldCheck size={16} />
          Validate flow
        </button>
        <div className="grow" />
        <button className="sim-btn" onClick={() => toggle("simulate")}>
          <Play size={14} />
          Simulate
        </button>
        <i className="divider" />
        <Tool title="Toggle inspector" onClick={() => showInspector(!inspect)}>
          <SlidersHorizontal size={16} />
        </Tool>
      </div>
      <Layout className="work">
        {lib && (
          <ShapePalette
            page={p}
            onAdd={add}
            onCollapse={() => showLib(false)}
          />
        )}
        <Layout.Content className="center">
          <div
            className="canvas"
            ref={canvas}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const k = e.dataTransfer.getData("shape") as Shape;
              if (shapes.includes(k))
                add(k, rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
            }}
            onMouseMove={(e) => {
              if (!dragging.current && Date.now() - moveAt.current > 85) {
                const xy = rf.screenToFlowPosition({
                  x: e.clientX,
                  y: e.clientY,
                });
                connected("Cursor", p.id, xy.x, xy.y);
                moveAt.current = Date.now();
              }
            }}
          >
            <div className="canvas-heading">
              {!lib && (
                <Tool title="Open library" onClick={() => showLib(true)}>
                  <PanelLeftOpen size={16} />
                </Tool>
              )}
              <span className="canvas-icon">
                <Workflow size={17} />
              </span>
              <div>
                <strong>{p.name}</strong>
                <small>
                  {p.nodes.length} shapes <b>·</b> {p.edges.length} connections
                </small>
              </div>
            </div>
            <ReactFlow<FNode>
              nodes={nodes}
              edges={edges}
              nodeTypes={types}
              onNodesChange={changes}
              deleteKeyCode={null}
              connectionMode={ConnectionMode.Loose}
              onConnect={(c) =>
                s.pageEdit((pg) =>
                  pg.edges.push(
                    edge(
                      c.source,
                      c.target,
                      c.sourceHandle ?? "bottom",
                      c.targetHandle ?? "top",
                    ),
                  ),
                )
              }
              onEdgeClick={(_, e) => s.select([], e.id)}
              onEdgeDoubleClick={(ev, e) => {
                s.select([], e.id);
                setEdgeEdit({ id: e.id, x: ev.clientX, y: ev.clientY });
              }}
              onPaneClick={() => {
                s.select([]);
                setEdgeEdit(null);
              }}
              onNodeDragStart={() => {
                dragging.current = true;
              }}
              onNodeDrag={(_, n) => {
                const x = p.nodes.find(
                    (o) =>
                      o.id !== n.id &&
                      Math.abs(o.position.x - n.position.x) < 6,
                  )?.position.x,
                  y = p.nodes.find(
                    (o) =>
                      o.id !== n.id &&
                      Math.abs(o.position.y - n.position.y) < 6,
                  )?.position.y;
                setGuide({ x, y });
              }}
              onNodeDragStop={(_, n, dragged) => {
                s.pageEdit((pg) => {
                  for (const d of dragged) {
                    const target = pg.nodes.find((o) => o.id === d.id);
                    if (target)
                      target.position = {
                        ...d.position,
                        ...(d.id === n.id
                          ? Object.fromEntries(
                              Object.entries(guide).filter(
                                ([, v]) => v !== undefined,
                              ),
                            )
                          : {}),
                      };
                  }
                });
                setDrag({});
                setGuide({});
                dragging.current = false;
                connected("Delta", p.id, { positions: {} });
              }}
              onMoveEnd={(event, v) => {
                if (event)
                  s.pageEdit((pg) => {
                    pg.viewport = v;
                  }, false);
              }}
              panOnDrag={hand ? true : [1, 2]}
              nodesDraggable={!hand}
              selectionOnDrag={!hand}
              selectionMode={SelectionMode.Partial}
              snapToGrid={settings.snap}
              snapGrid={[settings.grid, settings.grid]}
              minZoom={0.15}
              maxZoom={3}
              proOptions={{ hideAttribution: true }}
            >
              {settings.dots && (
                <Background
                  variant={BackgroundVariant.Dots}
                  gap={settings.grid}
                  size={1.2}
                  color="#c9ced8"
                />
              )}
              {settings.map && (
                <MiniMap
                  pannable
                  zoomable
                  nodeColor={(n) => String(n.data.fill)}
                  nodeStrokeColor={(n) => String(n.data.stroke)}
                  nodeStrokeWidth={2}
                  maskColor="rgba(225,230,237,.48)"
                  position="bottom-right"
                />
              )}
              <ViewportPortal>
                {guide.x !== undefined && (
                  <i className="guide-x" style={{ left: guide.x }} />
                )}
                {guide.y !== undefined && (
                  <i className="guide-y" style={{ top: guide.y }} />
                )}
                {Object.entries(cursors)
                  .filter(([, v]) => v.page === p.id)
                  .map(([id, v]) => (
                    <span
                      className="remote-cursor"
                      key={id}
                      style={{ left: v.x, top: v.y }}
                    >
                      <MousePointer2 size={17} />
                      Editor {id.slice(-3)}
                    </span>
                  ))}
              </ViewportPortal>
            </ReactFlow>
            {s.selected.length > 1 && (
              <div className="alignment">
                {[
                  AlignHorizontalJustifyStart,
                  AlignHorizontalJustifyCenter,
                  AlignHorizontalJustifyEnd,
                  AlignVerticalJustifyStart,
                  AlignVerticalJustifyCenter,
                  AlignVerticalJustifyEnd,
                  BetweenHorizontalStart,
                  BetweenVerticalStart,
                ].map((I, i) => (
                  <Tool
                    key={i}
                    title={
                      [
                        "Align left",
                        "Align center",
                        "Align right",
                        "Align top",
                        "Align middle",
                        "Align bottom",
                        "Distribute horizontally",
                        "Distribute vertically",
                      ][i]
                    }
                    onClick={() => align(i)}
                  >
                    <I size={15} />
                  </Tool>
                ))}
              </div>
            )}
            <div className="zoom-strip">
              <Tool title="Zoom out" onClick={() => rf.zoomOut()}>
                <Minus size={15} />
              </Tool>
              <Zoom />
              <Tool title="Zoom in" onClick={() => rf.zoomIn()}>
                <Plus size={15} />
              </Tool>
              <i className="divider" />
              <Tool title="Fit view" onClick={fit}>
                <Scan size={15} />
              </Tool>
              <Tool
                title="Toggle minimap"
                onClick={() => configure({ ...settings, map: !settings.map })}
              >
                <MapIcon size={15} />
              </Tool>
            </div>
          </div>
          <div className="page-tabs">
            <Tabs
              type="editable-card"
              size="small"
              activeKey={p.id}
              onChange={s.switchPage}
              onEdit={(id, action) => {
                if (action === "add") {
                  const pg = blank("Page " + (s.doc.pages.length + 1));
                  s.edit((d) => d.pages.push(pg));
                  s.switchPage(pg.id);
                } else if (s.doc.pages.length > 1)
                  s.edit((d) => (d.pages = d.pages.filter((p) => p.id !== id)));
              }}
              items={s.doc.pages.map((pg) => ({
                key: pg.id,
                closable: s.doc.pages.length > 1,
                label: (
                  <span>
                    <FileStack size={13} />
                    <Typography.Text
                      editable={{
                        triggerType: ["icon"],
                        onChange: (v) => {
                          if (v.trim())
                            s.edit(
                              (d) =>
                                (d.pages.find((p) => p.id === pg.id)!.name =
                                  v.trim()),
                            );
                        },
                      }}
                    >
                      {pg.name}
                    </Typography.Text>
                  </span>
                ),
              }))}
            />
          </div>
        </Layout.Content>
        {panel === "mermaid" && (
          <Panels
            kind={panel}
            close={() => setPanel("")}
            save={flush}
            onToken={setToken}
            openDoc={s.open}
          />
        )}
        {inspect && (
          <PropertiesInspector
            page={p}
            settings={settings}
            configure={(v) => configure({ ...settings, ...v })}
          />
        )}
      </Layout>
      <footer className="statusbar">
        <span>
          <i className="green-dot" />
          {status === "Saved locally" ? "Local workspace" : "Workspace ready"}
        </span>
        <i className="divider" />
        <span>
          <Layers3 size={12} />
          {p.layers.length} {p.layers.length === 1 ? "layer" : "layers"}
        </span>
        <div className="grow" />
        <span>
          Grid <b>{settings.grid} px</b>
        </span>
        <i className="divider" />
        <button
          onClick={() => configure({ ...settings, snap: !settings.snap })}
        >
          Snap <b>{settings.snap ? "on" : "off"}</b>
        </button>
        <i className="divider" />
        <button
          title="Keyboard shortcuts"
          onClick={() => setPanel("shortcuts")}
        >
          <Keyboard size={14} />
        </button>
      </footer>
      {panel !== "mermaid" && (
        <Panels
          kind={panel}
          close={() => setPanel("")}
          save={flush}
          onToken={setToken}
          openDoc={s.open}
        />
      )}
      {edgeEdit && (
        <input
          className="edge-input"
          autoFocus
          style={{ left: edgeEdit.x, top: edgeEdit.y }}
          defaultValue={String(
            p.edges.find((e) => e.id === edgeEdit.id)?.label ?? "",
          )}
          onBlur={(ev) => {
            s.pageEdit((pg) => {
              const e = pg.edges.find((e) => e.id === edgeEdit.id);
              if (e) e.label = ev.target.value;
            });
            setEdgeEdit(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
      )}
      <input
        ref={file}
        hidden
        type="file"
        accept=".json,.mmd,.mermaid,.txt"
        onChange={(e) => {
          void importFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </Layout>
  );
}
