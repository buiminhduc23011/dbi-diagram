import type { Page } from "../model";
export function issues(p: Page) {
  const out: { id?: string; text: string }[] = [];
  const terminals = p.nodes.filter((n) => n.data.shape === "terminal");
  if (!terminals.some((n) => !p.edges.some((e) => e.target === n.id)))
    out.push({ text: "Add a start terminal without incoming connections." });
  if (!terminals.some((n) => !p.edges.some((e) => e.source === n.id)))
    out.push({ text: "Add an end terminal without outgoing connections." });
  for (const n of p.nodes.filter((n) => n.data.shape !== "group")) {
    const links = p.edges.filter((e) => e.source === n.id);
    if (!links.length && !p.edges.some((e) => e.target === n.id))
      out.push({ id: n.id, text: n.data.label + " is disconnected." });
    if (n.data.shape === "decision") {
      if (links.length < 2)
        out.push({
          id: n.id,
          text: n.data.label + " needs two outgoing branches.",
        });
      if (links.some((e) => !String(e.label ?? "").trim()))
        out.push({
          id: n.id,
          text: n.data.label + " has an unlabeled branch.",
        });
    }
  }
  return out;
}
