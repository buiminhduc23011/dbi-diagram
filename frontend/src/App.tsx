import { PageTabs } from "./components/layout/PageTabs";
import EditorHeader, { SaveBadge } from "./components/layout/EditorHeader";
import "./editor.css";
import { useDocumentSave } from "./api/useDocumentSave";
import SaveFeedback from "./components/SaveFeedback";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { App as AntApp, Button, Dropdown, Drawer, Layout, Tooltip } from "antd";
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  MiniMap,
  ConnectionMode,
  ConnectionLineType,
  SelectionMode,
  ViewportPortal,
  MarkerType,
  useReactFlow,
  useViewport,
  type NodeChange,
  type XYPosition,
  type Edge,
} from "@xyflow/react";
import {
  ChevronDown,
  Hand,
  Maximize2,
  Minimize2,
  MoveRight,
  Search,
  GitBranch,
  History,
  Code2,
  Presentation,
  Undo2,
  Redo2,
  MousePointer2,
  Network,
  ArrowDown,
  ArrowRight,
  ShieldCheck,
  Play,
  Square as StopIcon,
  Minus,
  Plus,
  PlusCircle,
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
  Copy,
  CopyPlus,
  Scissors,
  ClipboardPaste,
  CheckSquare,
  Pencil,
  Shapes,
  Spline,
  Trash2,
  Tag,
  ArrowLeftRight,
  Sparkles,
  Globe,
  Cpu,
  LayoutTemplate,
  Repeat,
} from "lucide-react";
import {
  useFlowStore,
  current,
  selectAll,
  copySelection,
  pasteSelection,
  removeSelection,
} from "./store/useFlowStore";
import {
  blank,
  node,
  edge,
  uid,
  shapes,
  names,
  colors,
  darkFills,
  defaultLabels,
  applyEdgeSemantic,
  isEdgeLocked,
  EDGE_SEMANTICS,
  parsePages,
  type Shape,
  type FNode,
  type EdgeSemantic,
  type EdgeMeta,
} from "./model";
import { useTheme } from "./theme/useTheme";
import { TemplateGallery } from "./components/TemplateGallery";
import { ContextMenu } from "./components/ContextMenu";
import { QuickNodePicker } from "./components/QuickNodePicker";
import CustomShapeNode from "./components/nodes/CustomShapeNode";
import ShapePalette from "./components/layout/ShapePalette";
import PropertiesInspector, {
  swatches,
} from "./components/layout/PropertiesInspector";
import {
  Panels,
  DOCKED_PANELS,
  type SimState,
} from "./components/panels/Panels";
import ShapeFinder, { type Command } from "./components/panels/ShapeFinder";
import { addStarter, type StarterKind } from "./utils/starterFlow";
import { layout } from "./utils/autoLayout";
import { persist, stored } from "./api/storage";
import { editor, prefix } from "./api/session";
import { issues } from "./utils/flowValidator";
import { fromMermaid } from "./utils/mermaidConverter";
import { createDiagram, isSynced, type Remote } from "./api/diagramApi";
import { connect } from "./api/signalrClient";
import { useI18n } from "./i18n";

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
const compactScreen = window.matchMedia("(max-width: 915px)");
const findShortcut = /Mac|iPhone|iPad/.test(navigator.platform)
  ? "⌘ K"
  : "Ctrl K";

const POPOVER_EDGE_CHIPS: [string, EdgeSemantic][] = [
  ["200 OK", "success"],
  ["Yes", "success"],
  ["No", "error"],
  ["Error / 5xx", "error"],
  ["Webhook", "async"],
  ["Signal ON", "signal"],
];

function Tool({
  title,
  onClick,
  children,
  active,
  disabled = false,
  danger = false,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <Tooltip title={title} mouseEnterDelay={0.45}>
      <button
        type="button"
        aria-label={title}
        aria-pressed={active}
        className={
          "tool" + (active ? " active" : "") + (danger ? " danger" : "")
        }
        disabled={disabled}
        onClick={onClick}
      >
        {children}
      </button>
    </Tooltip>
  );
}

function Zoom({ onReset }: { onReset: () => void }) {
  const { t } = useI18n();
  const { zoom } = useViewport();
  // Keep port / resize hit areas the same physical size on screen no matter
  // the zoom level: the CSS uses 1/zoom to scale the invisible hit padding.
  useEffect(() => {
    document.documentElement.style.setProperty(
      "--rf-zoom-inv",
      String(1 / (zoom || 1)),
    );
  }, [zoom]);
  return (
    <Tooltip title={t("Reset zoom to 100%")} mouseEnterDelay={0.45}>
      <button type="button" className="zoom-value" onClick={onReset}>
        {Math.round(zoom * 100)}%
      </button>
    </Tooltip>
  );
}

export default function App() {
  const { t, locale } = useI18n();
  const s = useFlowStore(),
    p = current(),
    rf = useReactFlow<FNode>(),
    { message } = AntApp.useApp(),
    [panel, setPanel] = useState(""),
    [compact, setCompact] = useState(compactScreen.matches),
    [mobileMap, setMobileMap] = useState(
      () => stored(prefix() + "mobileMap") === "true",
    ),
    [desktopLib, setDesktopLib] = useState(
      () => stored(prefix() + "library") !== "false",
    ),
    [desktopInspector, setDesktopInspector] = useState(
      () => stored(prefix() + "inspector") !== "false",
    ),
    [focusMode, setFocusMode] = useState(false),
    [hand, setHand] = useState(false),
    [dismissed, dismiss] = useState(""),
    [mobilePane, setMobilePane] = useState(""),
    [spacePan, setSpacePan] = useState(false),
    [sim, setSim] = useState<SimState>({
      activeNode: "",
      visitedNodes: [],
      visitedEdges: [],
    }),
    { status, flush, receive } = useDocumentSave(s.doc),
    [settings, configure] = useState(() => {
      const defaults = { grid: 16, snap: true, dots: true, map: true };
      try {
        const value = JSON.parse(stored(prefix() + "canvas") ?? "null");
        if (
          value &&
          Number.isInteger(value.grid) &&
          value.grid >= 4 &&
          value.grid <= 100 &&
          [value.snap, value.dots, value.map].every(
            (v) => typeof v === "boolean",
          )
        )
          return {
            grid: Number(value.grid),
            snap: Boolean(value.snap),
            dots: Boolean(value.dots),
            map: Boolean(value.map),
          };
      } catch {
        /* Ignore unreadable preferences. */
      }
      return defaults;
    }),
    [drag, setDrag] = useState<Record<string, XYPosition>>({}),
    [sizing, setSizing] = useState<
      Record<string, { width: number; height: number }>
    >({}),
    [guide, setGuide] = useState<{ x?: number; y?: number }>({}),
    [edgeEdit, setEdgeEdit] = useState<{
      id: string;
      x: number;
      y: number;
      draft: string;
    } | null>(null),
    [quickPicker, setQuickPicker] = useState<{
      x: number;
      y: number;
      flowPos: XYPosition;
      sourceNodeId?: string;
      sourceHandleId?: string;
    } | null>(null);

  const connectOrigin = useRef<{
    nodeId: string;
    handleId: string;
  } | null>(null);
  const connectedOnDrop = useRef(false);
  const pointerPos = useRef<{ x: number; y: number }>({ x: 480, y: 300 });
  const dragRef = useRef<Record<string, XYPosition>>({});
  const guideSnap = useRef<{ dx?: number; dy?: number }>({});
  const guideHold = useRef<{ x?: number; y?: number }>({});
  const dragLead = useRef<string | null>(null);
  const measuredRef = useRef<Record<string, { width: number; height: number }>>(
    {},
  );
  const nodeCache = useRef<Map<string, FNode>>(new Map());
  const darkDataCache = useRef(new WeakMap<object, FNode["data"]>());

  const { dark, toggle: toggleTheme } = useTheme();
  const [present, setPresent] = useState(false);
  const laneDrag = useRef<{ group: FNode; members: FNode[] } | null>(null);
  function lanePositions(position: XYPosition) {
    const result: Record<string, XYPosition> = {};
    const lane = laneDrag.current;
    if (lane)
      for (const n of lane.members)
        result[n.id] = {
          x: n.position.x + position.x - lane.group.position.x,
          y: n.position.y + position.y - lane.group.position.y,
        };
    return result;
  }
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    page: string;
    node?: string;
    edge?: string;
  } | null>(null);
  const [simRequest, setSimRequest] = useState(0);
  function context(
    event: { preventDefault(): void; clientX: number; clientY: number },
    target: { node?: string; edge?: string },
  ) {
    event.preventDefault();
    if (present) return;
    setQuickPicker(null);
    if (target.node && !s.selected.includes(target.node))
      s.select([target.node]);
    if (target.edge) s.select([], target.edge);
    setMenu({ x: event.clientX, y: event.clientY, page: p.id, ...target });
  }
  useEffect(() => {
    setMenu(null);
    setEdgeEdit(null);
    setQuickPicker(null);
    setSimRequest(0);
    dismiss("");
  }, [p.id, s.doc.id]);
  const [preview, setPreview] = useState<{
    page: string;
    nodes: FNode[];
    edges: Edge[];
  } | null>(null);
  const previous = useRef(s.doc);
  useEffect(() => {
    document.title = s.doc.title + " · Flow Studio";
    window.history.replaceState(
      null,
      "",
      editor(s.doc.id, s.doc.pages.length > 1 ? p.id : undefined),
    );
  }, [s.doc.id, s.doc.title, p.id, s.doc.pages.length]);
  const [cursors, setCursors] = useState<
      Record<string, { page: string; x: number; y: number; time: number }>
    >({}),
    hub = useRef<ReturnType<typeof connect> | null>(null),
    moveAt = useRef(0),
    file = useRef<HTMLInputElement>(null),
    canvas = useRef<HTMLDivElement>(null),
    focusTarget = useRef<FNode | null>(null),
    [viewRequest, requestView] = useState(0),
    dragging = useRef(false);

  const lib = compact ? mobilePane === "library" : desktopLib && !focusMode;
  const inspect = compact
    ? mobilePane === "inspector"
    : desktopInspector && !focusMode;
  const panning = spacePan || hand;
  const showMap = compact ? mobileMap : settings.map;
  const toggleMap = (visible: boolean) => {
    if (compact) {
      setMobileMap(visible);
      persist(prefix() + "mobileMap", String(visible));
    } else configure((s) => ({ ...s, map: visible }));
  };

  useEffect(() => {
    persist(prefix() + "canvas", JSON.stringify(settings));
  }, [settings]);
  useEffect(() => {
    persist(prefix() + "library", String(desktopLib));
  }, [desktopLib]);
  useEffect(() => {
    persist(prefix() + "inspector", String(desktopInspector));
  }, [desktopInspector]);

  const toggleFocus = () => {
    setPanel("");
    setMobilePane("");
    setFocusMode((v) => !v);
  };
  const pageIssues = useMemo(() => issues(p), [p]);
  const issueNodeIds = useMemo(
    () => new Set(pageIssues.map((i) => i.id).filter(Boolean)),
    [pageIssues],
  );

  const showLib = (open: boolean) => {
    if (open) {
      setFocusMode(false);
      if (compact) setPanel("");
    }
    if (compact) setMobilePane(open ? "library" : "");
    else setDesktopLib(open);
  };

  const showInspector = (open: boolean) => {
    if (open) setFocusMode(false);
    if (compact) {
      if (open && DOCKED_PANELS.has(panel)) setPanel("");
      setMobilePane(open ? "inspector" : "");
    } else {
      if (DOCKED_PANELS.has(panel)) {
        setPanel("");
        setDesktopInspector(true);
      } else {
        setDesktopInspector(open);
      }
    }
  };

  useEffect(() => {
    const resize = () => {
      setCompact(compactScreen.matches);
      setMobilePane("");
    };
    compactScreen.addEventListener("change", resize);
    return () => compactScreen.removeEventListener("change", resize);
  }, []);

  useEffect(() => {
    const h = connect();
    hub.current = h;
    let live = true;
    const id = s.doc.id;
    h.on("Saved", (r: Remote) => {
      if (!live || r.id !== id || useFlowStore.getState().doc.id !== id) return;
      setPreview(null);
      if (!dragging.current) setDrag({});
      receive(r);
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
    const refresh = async () => {
      await join();
      if (live) void flush(true);
    };
    h.onreconnected(() => refresh().catch(() => h.stop()));
    let attempted = false;
    async function attempt() {
      if (live && h.state === "Disconnected")
        try {
          await h.start();
          if (live) {
            if (attempted) await refresh();
            else await join();
          }
        } catch {
          if (live) await h.stop();
        } finally {
          attempted = true;
        }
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
  }, [s.doc.id, flush, receive]);

  useEffect(() => {
    const t = setTimeout(() => {
      const target = focusTarget.current;
      focusTarget.current = null;
      if (target && p.nodes.some((n) => n.id === target.id)) {
        rf.setCenter(
          target.position.x + (target.width ?? 176) / 2,
          target.position.y + (target.height ?? 56) / 2,
          { zoom: 1.1 },
        );
      } else if (
        compactScreen.matches ||
        (p.viewport.zoom === 1 && p.viewport.x === 0 && p.viewport.y === 0)
      )
        rf.fitView({ padding: 0.23, maxZoom: 1.1 });
      else rf.setViewport(p.viewport);
    }, 80);
    return () => clearTimeout(t);
  }, [p.id, s.doc.id, viewRequest]);

  const fit = () => rf.fitView({ padding: 0.23, maxZoom: 1.1, duration: 220 });
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let width = element.clientWidth,
      height = element.clientHeight;
    let timer: number;
    const resize = new ResizeObserver(() => {
      if (width === element.clientWidth && height === element.clientHeight)
        return;
      const oldWidth = width,
        oldHeight = height;
      width = element.clientWidth;
      height = element.clientHeight;
      if (Math.abs(width - oldWidth) < 24 && Math.abs(height - oldHeight) < 100)
        return;
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (
          current().nodes.length &&
          !dragging.current &&
          !focusTarget.current &&
          !DOCKED_PANELS.has(panel)
        )
          void rf.fitView({ padding: 0.23, maxZoom: 1.1 });
      }, 90);
    });
    resize.observe(element);
    return () => {
      clearTimeout(timer);
      resize.disconnect();
    };
  }, [rf, panel]);

  const runAutoLayout = (dir: "TB" | "LR") => {
    if (
      p.nodes.some((n) =>
        p.layers.some((l) => l.id === n.data.layer && (l.locked || !l.visible)),
      )
    ) {
      message.info(
        t("Show and unlock the layers before arranging the whole page."),
      );
      return;
    }
    s.pageEdit((pg) => layout(pg, dir));
    setTimeout(fit, 70);
  };

  const connected = (event: string, ...args: unknown[]) => {
    if (hub.current?.state === "Connected")
      void hub.current.invoke(event, s.doc.id, ...args).catch(() => {});
  };

  const add = (
    shape: Shape,
    pos?: XYPosition,
    connectFrom?: { nodeId: string; handleId: string },
  ) => {
    const layer = p.layers.find((l) => l.visible && !l.locked);
    if (!layer) {
      message.info(t("Show and unlock a layer before adding a block."));
      return;
    }
    const rect = canvas.current!.getBoundingClientRect(),
      pt =
        pos ??
        rf.screenToFlowPosition({
          x: rect.left + rect.width * 0.5,
          y: rect.top + rect.height * 0.48,
        });
    const n = node(shape, t(defaultLabels[shape]), pt.x, pt.y);
    n.data.layer = layer.id;
    const w = n.width!,
      h = n.height!;
    const snap = (v: number) =>
      settings.snap ? Math.round(v / settings.grid) * settings.grid : v;
    n.position = { x: snap(pt.x - w / 2), y: snap(pt.y - h / 2) };
    if (!pos) {
      const visible = new Set(
        p.layers.filter((l) => l.visible).map((l) => l.id),
      );
      const column = p.nodes.filter(
        (other) =>
          visible.has(other.data.layer) &&
          other.data.shape !== "group" &&
          other.position.x < n.position.x + w + 12 &&
          other.position.x + (other.width ?? 176) + 12 > n.position.x,
      );
      for (const other of column.sort((a, b) => a.position.y - b.position.y)) {
        const below = other.position.y + (other.height ?? 56) + 16;
        if (n.position.y + h + 12 <= other.position.y) break;
        if (n.position.y < below) {
          n.position.y = settings.snap
            ? Math.ceil(below / settings.grid) * settings.grid
            : below;
        }
      }
      if (
        rf.flowToScreenPosition({ x: n.position.x, y: n.position.y + h }).y >
        rect.bottom - 48
      )
        rf.setCenter(n.position.x + w / 2, n.position.y + h / 2, {
          zoom: rf.getZoom(),
        });
    }
    s.pageEdit((page) => {
      page.nodes.push(n);
      if (connectFrom) {
        const src = page.nodes.find((o) => o.id === connectFrom.nodeId);
        if (
          src &&
          page.layers.some(
            (l) => l.id === src.data.layer && l.visible && !l.locked,
          )
        ) {
          const dx = n.position.x - src.position.x;
          const dy = n.position.y - src.position.y;
          const sh = connectFrom.handleId || "bottom";
          const th =
            sh === "right"
              ? "left"
              : sh === "left"
                ? "right"
                : sh === "top"
                  ? "bottom"
                  : Math.abs(dx) > Math.abs(dy) * 1.4
                    ? dx > 0
                      ? "left"
                      : "right"
                    : dy >= 0
                      ? "top"
                      : "bottom";
          let lbl = "";
          let sem: EdgeSemantic = "default";
          if (src.data.shape === "decision") {
            const existing = new Set(
              page.edges
                .filter((e) => e.source === src.id)
                .map((e) =>
                  String(e.label ?? "")
                    .trim()
                    .toLowerCase(),
                ),
            );
            if (
              sh === "left" &&
              !existing.has("no") &&
              !existing.has("không")
            ) {
              lbl = t("No");
              sem = "error";
            } else if (!existing.has("yes") && !existing.has("có")) {
              lbl = t("Yes");
              sem = "success";
            } else if (!existing.has("no") && !existing.has("không")) {
              lbl = t("No");
              sem = "error";
            }
          }
          page.edges.push(edge(src.id, n.id, sh, th, lbl, uid(), sem));
        }
      }
    });
    s.select([n.id]);
    if (compact) setMobilePane("");
  };

  const openCanvasQuickInsert = useCallback(() => {
    if (present || !canvas.current) return;
    const rect = canvas.current.getBoundingClientRect();
    const px =
      pointerPos.current.x >= rect.left && pointerPos.current.x <= rect.right
        ? pointerPos.current.x
        : rect.left + rect.width * 0.5;
    const py =
      pointerPos.current.y >= rect.top && pointerPos.current.y <= rect.bottom
        ? pointerPos.current.y
        : rect.top + rect.height * 0.45;
    setQuickPicker({
      x: px,
      y: py,
      flowPos: rf.screenToFlowPosition({ x: px, y: py }),
    });
  }, [present, rf]);

  const duplicate = useCallback(() => {
    const st = useFlowStore.getState();
    if (!st.selected.length) return;
    const pg = current();
    const editable = new Set(
      pg.layers.filter((l) => l.visible && !l.locked).map((l) => l.id),
    );
    const ids = new Map(
      pg.nodes
        .filter((n) => st.selected.includes(n.id) && editable.has(n.data.layer))
        .map((n) => [n.id, uid()]),
    );
    if (!ids.size) return;
    st.pageEdit((p) => {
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
    st.select([...ids.values()]);
  }, []);

  useEffect(() => {
    const shortcuts = () => setPanel("shortcuts");
    const isModalPanel =
      panel === "templates" ||
      panel === "find" ||
      panel === "workspace" ||
      panel === "history" ||
      panel === "shortcuts" ||
      !!mobilePane;

    const key = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector(".ant-modal-wrap:not([style*='display: none'])")
      )
        return;
      if (panel === "find" && e.key === "Escape") {
        e.preventDefault();
        setPanel("");
        return;
      }
      const inEditable = !!(e.target as HTMLElement)?.closest?.(
        "input,textarea,[contenteditable],.ant-select,.ant-modal,.quick-picker",
      );
      if (inEditable) return;
      if (present) {
        if (e.key === "Escape") {
          setPresent(false);
          setPanel("");
        }
        return;
      }

      if (e.code === "Space" && !isModalPanel) {
        if (!(e.target as HTMLElement)?.closest?.("button")) {
          e.preventDefault();
          setSpacePan(true);
          return;
        }
      }

      const ctrl = e.ctrlKey || e.metaKey,
        k = e.key.toLowerCase();

      if (ctrl && k === "k" && !isModalPanel) {
        e.preventDefault();
        setPanel("find");
        return;
      }

      if (e.key === "/" && !ctrl && !isModalPanel && !menu) {
        e.preventDefault();
        openCanvasQuickInsert();
        return;
      }

      if (isModalPanel || menu || quickPicker) return;

      if (!ctrl && !e.altKey) {
        if (k === "h" || k === "v") {
          e.preventDefault();
          setHand(k === "h");
          return;
        }
        if (k === "f") {
          e.preventDefault();
          if (!compact) toggleFocus();
          return;
        }
        if (e.shiftKey && e.code === "Digit1") {
          e.preventDefault();
          void fit();
          return;
        }
        if (e.key === "?") {
          e.preventDefault();
          setPanel("shortcuts");
          return;
        }
      }
      if (ctrl && ["a", "c", "x", "v"].includes(k)) {
        e.preventDefault();
        if (k === "a") selectAll();
        else if (k === "v") pasteSelection();
        else copySelection(k === "x");
        return;
      }
      if (ctrl && ["z", "y", "s", "d"].includes(k)) {
        e.preventDefault();
        if (k === "s") void flush();
        if (k === "d") duplicate();
        if (k === "y" || k === "z") s.undo(k === "y" || e.shiftKey);
      } else if (k === "delete" || k === "backspace") {
        e.preventDefault();
        removeSelection();
      } else if (k === "escape") {
        if (edgeEdit) setEdgeEdit(null);
        else if (s.selected.length || s.edgeId) s.select([]);
        else if (panel) setPanel("");
        else if (hand) setHand(false);
        else if (focusMode) setFocusMode(false);
      }
    };

    const keyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpacePan(false);
    };
    const clearSpace = () => setSpacePan(false);

    window.addEventListener("shortcuts", shortcuts);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", clearSpace);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", clearSpace);
      window.removeEventListener("shortcuts", shortcuts);
    };
  }, [
    s,
    flush,
    duplicate,
    panel,
    mobilePane,
    edgeEdit,
    present,
    menu,
    quickPicker,
    openCanvasQuickInsert,
    compact,
    hand,
    focusMode,
  ]);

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
  const visitedNodeSet = useMemo(
    () => new Set(sim.visitedNodes),
    [sim.visitedNodes],
  );
  const visitedEdgeSet = useMemo(
    () => new Set(sim.visitedEdges),
    [sim.visitedEdges],
  );

  const nodes = useMemo(() => {
    const previous = nodeCache.current;
    const next = new Map<string, FNode>();
    const built = visiblePage.nodes.map((n) => {
      const layer = p.layers.find((l) => l.id === n.data.layer);
      const isActive = sim.activeNode === n.id;
      const isVisited = !isActive && visitedNodeSet.has(n.id);
      const hasIssue = panel === "validate" && issueNodeIds.has(n.id);
      let data = n.data;
      if (dark && n.data.fill === colors[n.data.shape][0]) {
        let cached = darkDataCache.current.get(n.data);
        if (!cached) {
          cached = { ...n.data, fill: darkFills[n.data.shape] };
          darkDataCache.current.set(n.data, cached);
        }
        data = cached;
      }
      return {
        ...n,
        ...(measuredRef.current[n.id]
          ? { measured: measuredRef.current[n.id] }
          : {}),
        data,
        position: drag[n.id] ?? n.position,
        width: sizing[n.id]?.width ?? n.width,
        height: sizing[n.id]?.height ?? n.height,
        selected: s.selected.includes(n.id),
        hidden: layer?.visible === false,
        draggable: !present && !panning && !layer?.locked,
        connectable: !present && !layer?.locked,
        // Groups must stay behind everything they contain, even while they
        // are selected: React Flow adds +1000 to a selected node's z-index,
        // so a plain -1 became 999 and the group's opaque fill hid every
        // child block (and the first part of their wires) inside it.
        zIndex: n.data.shape === "group" ? -1001 : isActive ? 5 : undefined,
        className:
          (dark && n.data.fill === colors[n.data.shape][0]
            ? "dark-shape "
            : "") +
          (hasIssue ? "has-val-issue " : "") +
          (isActive ? "sim-active" : isVisited ? "sim-visited" : ""),
      };
    });
    // Reuse the previous object for untouched nodes so React Flow does not
    // re-render every node while one node is being dragged or resized.
    const result = built.map((n) => {
      const old = previous.get(n.id);
      const same =
        old &&
        old.position.x === n.position.x &&
        old.position.y === n.position.y &&
        old.width === n.width &&
        old.height === n.height &&
        old.selected === n.selected &&
        old.hidden === n.hidden &&
        old.draggable === n.draggable &&
        old.connectable === n.connectable &&
        old.zIndex === n.zIndex &&
        old.className === n.className &&
        old.data === n.data &&
        old.measured?.width === n.measured?.width &&
        old.measured?.height === n.measured?.height &&
        old.type === n.type;
      const value = (same ? old : n) as FNode;
      next.set(value.id, value);
      return value;
    });
    nodeCache.current = next;
    return result;
  }, [
    present,
    panning,
    dark,
    p,
    visiblePage,
    drag,
    sizing,
    s.selected,
    sim.activeNode,
    visitedNodeSet,
    panel,
    issueNodeIds,
  ]);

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
      visiblePage.edges.map((e) => {
        const isSelected = e.id === s.edgeId;
        const isSimEdge = visitedEdgeSet.has(e.id);
        const meta = (e.data ?? {}) as EdgeMeta;
        const baseStroke =
          (meta.semantic && EDGE_SEMANTICS[meta.semantic]?.color) ||
          (typeof e.style?.stroke === "string" ? e.style.stroke : "#778398");
        const strokeColor = isSimEdge
          ? "#2563eb"
          : isSelected
            ? "#2563eb"
            : baseStroke;
        const isBidi = Boolean(meta.bidirectional || e.markerStart);
        return {
          ...e,
          hidden: hiddenIds.has(e.source) || hiddenIds.has(e.target),
          selected: isSelected,
          animated: isSimEdge || e.animated,
          style: {
            ...e.style,
            stroke: strokeColor,
            strokeWidth: isSimEdge || isSelected ? 2.5 : 1.7,
          },
          labelStyle: {
            fill: dark ? "#e2e8f0" : "#334155",
            fontSize: 11.5,
            fontWeight: 650,
          },
          labelBgStyle: {
            fill: dark ? "#172538" : "#ffffff",
            fillOpacity: 0.94,
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: strokeColor,
            width: 15,
            height: 15,
          },
          ...(isBidi
            ? {
                markerStart: {
                  type: MarkerType.ArrowClosed,
                  color: strokeColor,
                  width: 15,
                  height: 15,
                },
              }
            : {}),
        };
      }),
    [visiblePage.edges, hiddenIds, s.edgeId, visitedEdgeSet, dark],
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
      const groupId = laneDrag.current?.group.id;
      if (groupId && positions[groupId])
        Object.assign(positions, lanePositions(positions[groupId]));
      // Magnetic alignment applied live: nudge the moving node(s) onto a
      // neighbour's edge or centre while the pointer is still down, so the
      // drop lands exactly on the guide line instead of jumping afterwards.
      if (!laneDrag.current) {
        const leadId = dragLead.current;
        const lead = leadId ? positions[leadId] : undefined;
        if (leadId && lead) {
          const src = p.nodes.find((n) => n.id === leadId);
          const w = sizing[leadId]?.width ?? src?.width ?? 176;
          const h = sizing[leadId]?.height ?? src?.height ?? 56;
          const tol = Math.max(4, 8 / (rf.getZoom() || 1));
          const moved = new Set(Object.keys(positions));
          const xa = [lead.x, lead.x + w / 2, lead.x + w];
          const ya = [lead.y, lead.y + h / 2, lead.y + h];
          let bx: { line: number; delta: number } | undefined;
          let by: { line: number; delta: number } | undefined;
          for (const o of p.nodes) {
            if (moved.has(o.id) || hiddenIds.has(o.id)) continue;
            const ow = o.width ?? 176,
              oh = o.height ?? 56;
            for (const line of [
              o.position.x,
              o.position.x + ow / 2,
              o.position.x + ow,
            ])
              for (const a of xa) {
                const delta = line - a;
                if (
                  Math.abs(delta) <= tol &&
                  (!bx || Math.abs(delta) < Math.abs(bx.delta))
                )
                  bx = { line, delta };
              }
            for (const line of [
              o.position.y,
              o.position.y + oh / 2,
              o.position.y + oh,
            ])
              for (const a of ya) {
                const delta = line - a;
                if (
                  Math.abs(delta) <= tol &&
                  (!by || Math.abs(delta) < Math.abs(by.delta))
                )
                  by = { line, delta };
              }
          }
          // Hysteresis: once an axis locks onto a guide, keep it until the
          // pointer pulls clearly away. Without this the node flickers between
          // snapped and free when hovering exactly at the tolerance edge.
          const held = guideHold.current;
          if (!bx && held.x !== undefined) {
            let near: { line: number; delta: number } | undefined;
            for (const a of xa) {
              const delta = held.x - a;
              if (!near || Math.abs(delta) < Math.abs(near.delta))
                near = { line: held.x, delta };
            }
            if (near && Math.abs(near.delta) <= tol * 1.7) bx = near;
          }
          if (!by && held.y !== undefined) {
            let near: { line: number; delta: number } | undefined;
            for (const a of ya) {
              const delta = held.y - a;
              if (!near || Math.abs(delta) < Math.abs(near.delta))
                near = { line: held.y, delta };
            }
            if (near && Math.abs(near.delta) <= tol * 1.7) by = near;
          }
          if (bx || by)
            for (const id of moved)
              positions[id] = {
                x: positions[id].x + (bx?.delta ?? 0),
                y: positions[id].y + (by?.delta ?? 0),
              };
          guideHold.current = { x: bx?.line, y: by?.line };
          guideSnap.current = { dx: bx?.delta, dy: by?.delta };
          setGuide((old) =>
            old.x === bx?.line && old.y === by?.line
              ? old
              : { x: bx?.line, y: by?.line },
          );
        }
      }
      dragRef.current = { ...dragRef.current, ...positions };
      setDrag((old) => ({ ...old, ...positions }));
      if (Date.now() - moveAt.current > 65) {
        connected("Delta", p.id, { positions });
        moveAt.current = Date.now();
      }
    }
    // Live resize: apply dimensions while dragging so the shape grows/shrinks
    // with the pointer instead of jumping only on release.
    const ds = cs.filter((c) => c.type === "dimensions" && c.dimensions);
    if (ds.length) {
      const live: Record<string, { width: number; height: number }> = {};
      const finished: { id: string; width: number; height: number }[] = [];
      for (const c of ds) {
        if (c.type !== "dimensions" || !c.dimensions) continue;
        const dim = { width: c.dimensions.width, height: c.dimensions.height };
        // Remember measurements so every later node object we pass down keeps
        // `measured`. Without it React Flow drops the node's handle bounds on
        // each move and every edge attached to the moving node disappears.
        const seen = measuredRef.current[c.id];
        measuredRef.current[c.id] =
          seen && seen.width === dim.width && seen.height === dim.height
            ? seen
            : dim;
        if (c.resizing) live[c.id] = dim;
        if (c.resizing === false) {
          if (!(c.id in live)) live[c.id] = dim;
          finished.push({ id: c.id, ...dim });
        }
      }
      if (Object.keys(live).length) setSizing((old) => ({ ...old, ...live }));
      if (finished.length) {
        s.pageEdit((pg) => {
          for (const f of finished) {
            const target = pg.nodes.find((n) => n.id === f.id);
            if (!target) continue;
            target.width = Math.round(f.width);
            target.height = Math.round(f.height);
            const pos = dragRef.current[f.id];
            if (pos)
              target.position = { x: Math.round(pos.x), y: Math.round(pos.y) };
          }
        });
        for (const f of finished) delete dragRef.current[f.id];
        setDrag((old) => {
          const next = { ...old };
          for (const f of finished) delete next[f.id];
          return next;
        });
        setSizing((old) => {
          const next = { ...old };
          for (const f of finished) delete next[f.id];
          return next;
        });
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

  const toggle = (v: string) => {
    setMobilePane("");
    if (DOCKED_PANELS.has(v)) setFocusMode(false);
    if (v === "simulate") setSimRequest(0);
    setPanel(panel === v ? "" : v);
  };

  const openEdgeEditor = (
    edgeObj: Edge,
    clientX?: number,
    clientY?: number,
  ) => {
    if (isEdgeLocked(p, edgeObj)) {
      message.info(
        t("Unlock the layers of both blocks to edit the connection."),
      );
      return;
    }
    const rect = canvas.current?.getBoundingClientRect();
    const x = Math.min(
      window.innerWidth - 260,
      Math.max(
        16,
        (clientX ?? (rect ? rect.left + rect.width / 2 : 400)) - 125,
      ),
    );
    const y = Math.min(
      window.innerHeight - 140,
      Math.max(60, (clientY ?? (rect ? rect.top + 88 : 160)) - 22),
    );
    setEdgeEdit({
      id: edgeObj.id,
      x,
      y,
      draft: String(edgeObj.label ?? ""),
    });
  };

  const commitEdgeEdit = (value: string, semantic?: EdgeSemantic) => {
    if (!edgeEdit) return;
    const targetId = edgeEdit.id;
    s.pageEdit((pg) => {
      const target = pg.edges.find((e) => e.id === targetId);
      if (target && !isEdgeLocked(pg, target)) {
        target.label = value.trim();
        if (semantic) applyEdgeSemantic(target, semantic);
      }
    });
    setEdgeEdit(null);
  };

  function menuItems() {
    if (!menu) return [];
    const pos = rf.screenToFlowPosition({ x: menu.x, y: menu.y });
    const n = p.nodes.find((n) => n.id === menu.node);
    const line = p.edges.find((e) => e.id === menu.edge);
    const item = (
      label: string,
      onClick: () => void,
      disabled = false,
      icon?: React.ReactNode,
    ) => ({
      key: label,
      label,
      icon,
      onClick,
      disabled,
    });
    const group = (
      label: string,
      children: ReturnType<typeof item>[],
      disabled = false,
      icon?: React.ReactNode,
    ) => ({ key: label, label, icon, children, disabled });
    const layer = p.layers.find((l) => l.visible && !l.locked);
    if (n) {
      const locked = p.layers.find((l) => l.id === n.data.layer)?.locked;
      return [
        item(
          t("Edit label"),
          () =>
            document
              .querySelector(
                `.react-flow__node[data-id="${CSS.escape(n.id)}"] .shape-node`,
              )
              ?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })),
          locked,
          <Pencil size={14} />,
        ),
        group(
          t("Change block type"),
          shapes.map((shape) =>
            item(t(names[shape]), () =>
              s.pageEdit((pg) => {
                const dst = pg.nodes.find((v) => v.id === n.id)!;
                const defaults = node(shape, dst.data.label, 0, 0);
                Object.assign(dst, {
                  width: defaults.width,
                  height: defaults.height,
                });
                Object.assign(dst.data, {
                  shape,
                  fill: defaults.data.fill,
                  stroke: defaults.data.stroke,
                  dashed: defaults.data.dashed,
                  protocol: dst.data.protocol || defaults.data.protocol,
                });
              }),
            ),
          ),
          locked,
          <Shapes size={14} />,
        ),
        item(
          t("Simulate from here"),
          () => {
            s.select([n.id]);
            setSimRequest((i) => i + 1);
            setPanel("simulate");
          },
          n.data.shape === "group",
          <Play size={14} />,
        ),
        item(t("Copy"), () => copySelection(), false, <Copy size={14} />),
        item(t("Cut"), () => copySelection(true), locked, <Scissors size={14} />),
        item(t("Duplicate"), duplicate, locked, <CopyPlus size={14} />),
        group(
          t("Move to layer"),
          p.layers.map((l) => ({
            ...item(
              l.name,
              () =>
                s.pageEdit((pg) => {
                  pg.nodes.find((v) => v.id === n.id)!.data.layer = l.id;
                }),
              l.locked || !l.visible,
            ),
            key: l.id,
          })),
          locked,
          <Layers3 size={14} />,
        ),
        item(t("Delete"), removeSelection, locked, <Trash2 size={14} />),
      ];
    }
    if (line) {
      if (isEdgeLocked(p, line)) {
        return [item(t("Connection belongs to a locked layer"), () => {}, true)];
      }
      const change = (fn: (e: Edge) => void) =>
        s.pageEdit((pg) => fn(pg.edges.find((e) => e.id === line.id)!));
      const curMeta = (line.data ?? {}) as EdgeMeta;
      return [
        item(
          t("Insert step here"),
          () =>
            s.pageEdit((pg) => {
              const step = node(
                "process",
                t("Process step"),
                pos.x - 88,
                pos.y - 28,
              );
              step.data.layer = layer!.id;
              pg.nodes.push(step);
              const original = pg.edges.find((e) => e.id === line.id)!;
              pg.edges.push({
                ...original,
                id: uid(),
                label: "",
                source: step.id,
                sourceHandle: "bottom",
              });
              original.target = step.id;
              original.targetHandle = "top";
            }),
          !layer,
          <PlusCircle size={14} />,
        ),
        group(
          t("Connection type"),
          (Object.keys(EDGE_SEMANTICS) as EdgeSemantic[]).map((sem) =>
            item(t(EDGE_SEMANTICS[sem].label), () =>
              change((e) => applyEdgeSemantic(e, sem)),
            ),
          ),
          false,
          <Sparkles size={14} />,
        ),
        group(
          t("Quick labels"),
          POPOVER_EDGE_CHIPS.map(([v, sem]) =>
            item(t(v), () =>
              change((e) => {
                e.label = t(v);
                applyEdgeSemantic(e, sem);
              }),
            ),
          ).concat(
            item(t("Custom…"), () => openEdgeEditor(line, menu.x, menu.y)),
          ),
          false,
          <Tag size={14} />,
        ),
        item(
          curMeta.bidirectional
            ? t("One-way (→)")
            : t("Bidirectional sync (↔)"),
          () =>
            change((e) =>
              applyEdgeSemantic(
                e,
                (e.data as EdgeMeta | undefined)?.semantic ?? "default",
                !curMeta.bidirectional,
              ),
            ),
          false,
          <Repeat size={14} />,
        ),
        item(
          t("Reverse direction"),
          () =>
            change((e) => {
              [e.source, e.target] = [e.target, e.source];
              [e.sourceHandle, e.targetHandle] = [
                e.targetHandle,
                e.sourceHandle,
              ];
            }),
          false,
          <ArrowLeftRight size={14} />,
        ),
        group(
          t("Connection line style"),
          ["SmoothStep", "Straight", "Bezier"].map((v) =>
            item(t(v === "Bezier" ? "Bézier curve" : v === "Straight" ? "Straight line" : "Rounded orthogonal"), () =>
              change((e) => {
                e.type = v === "Bezier" ? "default" : v.toLowerCase();
              }),
            ),
          ),
          false,
          <Spline size={14} />,
        ),
        item(t("Delete connection"), removeSelection, false, <Trash2 size={14} />),
      ];
    }
    return [
      group(
        t("Add block"),
        shapes.map((shape) => item(t(names[shape]), () => add(shape, pos))),
        !layer,
        <Plus size={14} />,
      ),
      item(
        t("Paste here"),
        () => pasteSelection(pos),
        !s.clipboard.nodes.length || !layer,
        <ClipboardPaste size={14} />,
      ),
      item(t("Select all"), selectAll, false, <CheckSquare size={14} />),
      group(
        t("Auto layout"),
        [
          item(
            t("Vertical (TB)"),
            () => runAutoLayout("TB"),
            false,
            <ArrowDown size={14} />,
          ),
          item(
            t("Horizontal (LR)"),
            () => runAutoLayout("LR"),
            false,
            <ArrowRight size={14} />,
          ),
        ],
        false,
        <Network size={14} />,
      ),
      item(t("Fit to frame (Shift 1)"), fit, false, <Scan size={14} />),
    ];
  }
  const palette = (
    <ShapePalette
      onTemplates={() => {
        setMobilePane("");
        setPanel("templates");
      }}
      page={p}
      onAdd={add}
      onCollapse={() => showLib(false)}
    />
  );
  const inspector = (
    <PropertiesInspector
      page={p}
      settings={{ ...settings, map: showMap }}
      configure={(v) =>
        v.map !== undefined
          ? toggleMap(v.map)
          : configure({ ...settings, ...v })
      }
      onCollapse={!compact ? () => showInspector(false) : undefined}
      onDuplicate={duplicate}
    />
  );

  function presentDiagram() {
    setPresent(true);
    setMenu(null);
    setQuickPicker(null);
    setPanel("");
    setMobilePane("");
    s.select([]);
    requestAnimationFrame(fit);
  }

  function startFlow(kind: StarterKind) {
    const layer = p.layers.find((l) => l.visible && !l.locked);
    if (!layer) {
      message.info(t("Show and unlock a layer to add a starter flow."));
      return;
    }
    s.pageEdit((pg) => addStarter(pg, kind, layer.id));
    s.select([]);
    requestAnimationFrame(() => rf.fitView({ maxZoom: 1.1, padding: 0.28 }));
  }

  async function importFile(f?: File) {
    if (!f) return;
    try {
      const raw = await f.text();
      if (useFlowStore.getState().doc.id !== s.doc.id) return;
      if (/\.json$/i.test(f.name)) {
        const d = JSON.parse(raw);
        const pages = parsePages(d.pages ?? JSON.parse(d.pagesJson));
        const title = (
          (typeof d.title === "string" && d.title.trim()) ||
          f.name
        ).slice(0, 200);
        if (!(await flush())) {
          message.warning(t("Sync the current diagram before importing."));
          return;
        }
        const current = useFlowStore.getState().doc;
        try {
          const imported = await createDiagram(title, pages, current.projectId);
          if (useFlowStore.getState().doc !== current) {
            message.info(
              t(
                "The file was imported into the project and the diagram being edited was kept.",
              ),
            );
            return;
          }
          s.open(imported);
        } catch {
          message.error(
            t(
              "Could not create a diagram from this file. Check the content and connection.",
            ),
          );
          return;
        }
      } else {
        const imported = blank(
          f.name.replace(/\.[^.]*$/, "").slice(0, 150) || "Mermaid",
        );
        fromMermaid(raw, imported);
        s.edit((d) => d.pages.push(imported));
        s.switchPage(imported.id);
      }
      setPanel("");
      message.success(
        /\.json$/i.test(f.name)
          ? t("Imported as a new diagram.")
          : t("Added a page from the Mermaid file."),
      );
    } catch (e) {
      message.error(
        e instanceof SyntaxError
          ? t("Invalid JSON file.")
          : e instanceof Error
            ? e.message.slice(0, 200)
            : t("Could not read the file."),
      );
    }
  }

  const selectedEdge = s.edgeId
    ? p.edges.find((ed) => ed.id === s.edgeId)
    : undefined;
  const singleNode =
    s.selected.length === 1
      ? p.nodes.find((nd) => nd.id === s.selected[0])
      : undefined;
  const lockedSelection = selectedEdge
    ? isEdgeLocked(p, selectedEdge)
    : s.selected.length > 0 &&
      !p.nodes.some(
        (n) =>
          s.selected.includes(n.id) &&
          p.layers.some((l) => l.id === n.data.layer && l.visible && !l.locked),
      );
  const hasFlowShapes = p.nodes.some((n) => n.data.shape !== "group");
  const commands: Command[] = [
    {
      title: t("Quick insert block"),
      icon: PlusCircle,
      keywords: "insert add chen khoi nhanh",
      shortcut: "/",
      run: () => {
        setPanel("");
        openCanvasQuickInsert();
      },
    },
    {
      title: t("Fit to frame"),
      icon: Scan,
      keywords: "fit zoom vua khung",
      shortcut: "Shift 1",
      run: () => {
        setPanel("");
        void fit();
      },
    },
    {
      title: t("Template gallery"),
      icon: LayoutTemplate,
      keywords: "template thu vien mau",
      run: () => toggle("templates"),
    },
    {
      title: t("Validate flow"),
      icon: ShieldCheck,
      keywords: "validate check kiem tra luong",
      run: () => toggle("validate"),
    },
    {
      title: t("Simulate flow"),
      icon: Play,
      keywords: "run simulate mo phong luong",
      run: () => toggle("simulate"),
    },
    {
      title: t("Mermaid code"),
      icon: Code2,
      keywords: "code ma mermaid",
      run: () => toggle("mermaid"),
    },
    {
      title: t("Version history"),
      icon: History,
      keywords: "history snapshot version lich su phien ban",
      run: () => toggle("history"),
    },
    {
      title: t("Present"),
      icon: Presentation,
      keywords: "presentation trinh chieu",
      run: presentDiagram,
    },
    {
      title: t("Switch diagram"),
      icon: FileStack,
      keywords: "workspace chuyen so do",
      run: () => toggle("workspace"),
    },
    {
      title: dark ? t("Light theme") : t("Dark theme"),
      icon: SlidersHorizontal,
      keywords: "theme dark light giao dien",
      run: () => {
        setPanel("");
        toggleTheme();
      },
    },
    {
      title: t("Keyboard shortcuts"),
      icon: Keyboard,
      keywords: "shortcuts phim tat",
      shortcut: "?",
      run: () => toggle("shortcuts"),
    },
  ];
  if (!compact)
    commands.push({
      title: focusMode ? t("Exit focus mode") : t("Focus mode"),
      icon: Maximize2,
      keywords: "focus tap trung",
      shortcut: "F",
      run: toggleFocus,
    });

  return (
    <Layout
      className={present ? "studio presenting" : "studio"}
      hasSider={false}
    >
      <input
        ref={file}
        type="file"
        accept=".json,.mmd,.mermaid,.txt"
        hidden
        onChange={(e) => {
          void importFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {panel === "templates" && (
        <TemplateGallery close={() => setPanel("")} fit={fit} />
      )}
      {menu?.page === p.id && (
        <ContextMenu
          {...menu}
          close={() => setMenu(null)}
          items={menuItems()}
        />
      )}
      {quickPicker && (
        <QuickNodePicker
          x={quickPicker.x}
          y={quickPicker.y}
          connecting={!!quickPicker.sourceNodeId}
          onClose={() => setQuickPicker(null)}
          onPick={(shape) => {
            const qp = quickPicker;
            setQuickPicker(null);
            add(
              shape,
              qp.flowPos,
              qp.sourceNodeId
                ? {
                    nodeId: qp.sourceNodeId,
                    handleId: qp.sourceHandleId ?? "bottom",
                  }
                : undefined,
            );
          }}
        />
      )}
      <EditorHeader
        status={status}
        save={flush}
        compact={compact}
        panel={panel}
        toggle={toggle}
        present={presentDiagram}
        importFile={() => file.current?.click()}
      />

      <section className="editor-tools" aria-label={t("Edit diagram")}>
        <div
          className="command-bar"
          role="toolbar"
          aria-label={t("Diagram tools")}
        >
          {!compact && (
            <>
              <Tool
                title={t("Select (V)")}
                active={!panning}
                onClick={() => setHand(false)}
              >
                <MousePointer2 size={16} />
              </Tool>
              <Tool
                title={t("Pan (H)")}
                active={panning}
                onClick={() => setHand(true)}
              >
                <Hand size={16} />
              </Tool>
              <i className="divider" />
            </>
          )}
          <Tool
            title={t("Quick insert block (/)")}
            onClick={openCanvasQuickInsert}
          >
            <PlusCircle size={16} />
            <span className="cmd-label">{t("Add block")}</span>
          </Tool>
          <Tool
            title={t("Undo (Ctrl Z)")}
            disabled={!s.past.length}
            onClick={() => s.undo()}
          >
            <Undo2 size={16} />
          </Tool>
          <Tool
            title={t("Redo (Ctrl Y)")}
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
                {
                  key: "TB",
                  icon: <ArrowDown size={14} />,
                  label: t("Vertical top to bottom"),
                },
                {
                  key: "LR",
                  icon: <ArrowRight size={14} />,
                  label: t("Horizontal left to right"),
                },
              ],
              onClick: ({ key }) => runAutoLayout(key as "TB" | "LR"),
            }}
          >
            <Tooltip title={t("Auto layout")} mouseEnterDelay={0.45}>
              <button
                type="button"
                className="tool icon-dropdown-btn"
                aria-label={t("Auto layout")}
              >
                <Network size={16} />
                <span className="cmd-label">{t("Arrange")}</span>
                <ChevronDown size={11} />
              </button>
            </Tooltip>
          </Dropdown>
          <Tooltip
            title={
              hasFlowShapes
                ? pageIssues.length
                  ? t("Validate ({count} issues)", {
                      count: pageIssues.length,
                    })
                  : t("No issues found")
                : t("Validate flow")
            }
            mouseEnterDelay={0.45}
          >
            <button
              type="button"
              className={
                "tool validate-btn " + (panel === "validate" ? "active" : "")
              }
              aria-pressed={panel === "validate"}
              aria-label={t("Validate flow")}
              onClick={() => toggle("validate")}
            >
              <ShieldCheck size={16} />
              <span className="cmd-label">{t("Validate")}</span>
              {hasFlowShapes && (
                <em
                  className={
                    "val-dot " + (pageIssues.length ? "has-issues" : "ok")
                  }
                >
                  {pageIssues.length > 0 ? pageIssues.length : ""}
                </em>
              )}
            </button>
          </Tooltip>
          <div className="grow" />
          <button
            type="button"
            className={"find-tool" + (panel === "find" ? " active" : "")}
            aria-label={t("Find blocks and commands ({shortcut})", {
              shortcut: findShortcut,
            })}
            onClick={() => setPanel("find")}
          >
            <Search size={14} />
            <span>{t("Find blocks or commands")}</span>
            <kbd>{findShortcut}</kbd>
          </button>
          <Tooltip
            title={
              panel === "simulate"
                ? t("Stop simulation")
                : t("Simulate step by step")
            }
            placement="bottom"
            mouseEnterDelay={0.45}
          >
            <button
              type="button"
              className={
                "sim-btn sim-btn-wide" + (panel === "simulate" ? " active" : "")
              }
              aria-label={
                panel === "simulate"
                  ? t("Stop simulation")
                  : t("Simulate flow")
              }
              onClick={() => toggle("simulate")}
            >
              {panel === "simulate" ? (
                <StopIcon size={14} fill="currentColor" />
              ) : (
                <Play size={14} fill="currentColor" />
              )}
              <span>
                {panel === "simulate" ? t("Stop") : t("Simulate")}
              </span>
            </button>
          </Tooltip>
          <i className="divider" />
          {!compact && (
            <Tool
              title={
                focusMode ? t("Exit focus mode (F)") : t("Focus (F)")
              }
              active={focusMode}
              onClick={toggleFocus}
            >
              {focusMode ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </Tool>
          )}
          <Tool
            title={t("Show or hide properties panel")}
            active={inspect && (compact || !DOCKED_PANELS.has(panel))}
            onClick={() => showInspector(!inspect)}
          >
            <SlidersHorizontal size={16} />
          </Tool>
        </div>
      </section>
      <SaveFeedback status={status} retry={flush} />
      <Layout className="work" hasSider>
        {!present && !compact && lib && palette}
        <Layout.Content className="center">
          <div
            className={"canvas" + (panning ? " is-panning" : "")}
            ref={canvas}
            role="tabpanel"
            id="page-canvas"
            aria-labelledby={"page-" + p.id}
            onDoubleClickCapture={(e) => {
              if (
                present ||
                panning ||
                !(e.target as HTMLElement).classList.contains(
                  "react-flow__pane",
                )
              )
                return;
              e.preventDefault();
              const { clientX: x, clientY: y } = e;
              setQuickPicker({
                x,
                y,
                flowPos: rf.screenToFlowPosition({ x, y }),
              });
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (present) return;
              const k = e.dataTransfer.getData("shape") as Shape;
              if (shapes.includes(k))
                add(k, rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
            }}
            onMouseMove={(e) => {
              pointerPos.current = { x: e.clientX, y: e.clientY };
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
            {present && (
              <div className="present-controls">
                <Button onClick={() => toggle("simulate")}>
                  {t("Simulate")}
                </Button>
                <Button onClick={() => setPresent(false)}>
                  {t("Exit presentation")}
                </Button>
              </div>
            )}
            {!present && !lib && (
              <div className="canvas-lib-toggle">
                <Tool title={t("Open library")} onClick={() => showLib(true)}>
                  <PanelLeftOpen size={16} />
                </Tool>
              </div>
            )}

            <ReactFlow<FNode>
              zoomOnDoubleClick={false}
              onPaneContextMenu={(e) => context(e, {})}
              onNodeContextMenu={(e, n) => context(e, { node: n.id })}
              onEdgeContextMenu={(e, line) => context(e, { edge: line.id })}
              colorMode={dark ? "dark" : "light"}
              nodes={nodes}
              edges={edges}
              nodeTypes={types}
              onNodesChange={changes}
              deleteKeyCode={null}
              connectionMode={ConnectionMode.Loose}
              onConnectStart={(_, params) => {
                connectedOnDrop.current = false;
                connectOrigin.current = params.nodeId
                  ? {
                      nodeId: params.nodeId,
                      handleId: params.handleId ?? "bottom",
                    }
                  : null;
              }}
              onConnect={(c) => {
                connectedOnDrop.current = true;
                if (present || isEdgeLocked(p, c)) return;
                s.pageEdit((pg) =>
                  pg.edges.push(
                    edge(
                      c.source,
                      c.target,
                      c.sourceHandle ?? "bottom",
                      c.targetHandle ?? "top",
                    ),
                  ),
                );
              }}
              onConnectEnd={(event) => {
                const origin = connectOrigin.current;
                connectOrigin.current = null;
                if (connectedOnDrop.current || !origin || present) return;
                const targetEl = event.target as HTMLElement | null;
                if (
                  targetEl?.closest(".react-flow__handle,.react-flow__node")
                ) {
                  return;
                }
                const pt =
                  "changedTouches" in event
                    ? event.changedTouches[0]
                    : (event as MouseEvent);
                if (!pt) return;
                setQuickPicker({
                  x: pt.clientX,
                  y: pt.clientY,
                  flowPos: rf.screenToFlowPosition({
                    x: pt.clientX,
                    y: pt.clientY,
                  }),
                  sourceNodeId: origin.nodeId,
                  sourceHandleId: origin.handleId,
                });
              }}
              onEdgeClick={(_, e) => s.select([], e.id)}
              onEdgeDoubleClick={(ev, e) => {
                if (present) return;
                s.select([], e.id);
                openEdgeEditor(e, ev.clientX, ev.clientY);
              }}
              onPaneClick={() => {
                s.select([]);
                setEdgeEdit(null);
                setQuickPicker(null);
              }}
              onNodeDragStart={(event, n) => {
                guideSnap.current = {};
                guideHold.current = {};
                setGuide({});
                dragLead.current = n.id;
                const group = p.nodes.find((v) => v.id === n.id);
                laneDrag.current = null;
                if (group?.data.shape === "group" && !event.altKey) {
                  const { x, y } = group.position;
                  const members = p.nodes.filter(
                    (v) =>
                      v.id !== group.id &&
                      p.layers.some(
                        (l) => l.id === v.data.layer && l.visible && !l.locked,
                      ) &&
                      v.position.x >= x &&
                      v.position.y >= y &&
                      v.position.x + (v.width ?? 176) <=
                        x + (group.width ?? 340) &&
                      v.position.y + (v.height ?? 56) <=
                        y + (group.height ?? 200),
                  );
                  laneDrag.current = { group, members };
                }
                dragging.current = true;
              }}
              onNodeDragStop={(_, n, dragged) => {
                const grid = settings.grid;
                const snap = (v: number) =>
                  settings.snap ? Math.round(v / grid) * grid : Math.round(v);
                const { dx, dy } = guideSnap.current;
                const lead = dragged.find((d) => d.id === n.id) ?? dragged[0];
                const leadPos = lead
                  ? (dragRef.current[lead.id] ?? lead.position)
                  : undefined;
                // guideSnap is already folded into dragRef positions while
                // dragging; this only aligns whatever is left to the grid.
                const targetX = leadPos
                  ? dx !== undefined
                    ? Math.round(leadPos.x)
                    : snap(leadPos.x)
                  : 0;
                const targetY = leadPos
                  ? dy !== undefined
                    ? Math.round(leadPos.y)
                    : snap(leadPos.y)
                  : 0;
                const offX = leadPos ? targetX - leadPos.x : 0;
                const offY = leadPos ? targetY - leadPos.y : 0;
                s.pageEdit((pg) => {
                  for (const d of dragged) {
                    const target = pg.nodes.find((o) => o.id === d.id);
                    if (!target) continue;
                    // Move the whole selection by the lead node's snapped
                    // delta so relative spacing stays intact.
                    const pos = dragRef.current[d.id] ?? d.position;
                    target.position = {
                      x: Math.round(pos.x + offX),
                      y: Math.round(pos.y + offY),
                    };
                  }
                  const group = pg.nodes.find(
                    (v) => v.id === laneDrag.current?.group.id,
                  );
                  if (group) {
                    const positions = lanePositions(group.position);
                    for (const child of pg.nodes)
                      if (positions[child.id])
                        child.position = positions[child.id];
                  }
                });
                laneDrag.current = null;
                dragLead.current = null;
                guideSnap.current = {};
                guideHold.current = {};
                dragRef.current = {};
                setDrag({});
                setGuide({});
                dragging.current = false;
                connected("Delta", p.id, { positions: {} });
              }}
              onMoveEnd={(event, v) => {
                if (event && !present) s.setViewport(v);
              }}
              nodeDragThreshold={2}
              elementsSelectable={!present}
              panOnDrag={panning || present || compact ? [0, 1] : [1]}
              nodesDraggable={!panning && !present}
              selectionOnDrag={!present && !panning && !compact}
              selectionMode={SelectionMode.Partial}
              connectionLineType={ConnectionLineType.SmoothStep}
              connectionLineStyle={{ stroke: "#2563eb", strokeWidth: 2 }}
              connectionRadius={30}
              isValidConnection={(c) => c.source !== c.target}
              autoPanOnConnect
              autoPanOnNodeDrag
              minZoom={0.15}
              maxZoom={3}
              proOptions={{ hideAttribution: true }}
            >
              {settings.dots && (
                <Background
                  variant={BackgroundVariant.Dots}
                  gap={settings.grid}
                  size={1.2}
                  color="var(--dot-grid)"
                />
              )}
              {!present && !focusMode && p.nodes.length > 0 && showMap && (
                <MiniMap
                  pannable
                  zoomable
                  nodeColor={(n) => String(n.data.fill)}
                  nodeStrokeColor={(n) => String(n.data.stroke)}
                  nodeStrokeWidth={2}
                  maskColor={
                    dark ? "rgba(5,12,23,.55)" : "rgba(225,230,237,.48)"
                  }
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
                      {t("Editor {id}", { id: id.slice(-3) })}
                    </span>
                  ))}
              </ViewportPortal>
            </ReactFlow>

            {p.nodes.length === 0 && dismissed !== p.id && !present && (
              <section className="starter-card" aria-label={t("Start diagram")}>
                <button
                  className="dismiss-starter"
                  aria-label={t("Hide suggestion")}
                  onClick={() => dismiss(p.id)}
                >
                  ×
                </button>
                <h2>{t("Start a diagram")}</h2>
                <p>
                  {t(
                    "Double-click the empty canvas to add a block or choose a starter flow below.",
                  )}
                </p>
                <div className="starter-options">
                  <button type="button" onClick={() => startFlow("linear")}>
                    <MoveRight size={20} />
                    <span>{t("Sequential")}</span>
                  </button>
                  <button type="button" onClick={() => startFlow("decision")}>
                    <GitBranch size={20} />
                    <span>{t("Branching")}</span>
                  </button>
                  <button type="button" onClick={() => startFlow("machine")}>
                    <Cpu size={20} />
                    <span>{t("PLC machine")}</span>
                  </button>
                  <button type="button" onClick={() => startFlow("api")}>
                    <Globe size={20} />
                    <span>API</span>
                  </button>
                </div>
                <div className="starter-footer">
                  <button
                    type="button"
                    className="starter-gallery-btn"
                    onClick={() => setPanel("templates")}
                  >
                    <LayoutTemplate size={15} />
                    {t("See all templates")}
                  </button>
                  <button
                    type="button"
                    className="browse-shapes"
                    onClick={() => file.current?.click()}
                  >
                    {t("Import JSON or Mermaid")}
                  </button>
                </div>
              </section>
            )}

            {!present &&
              !lockedSelection &&
              panel !== "simulate" &&
              (s.selected.length > 0 || selectedEdge) && (
                <div
                  className="alignment"
                  role="toolbar"
                  aria-label={t("Selection tools")}
                >
                  {s.selected.length > 1 ? (
                    <>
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
                          title={t(
                            [
                              "Align left",
                              "Align horizontal centers",
                              "Align right",
                              "Align top",
                              "Align vertical centers",
                              "Align bottom",
                              "Distribute horizontally",
                              "Distribute vertically",
                            ][i],
                          )}
                          onClick={() => align(i)}
                        >
                          <I size={15} />
                        </Tool>
                      ))}
                      <i className="divider" />
                      <Tool
                        title={t("Duplicate selection (Ctrl D)")}
                        onClick={duplicate}
                      >
                        <Copy size={14} />
                      </Tool>
                      <Tool
                        title={t("Delete selection (Del)")}
                        danger
                        onClick={removeSelection}
                      >
                        <Trash2 size={14} />
                      </Tool>
                    </>
                  ) : singleNode ? (
                    <>
                      <div className="floating-swatches">
                        {swatches.map((c) => (
                          <button
                            key={c}
                            type="button"
                            title={t("Fill color {color}", { color: c })}
                            aria-label={t("Fill color {color}", { color: c })}
                            className={
                              singleNode.data.fill.toLowerCase() === c
                                ? "picked"
                                : ""
                            }
                            style={{ background: c }}
                            onClick={() =>
                              s.pageEdit((pg) => {
                                const target = pg.nodes.find(
                                  (nd) => nd.id === singleNode.id,
                                );
                                if (target) target.data.fill = c;
                              })
                            }
                          />
                        ))}
                      </div>
                      <i className="divider" />
                      {singleNode.data.shape !== "group" && (
                        <Tool
                          title={t("Simulate from this step")}
                          onClick={() => {
                            setSimRequest((i) => i + 1);
                            setPanel("simulate");
                          }}
                        >
                          <Play size={14} />
                        </Tool>
                      )}
                      <Tool title={t("Duplicate (Ctrl D)")} onClick={duplicate}>
                        <Copy size={14} />
                      </Tool>
                      <Tool
                        title={t("Delete block (Del)")}
                        danger
                        onClick={removeSelection}
                      >
                        <Trash2 size={14} />
                      </Tool>
                    </>
                  ) : selectedEdge ? (
                    <>
                      <div className="edge-sem-dots">
                        {(Object.keys(EDGE_SEMANTICS) as EdgeSemantic[]).map(
                          (sem) => {
                            const active =
                              ((selectedEdge.data as EdgeMeta | undefined)
                                ?.semantic ?? "default") === sem;
                            return (
                              <Tooltip
                                key={sem}
                                title={t(EDGE_SEMANTICS[sem].label)}
                              >
                                <button
                                  type="button"
                                  aria-label={t(EDGE_SEMANTICS[sem].label)}
                                  className={active ? "picked" : ""}
                                  style={{
                                    background: EDGE_SEMANTICS[sem].color,
                                  }}
                                  onClick={() =>
                                    s.pageEdit((pg) => {
                                      const target = pg.edges.find(
                                        (ed) => ed.id === selectedEdge.id,
                                      );
                                      if (target)
                                        applyEdgeSemantic(target, sem);
                                    })
                                  }
                                />
                              </Tooltip>
                            );
                          },
                        )}
                      </div>
                      <i className="divider" />
                      <Tool
                        title={t("Edit connection label")}
                        onClick={() => openEdgeEditor(selectedEdge)}
                      >
                        <Tag size={14} />
                      </Tool>
                      <Tool
                        title={t("Switch one-way or two-way connection")}
                        active={
                          !!(selectedEdge.data as EdgeMeta | undefined)
                            ?.bidirectional
                        }
                        onClick={() =>
                          s.pageEdit((pg) => {
                            const target = pg.edges.find(
                              (ed) => ed.id === selectedEdge.id,
                            );
                            if (target) {
                              const cur = (target.data ?? {}) as EdgeMeta;
                              applyEdgeSemantic(
                                target,
                                cur.semantic ?? "default",
                                !cur.bidirectional,
                              );
                            }
                          })
                        }
                      >
                        <Repeat size={14} />
                      </Tool>
                      <Tool
                        title={t("Toggle motion effect")}
                        active={!!selectedEdge.animated}
                        onClick={() =>
                          s.pageEdit((pg) => {
                            const target = pg.edges.find(
                              (ed) => ed.id === selectedEdge.id,
                            );
                            if (target) target.animated = !target.animated;
                          })
                        }
                      >
                        <Sparkles size={14} />
                      </Tool>
                      <Tool
                        title={t("Reverse direction")}
                        onClick={() =>
                          s.pageEdit((pg) => {
                            const target = pg.edges.find(
                              (ed) => ed.id === selectedEdge.id,
                            );
                            if (!target) return;
                            const src = target.source;
                            const sh = target.sourceHandle;
                            target.source = target.target;
                            target.target = src;
                            target.sourceHandle = target.targetHandle;
                            target.targetHandle = sh;
                          })
                        }
                      >
                        <ArrowLeftRight size={14} />
                      </Tool>
                      <i className="divider" />
                      <Tool
                        title={t("Delete connection (Del)")}
                        danger
                        onClick={removeSelection}
                      >
                        <Trash2 size={14} />
                      </Tool>
                    </>
                  ) : null}
                </div>
              )}

            <div className="zoom-strip">
              {compact && (
                <Tool
                  title={t("Pan (H)")}
                  active={panning}
                  onClick={() => setHand((v) => !v)}
                >
                  <Hand size={15} />
                </Tool>
              )}
              <Tool title={t("Zoom out")} onClick={() => rf.zoomOut()}>
                <Minus size={15} />
              </Tool>
              <Zoom onReset={() => rf.zoomTo(1, { duration: 200 })} />
              <Tool title={t("Zoom in")} onClick={() => rf.zoomIn()}>
                <Plus size={15} />
              </Tool>
              <i className="divider" />
              <Tool
                title={t("Fit to frame (Shift 1)")}
                onClick={fit}
              >
                <Scan size={15} />
              </Tool>
              {!focusMode && (
                <Tool
                  title={t("Show or hide minimap")}
                  active={showMap}
                  onClick={() => toggleMap(!showMap)}
                >
                  <MapIcon size={15} />
                </Tool>
              )}
            </div>
          </div>

          <PageTabs readOnly={present} />
        </Layout.Content>

        {!compact && DOCKED_PANELS.has(panel) ? (
          <Panels
            kind={panel}
            simRequest={simRequest}
            compact={false}
            close={() => setPanel("")}
            onOpenInspector={() => {
              setPanel("");
              setDesktopInspector(true);
            }}
            save={flush}
            onSimChange={setSim}
            openDoc={s.open}
          />
        ) : (
          !present && !compact && inspect && inspector
        )}
      </Layout>

      <footer className="statusbar">
        {compact ? (
          <SaveBadge status={status} save={flush} />
        ) : (
          <span>
            {s.selected.length
              ? t("{count} blocks selected", { count: s.selected.length })
              : s.edgeId
                ? t("Connection selected")
                : t("Press / to insert a block · Hold Space to pan")}
          </span>
        )}
        <i className="divider" />
        <span>
          <Layers3 size={12} />
          {t("{count} layers", { count: p.layers.length })}
        </span>
        <i className="divider" />
        <span>
          {t("{blocks} blocks · {wires} wires", {
            blocks: p.nodes.length,
            wires: p.edges.length,
          })}
        </span>
        <div className="grow" />
        <span>
          {t("Grid")} <b>{settings.grid} px</b>
        </span>
        <i className="divider" />
        <button
          type="button"
          onClick={() => configure({ ...settings, snap: !settings.snap })}
        >
          {t("Snap to grid")}{" "}
          <b>{settings.snap ? t("on") : t("off")}</b>
        </button>
        <i className="divider" />
        <Tooltip title={t("Keyboard shortcuts")}>
          <button
            type="button"
            aria-label={t("Keyboard shortcuts")}
            onClick={() => setPanel("shortcuts")}
          >
            <Keyboard size={14} />
          </button>
        </Tooltip>
      </footer>

      {compact && (
        <Drawer
          open={!!mobilePane}
          title={lib ? t("Block library") : t("Properties")}
          placement={lib ? "left" : "right"}
          width="min(300px, 90vw)"
          rootClassName="mobile-pane"
          onClose={() => setMobilePane("")}
        >
          {lib ? palette : inspector}
        </Drawer>
      )}

      <ShapeFinder
        open={panel === "find"}
        commands={commands}
        pages={s.doc.pages}
        close={() => setPanel("")}
        onChoose={(page, node) => {
          focusTarget.current = node;
          s.switchPage(page.id);
          s.select([node.id]);
          requestView((v) => v + 1);
          setPanel("");
        }}
      />

      {panel !== "templates" &&
        panel !== "find" &&
        (compact || !DOCKED_PANELS.has(panel)) && (
          <Panels
            kind={panel}
            simRequest={simRequest}
            compact={compact}
            close={() => setPanel("")}
            save={flush}
            onSimChange={setSim}
            openDoc={s.open}
          />
        )}

      {edgeEdit && (
        <div
          className="edge-popover"
          style={{ left: edgeEdit.x, top: edgeEdit.y }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <input
            className="edge-input"
            autoFocus
            placeholder={t("Connection label (200 OK, Signal ON…)")}
            value={edgeEdit.draft}
            onChange={(ev) =>
              setEdgeEdit({ ...edgeEdit, draft: ev.target.value })
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitEdgeEdit(edgeEdit.draft);
              } else if (e.key === "Escape") {
                e.preventDefault();
                setEdgeEdit(null);
              }
            }}
          />
          <div className="edge-popover-chips">
            {POPOVER_EDGE_CHIPS.map(([lbl, sem]) => (
              <button
                type="button"
                key={lbl}
                onClick={() => commitEdgeEdit(t(lbl), sem)}
              >
                {t(lbl)}
              </button>
            ))}
            <button
              type="button"
              className="apply"
              onClick={() => commitEdgeEdit(edgeEdit.draft)}
            >
              OK
            </button>
          </div>
        </div>
      )}
    </Layout>
  );
}
