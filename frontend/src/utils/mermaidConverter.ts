import { node, edge, fitNodeSize, type Page, type Shape } from "../model";
import { layout } from "./autoLayout";
import { t } from "../i18n";

const wrap: Record<Shape, [string, string]> = {
  terminal: ["([", "])"],
  process: ["[", "]"],
  decision: ["{", "}"],
  delay: ["([", "])"],
  machine: ["[[", "]]"],
  io: ["[/", "/]"],
  api: ["(", ")"],
  event: ["{{", "}}"],
  queue: ["[(", ")]"],
  database: ["[(", ")]"],
  external: [">", "]"],
  module: ["[[", "]]"],
  group: ["[", "]"],
};

const canonicalImportOrder: Shape[] = [
  "event",
  "terminal",
  "module",
  "database",
  "io",
  "decision",
  "api",
  "external",
  "process",
];

const esc = (v: string) =>
  v
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("|", "&#124;")
    .replaceAll("\n", " ");

const un = (v: string) =>
  v
    .replaceAll("&#124;", "|")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");

const ident = (s: string) => "n_" + s.replaceAll("-", "_");

export function toMermaid(p: Page) {
  return [
    "flowchart " + (p.direction ?? "TB"),
    ...p.nodes
      .filter((n) => n.data.shape !== "group")
      .map((n) => {
        const [a, b] = wrap[n.data.shape];
        const prefix = n.data.protocol ? `[${n.data.protocol}] ` : "";
        const suffix = n.data.endpoint ? ` (${n.data.endpoint})` : "";
        return (
          "  " +
          ident(n.id) +
          a +
          '"' +
          esc(prefix + n.data.label + suffix) +
          '"' +
          b
        );
      }),
    ...p.edges.map((e) => {
      const arrow = e.style?.strokeDasharray ? " -.->" : " -->";
      return (
        "  " +
        ident(e.source) +
        arrow +
        (e.label ? "|" + esc(String(e.label)) + "|" : "") +
        " " +
        ident(e.target)
      );
    }),
  ].join("\n");
}

export function fromMermaid(code: string, p: Page) {
  const lines = code
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/;$/, ""))
    .filter((l) => l && !l.startsWith("%%"));
  const head = lines.shift()?.match(/^(?:flowchart|graph)\s+(TB|TD|LR)$/i);
  if (!head) throw Error(t("Start with flowchart TB or flowchart LR."));
  if (!lines.length) throw Error(t("Declare at least one block."));
  const layer = p.layers.find((l) => l.visible && !l.locked);
  if (!layer) throw Error(t("A visible, unlocked layer is required."));
  const prior = new Map(p.nodes.map((n) => [ident(n.id), n]));
  const nodes = new Map<string, Page["nodes"][number]>();
  const edges: Page["edges"] = [];

  function parse(s: string) {
    const m = s.trim().match(/^([\w-]+)(.*)$/);
    if (!m) throw Error(t("Invalid block · ") + s);
    const [, id, raw] = m;
    const old = nodes.get(id) ?? prior.get(id);
    const shape = [...canonicalImportOrder]
      .sort((a, b) => wrap[b][0].length - wrap[a][0].length)
      .find((k) => raw.startsWith(wrap[k][0]) && raw.endsWith(wrap[k][1]));
    if (raw && !shape) throw Error(t("Unsupported block syntax ·") + s);
    let label = shape
      ? un(
          raw
            .slice(wrap[shape][0].length, -wrap[shape][1].length)
            .replace(/^"|"$/g, ""),
        )
      : (old?.data.label ?? id);
    const n = old
      ? structuredClone(old)
      : node(shape ?? "process", label, 0, 0, id);
    if (!old) n.data.layer = layer!.id;
    if (shape) {
      // The generated code includes protocol and endpoint for readability.
      // Keep the structured fields separate when editing that code.
      if (
        old?.data.protocol &&
        label.startsWith("[" + old.data.protocol + "] ")
      )
        label = label.slice(old.data.protocol.length + 3);
      if (old?.data.endpoint && label.endsWith(" (" + old.data.endpoint + ")"))
        label = label.slice(0, -old.data.endpoint.length - 3);
      n.data.shape =
        old && wrap[old.data.shape][0] === wrap[shape][0]
          ? old.data.shape
          : shape;
      n.data.label = label;
      fitNodeSize(n);
    }
    nodes.set(id, n);
    return n.id;
  }

  for (const line of lines) {
    const m = line.match(
      /^(.+?)\s*(?:-->|-\.->|==>)\s*(?:\|([^|]*)\|\s*)?(.+)$/,
    );
    if (m) {
      const a = parse(m[1]),
        b = parse(m[3]);
      const old = p.edges.find(
        (e) =>
          e.source === a && e.target === b && !edges.some((x) => x.id === e.id),
      );
      const created = { ...(old ?? edge(a, b)), label: un(m[2] ?? "") };
      if (line.includes("-.->")) {
        created.style = { ...created.style, strokeDasharray: "5 4" };
      } else if (created.style?.strokeDasharray) {
        created.style = { ...created.style, strokeDasharray: undefined };
      }
      edges.push(created);
    } else parse(line);
  }
  const preservedGroups = p.nodes.filter((n) => n.data.shape === "group");
  const newNodes = [...nodes.values()];
  const changed = newNodes.some((n) => !p.nodes.some((old) => old.id === n.id));
  p.nodes = [...preservedGroups, ...newNodes];
  p.edges = edges;
  const direction = head[1].toUpperCase() === "LR" ? "LR" : "TB";
  if (changed || direction !== (p.direction ?? "TB")) layout(p, direction);
}
