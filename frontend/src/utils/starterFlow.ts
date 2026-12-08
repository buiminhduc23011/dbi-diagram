import { edge, node, type Page } from "../model";

export function addStarter(
  page: Page,
  kind: "linear" | "decision",
  layer: string,
) {
  if (page.nodes.length || page.edges.length) return;
  const start = node("terminal", "Start", 0, 0);
  if (kind === "linear") {
    const step = node("process", "Process", 0, 110);
    const end = node("terminal", "End", 0, 220);
    page.nodes.push(start, step, end);
    page.edges.push(edge(start.id, step.id), edge(step.id, end.id));
  } else {
    const decision = node("decision", "Approved?", -7, 110);
    const no = node("terminal", "Declined", -150, 270);
    const yes = node("terminal", "Approved", 150, 270);
    page.nodes.push(start, decision, no, yes);
    page.edges.push(
      edge(start.id, decision.id),
      edge(decision.id, no.id, "left", "top", "No"),
      edge(decision.id, yes.id, "right", "top", "Yes"),
    );
  }
  for (const n of page.nodes) n.data.layer = layer;
}
