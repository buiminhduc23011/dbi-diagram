import { MarkerType, type Node, type Edge, type Viewport } from "@xyflow/react";
export const shapes = [
  "terminal",
  "process",
  "decision",
  "io",
  "module",
  "database",
  "group",
] as const;
export type Shape = (typeof shapes)[number];
export const names: Record<Shape, string> = {
  terminal: "Start / End",
  process: "Process",
  decision: "Decision",
  io: "Input / Output",
  module: "Subroutine",
  database: "Database",
  group: "Group",
};
export const colors: Record<Shape, [string, string]> = {
  terminal: ["#e5f5ec", "#4a9a74"],
  process: ["#eaf1ff", "#5884d9"],
  decision: ["#fff4d8", "#c29a35"],
  io: ["#f0ebfc", "#9372cc"],
  module: ["#eaf1ff", "#6885bd"],
  database: ["#eeeafd", "#9077c9"],
  group: ["#f4f6f8", "#8390a1"],
};
export type ShapeData = {
  shape: Shape;
  label: string;
  fill: string;
  stroke: string;
  fontSize: number;
  dashed: boolean;
  layer: string;
  metadata: { key: string; value: string }[];
  linkedPage?: string;
};
export type FNode = Node<ShapeData, "shape">;
export type Page = {
  direction?: "TB" | "LR";
  id: string;
  name: string;
  nodes: FNode[];
  edges: Edge[];
  layers: { id: string; name: string; visible: boolean; locked: boolean }[];
  viewport: Viewport;
};
export type Doc = { projectId?: string; projectName?: string; id: string; title: string; pages: Page[] };
export const uid = () => crypto.randomUUID();
export const blank = (name = "Page 1"): Page => ({
  id: uid(),
  name,
  nodes: [],
  edges: [],
  layers: [{ id: "main", name: "Default layer", visible: true, locked: false }],
  viewport: { x: 0, y: 0, zoom: 1 },
});
export function node(
  shape: Shape,
  label: string,
  x: number,
  y: number,
  id: string = uid(),
): FNode {
  const [fill, stroke] = colors[shape];
  return {
    id,
    type: "shape",
    position: { x, y },
    width: shape === "group" ? 320 : shape === "decision" ? 186 : 172,
    height: shape === "decision" ? 88 : shape === "group" ? 160 : 54,
    data: {
      shape,
      label,
      fill,
      stroke,
      fontSize: 14,
      dashed: shape === "group",
      layer: "main",
      metadata: [],
    },
  };
}

export function fitNodeSize(target: FNode): void {
  const { shape, label, fontSize } = target.data;
  if (shape === "group") return;
  const text = label.trim();
  if (!text) return;

  const baseW = shape === "decision" ? 186 : 172;
  const baseH = shape === "decision" ? 88 : shape === "database" ? 64 : 54;
  const curW = target.width ?? baseW;
  const curH = target.height ?? baseH;

  const charW = fontSize * 0.58;
  const lineH = Math.ceil(fontSize * 1.32);
  const padX =
    shape === "decision"
      ? 68
      : shape === "io"
        ? 58
        : shape === "terminal" || shape === "module"
          ? 52
          : 44;
  const padY =
    shape === "decision" ? 48 : shape === "database" ? 34 : 22;

  const paragraphs = text.split(/\r?\n/);
  const longestLen = Math.max(...paragraphs.map((p) => p.length), 1);
  const maxAutoW = shape === "decision" ? 280 : 260;

  let nextW = curW;
  const singleLineW = Math.ceil(longestLen * charW + padX);
  if (singleLineW > curW) {
    nextW = Math.min(Math.max(curW, maxAutoW), singleLineW);
  }

  const usableW = Math.max(
    48,
    shape === "decision" ? nextW * 0.54 : nextW - padX,
  );
  const charsPerLine = Math.max(4, Math.floor(usableW / charW));

  let totalLines = 0;
  for (const para of paragraphs) {
    if (!para.length) {
      totalLines += 1;
      continue;
    }
    const words = para.split(/\s+/);
    let lineLen = 0;
    let lines = 1;
    for (const word of words) {
      if (word.length > charsPerLine) {
        if (lineLen > 0) {
          lines += 1;
          lineLen = 0;
        }
        const chunks = Math.ceil(word.length / charsPerLine);
        lines += chunks - 1;
        lineLen = word.length % charsPerLine || charsPerLine;
      } else if (lineLen === 0) {
        lineLen = word.length;
      } else if (lineLen + 1 + word.length <= charsPerLine) {
        lineLen += 1 + word.length;
      } else {
        lines += 1;
        lineLen = word.length;
      }
    }
    totalLines += lines;
  }

  const neededH =
    shape === "decision"
      ? Math.ceil(totalLines * lineH * 1.45 + padY)
      : Math.ceil(totalLines * lineH + padY);

  target.width = Math.max(baseW, Math.round(nextW));
  target.height = Math.max(baseH, curH, Math.round(neededH));
}
export function edge(
  source: string,
  target: string,
  sourceHandle = "bottom",
  targetHandle = "top",
  label = "",
  id: string = uid(),
): Edge {
  return {
    id,
    source,
    target,
    sourceHandle,
    targetHandle,
    type: "smoothstep",
    label,
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color: "#778398",
      width: 15,
      height: 15,
    },
    style: { stroke: "#778398", strokeWidth: 1.5 },
    labelStyle: { fill: "#526071", fontSize: 12, fontWeight: 600 },
    labelBgStyle: { fill: "#f4f5f7" },
    labelBgPadding: [5, 3],
  };
}
export function example(): Doc {
  const p = blank("Order flow");
  p.nodes = [
    node("terminal", "Order received", 210, 0, "order"),
    node("process", "Review order", 210, 104, "review"),
    node("decision", "In stock?", 203, 211, "stock"),
    node("io", "Notify customer", 18, 341, "notify"),
    node("process", "Prepare shipment", 404, 341, "prepare"),
    node("terminal", "Order on hold", 18, 451, "hold"),
    node("terminal", "Order fulfilled", 404, 451, "done"),
  ];
  p.nodes[1].data.metadata = [{ key: "owner", value: "Operations" }];
  p.edges = [
    edge("order", "review"),
    edge("review", "stock"),
    edge("stock", "notify", "left", "top", "No"),
    edge("stock", "prepare", "right", "top", "Yes"),
    edge("notify", "hold"),
    edge("prepare", "done"),
  ];
  return { id: uid(), title: "Order fulfillment", pages: [p] };
}
export function parsePages(raw: unknown): Page[] {
  if (!Array.isArray(raw) || !raw.length)
    throw Error("A workspace needs at least one page.");
  const ids = new Set<string>();
  for (const p of raw) {
    if (
      !p ||
      typeof p.id !== "string" ||
      ids.has(p.id) ||
      typeof p.name !== "string" ||
      !Array.isArray(p.nodes) ||
      !Array.isArray(p.edges) ||
      !Array.isArray(p.layers) ||
      !p.layers.length ||
      !p.viewport ||
      ![p.viewport.x, p.viewport.y, p.viewport.zoom].every(Number.isFinite)
    )
      throw Error("Invalid page structure.");
    ids.add(p.id);
    const ns = new Set<string>();
    const layers = new Set<string>();
    for (const l of p.layers) {
      if (
        !l ||
        typeof l.id !== "string" ||
        layers.has(l.id) ||
        typeof l.name !== "string" ||
        typeof l.locked !== "boolean" ||
        typeof l.visible !== "boolean"
      )
        throw Error("Invalid layer.");
      layers.add(l.id);
    }
    for (const n of p.nodes) {
      if (
        !n ||
        typeof n.id !== "string" ||
        !n.id ||
        ns.has(n.id) ||
        !shapes.includes(n.data?.shape) ||
        typeof n.data.label !== "string" ||
        !Array.isArray(n.data.metadata) ||
        !n.data.metadata.every(
          (v: { key: string; value: string }) =>
            v && typeof v.key === "string" && typeof v.value === "string",
        ) ||
        typeof n.data.fill !== "string" ||
        typeof n.data.stroke !== "string" ||
        !Number.isFinite(n.data.fontSize) ||
        !layers.has(n.data.layer) ||
        !Number.isFinite(n.position?.x) ||
        !Number.isFinite(n.position?.y)
      )
        throw Error("Invalid shape.");
      ns.add(n.id);
    }
    const edgeIds = new Set<string>();
    for (const e of p.edges) {
      if (
        !e ||
        typeof e.id !== "string" ||
        edgeIds.has(e.id) ||
        !ns.has(e.source) ||
        !ns.has(e.target) ||
        (e.label != null && typeof e.label !== "string")
      )
        throw Error("Invalid connection.");
      edgeIds.add(e.id);
    }
  }
  return raw;
}
