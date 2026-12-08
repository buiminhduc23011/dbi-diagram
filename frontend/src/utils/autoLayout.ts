import dagre from "@dagrejs/dagre";
import type { Page } from "../model";
export function layout(p: Page, direction: "TB" | "LR") {
  p.direction = direction;
  const g = new dagre.graphlib.Graph()
    .setGraph({ rankdir: direction, nodesep: 64, ranksep: 68 })
    .setDefaultEdgeLabel(() => ({}));
  for (const n of [...p.nodes].sort((a, b) => a.id.localeCompare(b.id)))
    g.setNode(n.id, { width: n.width ?? 172, height: n.height ?? 54 });
  for (const e of [...p.edges].sort((a, b) => a.id.localeCompare(b.id)))
    g.setEdge(e.source, e.target);
  dagre.layout(g);
  for (const n of p.nodes) {
    const { x, y, width, height } = g.node(n.id);
    n.position = { x: x - width / 2, y: y - height / 2 };
  }
  for (const e of p.edges) {
    e.sourceHandle = direction === "TB" ? "bottom" : "right";
    e.targetHandle = direction === "TB" ? "top" : "left";
  }
}
