import { MarkerType, type Node, type Edge, type Viewport } from "@xyflow/react";
import { t } from "./i18n";

export const shapes = [
  "terminal",
  "process",
  "decision",
  "delay",
  "machine",
  "io",
  "api",
  "event",
  "queue",
  "database",
  "external",
  "module",
  "group",
] as const;

export type Shape = (typeof shapes)[number];

export const names: Record<Shape, string> = {
  terminal: "Start / End",
  process: "Process",
  decision: "Condition",
  delay: "Delay",
  machine: "Machine / PLC",
  io: "I/O Signal",
  api: "API Call",
  event: "Event",
  queue: "Queue",
  database: "Database",
  external: "Partner",
  module: "Subflow",
  group: "Zone",
};

export type ShapeCategory = "logic" | "machine" | "api" | "architecture";

export const shapeCategory: Record<Shape, ShapeCategory> = {
  terminal: "logic",
  process: "logic",
  decision: "logic",
  delay: "logic",
  machine: "machine",
  io: "machine",
  api: "api",
  event: "api",
  queue: "api",
  external: "api",
  database: "architecture",
  module: "architecture",
  group: "architecture",
};

export const categoryLabels: Record<ShapeCategory, string> = {
  logic: "Flow and logic",
  machine: "Machines and devices",
  api: "APIs and integrations",
  architecture: "Data and zones",
};

export const shapeKeywords: Record<Shape, string> = {
  terminal: "start end trigger finish begin stop bat dau ket thuc",
  process: "process step action task worker xu ly buoc",
  decision: "decision condition branch gateway if switch dieu kien re nhanh",
  delay: "timer delay wait sleep timeout cron polling cho doi thoi gian",
  machine:
    "machine plc robot cnc scada sensor actuator conveyor vision may tu dong",
  io: "input output signal register hmi barcode data doc ghi tin hieu",
  api: "api http rest graphql grpc soap endpoint request response goi api",
  event:
    "webhook event callback alarm fault interrupt mqtt trigger su kien canh bao",
  queue: "queue broker kafka rabbitmq mqtt stream buffer pubsub hang doi",
  database:
    "database storage sql redis historian timeseries cache co so du lieu",
  external:
    "external partner third-party erp sap bank vendor cloud doi tac ben ngoai",
  module: "subroutine module subflow page drilldown chuong trinh con",
  group: "group swimlane zone pool system boundary vung he thong",
};

export const defaultLabels: Record<Shape, string> = {
  terminal: "Start",
  process: "Process step",
  decision: "Condition?",
  delay: "Wait 5 seconds",
  machine: "Control PLC",
  io: "Read / write I/O",
  api: "Send API request",
  event: "Event",
  queue: "Queue",
  database: "Database",
  external: "Partner",
  module: "Subflow",
  group: "Zone",
};

export const colors: Record<Shape, [string, string]> = {
  terminal: ["#e5f5ec", "#3d8b66"],
  process: ["#eaf1ff", "#4a78d1"],
  decision: ["#fff4d8", "#c28a27"],
  delay: ["#ffedd5", "#c2591a"],
  machine: ["#e0f2fe", "#0277bd"],
  io: ["#f0ebfc", "#8257c9"],
  api: ["#dbeafe", "#1d4ed8"],
  event: ["#fae8ff", "#a21caf"],
  queue: ["#ccfbf1", "#0f766e"],
  database: ["#eeeafd", "#7c5cc4"],
  external: ["#ffe4e6", "#be123c"],
  module: ["#eaf1ff", "#5c78b0"],
  group: ["#f4f6f8", "#64748b"],
};

export const darkFills: Record<Shape, string> = {
  terminal: "#194237",
  process: "#203959",
  decision: "#52421e",
  delay: "#4d2c19",
  machine: "#163b54",
  io: "#3c3154",
  api: "#1c3664",
  event: "#47204d",
  queue: "#164240",
  database: "#383151",
  external: "#4c1d2b",
  module: "#293951",
  group: "#1e2c3e",
};

export const PROTOCOL_OPTIONS = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "WEBHOOK",
  "gRPC",
  "MQTT",
  "OPC-UA",
  "MODBUS",
  "PLC-IO",
  "TCP/IP",
  "AMQP",
  "CRON",
] as const;

export type EdgeSemantic = "default" | "success" | "error" | "async" | "signal";

export const EDGE_SEMANTICS: Record<
  EdgeSemantic,
  { label: string; color: string; dashed?: boolean; animated?: boolean }
> = {
  default: { label: "Standard", color: "#778398" },
  success: { label: "Success", color: "#16a34a" },
  error: { label: "Error", color: "#dc2626", dashed: true },
  async: {
    label: "Asynchronous",
    color: "#2563eb",
    dashed: true,
    animated: true,
  },
  signal: { label: "Device signal", color: "#0891b2" },
};

export function protocolTone(protocol?: string): string {
  const p = (protocol ?? "").trim().toUpperCase();
  if (!p) return "neutral";
  if (p === "GET" || p === "200" || p === "OK") return "get";
  if (p === "POST" || p === "GRPC" || p === "TCP/IP") return "post";
  if (p === "PUT" || p === "PATCH" || p === "CRON") return "put";
  if (p === "DELETE" || p === "ALARM" || p === "FAULT") return "delete";
  if (p === "WEBHOOK" || p === "AMQP") return "webhook";
  if (p === "MQTT" || p === "OPC-UA" || p === "MODBUS" || p === "PLC-IO")
    return "ot";
  return "neutral";
}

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
  protocol?: string;
  endpoint?: string;
  payload?: string;
  sla?: string;
};

export type EdgeMeta = {
  semantic?: EdgeSemantic;
  bidirectional?: boolean;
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

/** A connection is editable only while both endpoints can be edited. */
export function isEdgeLocked(
  page: Page,
  edge: Pick<Edge, "source" | "target">,
) {
  return [edge.source, edge.target].some((id) => {
    const node = page.nodes.find((n) => n.id === id);
    const layer = page.layers.find((l) => l.id === node?.data.layer);
    return !layer?.visible || layer.locked;
  });
}

export type Doc = {
  projectId?: string;
  projectName?: string;
  id: string;
  title: string;
  pages: Page[];
};

export const uid = () => crypto.randomUUID();

export const blank = (name = t("Page 1")): Page => ({
  id: uid(),
  name,
  nodes: [],
  edges: [],
  layers: [{ id: "main", name: t("Default layer"), visible: true, locked: false }],
  viewport: { x: 0, y: 0, zoom: 1 },
});

export function defaultDimensions(shape: Shape): [number, number] {
  if (shape === "group") return [340, 200];
  if (shape === "decision") return [196, 92];
  if (shape === "api" || shape === "machine" || shape === "external")
    return [196, 64];
  if (shape === "database" || shape === "queue") return [184, 62];
  if (shape === "event") return [188, 60];
  if (shape === "delay") return [168, 56];
  return [176, 56];
}

export function node(
  shape: Shape,
  label: string,
  x: number,
  y: number,
  id: string = uid(),
): FNode {
  const [fill, stroke] = colors[shape];
  const [width, height] = defaultDimensions(shape);
  const presetProtocol =
    shape === "api"
      ? "POST"
      : shape === "event"
        ? "WEBHOOK"
        : shape === "machine"
          ? "PLC-IO"
          : shape === "queue"
            ? "MQTT"
            : undefined;
  return {
    id,
    type: "shape",
    position: { x, y },
    width,
    height,
    data: {
      shape,
      label,
      fill,
      stroke,
      fontSize: 13.5,
      dashed: shape === "group" || shape === "external",
      layer: "main",
      metadata: [],
      ...(presetProtocol ? { protocol: presetProtocol } : {}),
    },
  };
}

export function fitNodeSize(target: FNode): void {
  const { shape, label, fontSize, endpoint } = target.data;
  if (shape === "group") return;
  const text = label.trim();
  if (!text) return;

  const [baseW, baseH] = defaultDimensions(shape);
  const curW = target.width ?? baseW;
  const curH = target.height ?? baseH;

  const charW = fontSize * 0.58;
  const lineH = Math.ceil(fontSize * 1.32);
  // The drum on a queue occupies a percentage of the whole block. Keep the
  // same 71% label area here and in the rendered node, including its icon.
  const labelRatio = shape === "queue" ? 0.71 : 1;
  const padX = {
    decision: 72,
    event: 58,
    io: 58,
    terminal: 62,
    module: 66,
    delay: 52,
    queue: 22,
    api: 50,
    process: 50,
    machine: 50,
    database: 50,
    external: 50,
  }[shape];
  const extraSubtitleH = endpoint?.trim() ? 19 : 0;
  const linkHeight = shape === "module" && target.data.linkedPage ? 22 : 0;
  const padY =
    (shape === "decision"
      ? 48
      : shape === "api" || shape === "machine" || shape === "external"
        ? 28
        : 22) +
    extraSubtitleH +
    linkHeight;

  const paragraphs = text.split(/\r?\n/);
  const subLen = endpoint?.trim()
    ? Math.ceil(endpoint.trim().length * 0.85)
    : 0;
  const longestLen = Math.max(...paragraphs.map((p) => p.length), subLen, 1);
  const maxAutoW = shape === "decision" ? 290 : 276;

  let nextW = curW;
  const singleLineW = Math.ceil((longestLen * charW + padX) / labelRatio);
  if (singleLineW > curW) {
    nextW = Math.min(Math.max(curW, maxAutoW), singleLineW);
  }

  const usableW = Math.max(
    48,
    shape === "decision" ? nextW * 0.54 : nextW * labelRatio - padX,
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
      : shape === "database"
        ? Math.ceil((totalLines * lineH + extraSubtitleH + 6) / 0.61)
        : Math.ceil(totalLines * lineH + padY);

  target.width = Math.max(baseW, Math.round(nextW));
  target.height = Math.max(baseH, curH, Math.round(neededH));
}

export function applyEdgeSemantic(
  target: Edge,
  semantic: EdgeSemantic,
  bidirectional?: boolean,
): Edge {
  const cfg = EDGE_SEMANTICS[semantic] ?? EDGE_SEMANTICS.default;
  const isBidi =
    bidirectional ??
    Boolean((target.data as EdgeMeta | undefined)?.bidirectional);
  target.data = {
    ...(typeof target.data === "object" && target.data ? target.data : {}),
    semantic,
    bidirectional: isBidi,
  };
  target.animated = cfg.animated ?? target.animated ?? false;
  target.style = {
    ...target.style,
    stroke: cfg.color,
    strokeWidth: 1.65,
    strokeDasharray: cfg.dashed ? "5 4" : undefined,
  };
  target.markerEnd = {
    type: MarkerType.ArrowClosed,
    color: cfg.color,
    width: 15,
    height: 15,
  };
  if (isBidi) {
    target.markerStart = {
      type: MarkerType.ArrowClosed,
      color: cfg.color,
      width: 15,
      height: 15,
    };
  } else {
    delete target.markerStart;
  }
  return target;
}

export function edge(
  source: string,
  target: string,
  sourceHandle = "bottom",
  targetHandle = "top",
  label = "",
  id: string = uid(),
  semantic: EdgeSemantic = "default",
): Edge {
  const cfg = EDGE_SEMANTICS[semantic];
  return applyEdgeSemantic(
    {
      id,
      source,
      target,
      sourceHandle,
      targetHandle,
      type: "smoothstep",
      label,
      style: { stroke: cfg.color, strokeWidth: 1.65 },
      labelStyle: { fill: "#334155", fontSize: 11.5, fontWeight: 650 },
      labelBgStyle: { fill: "#f8fafc", fillOpacity: 0.94 },
      labelBgPadding: [6, 3],
      labelBgBorderRadius: 5,
    },
    semantic,
    false,
  );
}

export function example(): Doc {
  const p = blank("Machine & API Flow");
  const trigger = node("event", "Barcode Scanned", 220, 20, "scan");
  trigger.data.protocol = "PLC-IO";
  trigger.data.endpoint = "Scanner-01 · DI_04";

  const plc = node("machine", "Verify Workpiece", 216, 132, "plc");
  plc.data.protocol = "OPC-UA";
  plc.data.endpoint = "PLC-LineA · DB10.W0";
  plc.data.metadata = [{ key: "owner", value: "PLC Line A" }];

  const apiCall = node("api", "Sync MES WorkOrder", 216, 248, "mes");
  apiCall.data.protocol = "POST";
  apiCall.data.endpoint = "/api/v1/mes/check-in";
  apiCall.data.sla = "150ms · 2x";
  apiCall.data.payload =
    '{\n  "serial": "SN-2026-881",\n  "station": "LINE_A_01"\n}';

  const check = node("decision", "MES Approved?", 216, 368, "approved");

  const fault = node("io", "Trigger Reject & Alarm", 16, 512, "alarm");
  fault.data.protocol = "MODBUS";
  fault.data.endpoint = "Coil 0x0104 = ON";

  const robot = node("machine", "Robot Pick & Assemble", 420, 512, "robot");
  robot.data.protocol = "TCP/IP";
  robot.data.endpoint = "Robot-Arm-02 · Prog #4";
  robot.data.metadata = [{ key: "status", value: "Live" }];

  const hold = node("terminal", "Rejected to Buffer", 26, 628, "hold");
  const done = node("terminal", "Cycle Complete", 430, 628, "done");

  p.nodes = [trigger, plc, apiCall, check, fault, robot, hold, done];
  p.edges = [
    edge("scan", "plc", "bottom", "top", "Signal ON", uid(), "signal"),
    edge("plc", "mes"),
    edge("mes", "approved"),
    edge("approved", "alarm", "left", "top", "4xx / Reject", uid(), "error"),
    edge("approved", "robot", "right", "top", "200 OK", uid(), "success"),
    edge("alarm", "hold"),
    edge("robot", "done"),
  ];
  return { id: uid(), title: "MES & PLC Assembly Flow", pages: [p] };
}

export function parsePages(raw: unknown): Page[] {
  if (!Array.isArray(raw) || !raw.length)
    throw Error(t("A diagram needs at least one page."));
  const ids = new Set<string>();
  for (const p of raw) {
    if (
      !p ||
      typeof p.id !== "string" ||
      !p.id.trim() ||
      ids.has(p.id) ||
      typeof p.name !== "string" ||
      !Array.isArray(p.nodes) ||
      !Array.isArray(p.edges) ||
      !Array.isArray(p.layers) ||
      !p.layers.length ||
      !p.viewport ||
      ![p.viewport.x, p.viewport.y, p.viewport.zoom].every(Number.isFinite) ||
      p.viewport.zoom <= 0
    )
      throw Error(t("Invalid page structure."));
    ids.add(p.id);
    const ns = new Set<string>();
    const layers = new Set<string>();
    for (const l of p.layers) {
      if (
        !l ||
        typeof l.id !== "string" ||
        !l.id.trim() ||
        layers.has(l.id) ||
        typeof l.name !== "string" ||
        typeof l.locked !== "boolean" ||
        typeof l.visible !== "boolean"
      )
        throw Error(t("Invalid layer."));
      layers.add(l.id);
    }
    for (const n of p.nodes) {
      if (
        !n ||
        typeof n.id !== "string" ||
        !n.id.trim() ||
        n.type !== "shape" ||
        ns.has(n.id) ||
        !shapes.includes(n.data?.shape) ||
        typeof n.data.label !== "string" ||
        ["protocol", "endpoint", "sla", "payload", "linkedPage"].some(
          (k) => n.data[k] != null && typeof n.data[k] !== "string",
        ) ||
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
        throw Error(t("Invalid block."));
      ns.add(n.id);
    }
    const edgeIds = new Set<string>();
    for (const e of p.edges) {
      if (
        !e ||
        typeof e.id !== "string" ||
        !e.id.trim() ||
        edgeIds.has(e.id) ||
        !ns.has(e.source) ||
        !ns.has(e.target) ||
        (e.label != null && typeof e.label !== "string")
      )
        throw Error(t("Invalid connection."));
      edgeIds.add(e.id);
    }
  }
  return raw;
}
