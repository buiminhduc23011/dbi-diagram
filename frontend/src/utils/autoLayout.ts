import dagre from "@dagrejs/dagre";
import type { Page } from "../model";

export function layout(p: Page, direction: "TB" | "LR") {
  p.direction = direction;
  const flowNodes = p.nodes.filter((n) => n.data.shape !== "group");
  if (!flowNodes.length) return;

  const flowIds = new Set(flowNodes.map((n) => n.id));
  const g = new dagre.graphlib.Graph()
    .setGraph({ rankdir: direction, nodesep: 72, ranksep: 78 })
    .setDefaultEdgeLabel(() => ({}));

  for (const n of [...flowNodes].sort((a, b) => a.id.localeCompare(b.id)))
    g.setNode(n.id, { width: n.width ?? 176, height: n.height ?? 56 });
  for (const e of [...p.edges]
    .filter((e) => flowIds.has(e.source) && flowIds.has(e.target))
    .sort((a, b) => a.id.localeCompare(b.id)))
    g.setEdge(e.source, e.target);

  dagre.layout(g);

  // Track previous group memberships before moving flow nodes
  const groups = p.nodes.filter((n) => n.data.shape === "group");
  const groupMembers = new Map<string, string[]>();
  for (const grp of groups) {
    const gx = grp.position.x,
      gy = grp.position.y,
      gw = grp.width ?? 340,
      gh = grp.height ?? 200;
    const members = flowNodes
      .filter(
        (n) =>
          n.position.x >= gx &&
          n.position.y >= gy &&
          n.position.x + (n.width ?? 176) <= gx + gw &&
          n.position.y + (n.height ?? 56) <= gy + gh,
      )
      .map((n) => n.id);
    if (members.length) groupMembers.set(grp.id, members);
  }

  for (const n of flowNodes) {
    const { x, y, width, height } = g.node(n.id);
    n.position = {
      x: Math.round((x - width / 2) / 16) * 16,
      y: Math.round((y - height / 2) / 16) * 16,
    };
  }

  // Refit any group that contained members around their new layout positions
  for (const grp of groups) {
    const memberIds = groupMembers.get(grp.id);
    if (!memberIds?.length) continue;
    const members = flowNodes.filter((n) => memberIds.includes(n.id));
    const minX = Math.min(...members.map((m) => m.position.x));
    const minY = Math.min(...members.map((m) => m.position.y));
    const maxX = Math.max(
      ...members.map((m) => m.position.x + (m.width ?? 176)),
    );
    const maxY = Math.max(
      ...members.map((m) => m.position.y + (m.height ?? 56)),
    );
    // A narrow zone can wrap its endpoint below the title.
    grp.position = { x: minX - 28, y: minY - 72 };
    grp.width = Math.max(240, maxX - minX + 56);
    grp.height = Math.max(140, maxY - minY + 100);
  }

  for (const e of p.edges) {
    if (!flowIds.has(e.source) || !flowIds.has(e.target)) continue;
    e.sourceHandle = direction === "TB" ? "bottom" : "right";
    e.targetHandle = direction === "TB" ? "top" : "left";
  }
}
