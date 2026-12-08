import { node, edge, type Page, type Shape } from "../model";
import { layout } from "./autoLayout";
const wrap: Record<Shape, [string, string]> = {
  terminal: ["([", "])"],
  process: ["[", "]"],
  decision: ["{", "}"],
  io: ["[/", "/]"],
  module: ["[[", "]]"],
  database: ["[(", ")]"],
  group: ["[", "]"],
};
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
    ...p.nodes.map((n) => {
      const [a, b] = wrap[n.data.shape];
      return "  " + ident(n.id) + a + '"' + esc(n.data.label) + '"' + b;
    }),
    ...p.edges.map(
      (e) =>
        "  " +
        ident(e.source) +
        " -->" +
        (e.label ? "|" + esc(String(e.label)) + "|" : "") +
        " " +
        ident(e.target),
    ),
  ].join("\n");
}
export function fromMermaid(code: string, p: Page) {
  const lines = code
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/;$/, ""))
    .filter((l) => l && !l.startsWith("%%"));
  const head = lines.shift()?.match(/^(?:flowchart|graph)\s+(TB|TD|LR)$/i);
  if (!head) throw Error("Start with flowchart TB or flowchart LR.");
  const prior = new Map(p.nodes.map((n) => [ident(n.id), n]));
  const nodes = new Map<string, Page["nodes"][number]>();
  const edges: Page["edges"] = [];
  function parse(s: string) {
    const m = s.trim().match(/^([\w-]+)(.*)$/);
    if (!m) throw Error("Invalid node: " + s);
    const [, id, raw] = m;
    const old = nodes.get(id) ?? prior.get(id);
    const shape = (Object.keys(wrap) as Shape[])
      .filter((k) => k !== "group")
      .sort((a, b) => wrap[b][0].length - wrap[a][0].length)
      .find((k) => raw.startsWith(wrap[k][0]) && raw.endsWith(wrap[k][1]));
    if (raw && !shape) throw Error("Unsupported node syntax: " + s);
    const label = shape
      ? un(
          raw
            .slice(wrap[shape][0].length, -wrap[shape][1].length)
            .replace(/^"|"$/g, ""),
        )
      : (old?.data.label ?? id);
    const n = old
      ? structuredClone(old)
      : node(shape ?? "process", label, 0, 0, id);
    if (shape) {
      n.data.shape =
        old?.data.shape === "group" && shape === "process" ? "group" : shape;
      n.data.label = label;
    }
    nodes.set(id, n);
    return n.id;
  }
  for (const line of lines) {
    const m = line.match(/^(.+?)\s*-->\s*(?:\|([^|]*)\|\s*)?(.+)$/);
    if (m) {
      const a = parse(m[1]),
        b = parse(m[3]);
      const old = p.edges.find(
        (e) =>
          e.source === a && e.target === b && !edges.some((x) => x.id === e.id),
      );
      edges.push({ ...(old ?? edge(a, b)), label: un(m[2] ?? "") });
    } else parse(line);
  }
  const newNodes = [...nodes.values()];
  const changed = newNodes.some((n) => !p.nodes.some((old) => old.id === n.id));
  p.nodes = newNodes;
  p.edges = edges;
  const direction = head[1].toUpperCase() === "LR" ? "LR" : "TB";
  if (changed || direction !== (p.direction ?? "TB")) layout(p, direction);
}
