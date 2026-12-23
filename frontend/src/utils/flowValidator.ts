import type { Page } from "../model";
import { t } from "../i18n";

export type ValidationIssue = {
  id?: string;
  edgeId?: string;
  severity: "error" | "warning";
  title: string;
  text: string;
};

export function issues(p: Page): ValidationIssue[] {
  const flowNodes = p.nodes.filter((n) => n.data.shape !== "group");
  if (!flowNodes.length) return [];

  const out: ValidationIssue[] = [];
  const targets = new Set<string>();
  const outgoingByNode = new Map<string, Page["edges"]>();
  const nodes = new Map(p.nodes.map((n) => [n.id, n]));
  for (const edge of p.edges) {
    targets.add(edge.target);
    const outgoing = outgoingByNode.get(edge.source) ?? [];
    outgoing.push(edge);
    outgoingByNode.set(edge.source, outgoing);
  }
  const entryCandidates = flowNodes.filter((n) =>
    ["terminal", "event", "machine", "api"].includes(n.data.shape),
  );
  const exitCandidates = flowNodes.filter((n) =>
    ["terminal", "database", "queue", "external", "api"].includes(n.data.shape),
  );

  if (!entryCandidates.some((n) => !targets.has(n.id))) {
    out.push({
      severity: "error",
      title: t("Missing start point"),
      text: t(
        "Add a start, event, PLC or API block that has no incoming connection.",
      ),
    });
  }
  if (!exitCandidates.some((n) => !outgoingByNode.has(n.id))) {
    out.push({
      severity: "warning",
      title: t("Missing end point"),
      text: t(
        "Finish with an end, database, queue, API or partner system block.",
      ),
    });
  }

  for (const n of flowNodes) {
    const outgoing = outgoingByNode.get(n.id) ?? [];
    const incoming = targets.has(n.id);
    const label = n.data.label.trim() || t("Unnamed block");

    if (!outgoing.length && !incoming) {
      out.push({
        id: n.id,
        severity: "warning",
        title: label,
        text: t("This block has no incoming or outgoing connection."),
      });
      continue;
    }

    const rawPayload = n.data.payload?.trim();
    if (
      rawPayload &&
      (rawPayload.startsWith("{") || rawPayload.startsWith("["))
    ) {
      try {
        JSON.parse(rawPayload);
      } catch {
        out.push({
          id: n.id,
          severity: "warning",
          title: label,
          text: t(
            "Invalid JSON. Check brackets, commas and quotes in the properties panel.",
          ),
        });
      }
    }

    if (n.data.shape === "decision") {
      if (outgoing.length < 2) {
        out.push({
          id: n.id,
          severity: "error",
          title: label,
          text: t(
            "A condition needs at least two outgoing branches, for example Pass and Fail.",
          ),
        });
      }
      for (const e of outgoing) {
        if (!String(e.label ?? "").trim()) {
          const target = nodes.get(e.target);
          const targetName =
            target?.data.label.trim() || t("the next step");
          out.push({
            id: n.id,
            edgeId: e.id,
            severity: "warning",
            title: label,
            text: t(
              "The branch to “{target}” has no condition label yet.",
              { target: targetName },
            ),
          });
        }
      }
    } else if (
      !["terminal", "database", "queue", "external", "api"].includes(
        n.data.shape,
      ) &&
      incoming &&
      outgoing.length === 0
    ) {
      out.push({
        id: n.id,
        severity: "warning",
        title: label,
        text: t("This step is not connected to an end point yet."),
      });
    }
  }
  return out;
}
