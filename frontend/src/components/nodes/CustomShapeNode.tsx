import { memo, useState } from "react";
import { Handle, Position, NodeResizer, type NodeProps } from "@xyflow/react";
import { Tooltip } from "antd";
import {
  CircleDot,
  Square,
  GitBranch,
  Timer,
  Cpu,
  ArrowRightLeft,
  Globe,
  Zap,
  Inbox,
  Database,
  Building2,
  PanelsTopLeft,
  Group,
  Plus,
  ExternalLink,
  Braces,
  Clock,
} from "lucide-react";
import {
  node,
  edge,
  fitNodeSize,
  protocolTone,
  type FNode,
  type Shape,
  type EdgeSemantic,
} from "../../model";
import { useFlowStore, current } from "../../store/useFlowStore";
import { ShapeSvg } from "./shapeSvgs";
import { useI18n } from "../../i18n";

export const glyphs: Record<Shape, typeof Square> = {
  terminal: CircleDot,
  process: Square,
  decision: GitBranch,
  delay: Timer,
  machine: Cpu,
  io: ArrowRightLeft,
  api: Globe,
  event: Zap,
  queue: Inbox,
  database: Database,
  external: Building2,
  module: PanelsTopLeft,
  group: Group,
};

const opposite = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
} as const;

function statusTone(val?: string): string {
  const s = (val ?? "").trim().toLowerCase();
  if (!s) return "";
  if (["live", "ready", "ok", "200", "active", "online", "done"].includes(s))
    return "tone-ok";
  if (
    ["fault", "error", "alarm", "down", "500", "failed", "offline"].includes(s)
  )
    return "tone-err";
  if (["draft", "wait", "retry", "pending", "testing", "warn"].includes(s))
    return "tone-warn";
  return "";
}

export default memo(function CustomShapeNode({
  data,
  id,
  selected,
  isConnectable,
}: NodeProps<FNode>) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const edit = useFlowStore((s) => s.pageEdit);
  const pages = useFlowStore((s) => s.doc.pages);
  const page = useFlowStore(
    (s) => s.doc.pages.find((p) => p.id === s.pageId) ?? s.doc.pages[0],
  );
  const Icon = glyphs[data.shape] ?? Square;
  const locked =
    !isConnectable || page.layers.find((l) => l.id === data.layer)?.locked;

  function beginEdit() {
    if (locked) return;
    setDraft(data.label);
    setEditing(true);
  }

  function commitEdit(saveValue: boolean) {
    if (saveValue) {
      const nextLabel = draft.trim();
      if (nextLabel && nextLabel !== data.label) {
        edit((p) => {
          const target = p.nodes.find((n) => n.id === id);
          if (target) {
            target.data.label = nextLabel;
            fitNodeSize(target);
          }
        });
      }
    }
    setEditing(false);
  }

  function quick(dir: Position) {
    const pg = current();
    const origin = pg.nodes.find((n) => n.id === id);
    if (!origin) return;

    const nextShape: Shape =
      origin.data.shape === "machine"
        ? "machine"
        : origin.data.shape === "api" || origin.data.shape === "external"
          ? "process"
          : "process";
    const spawned = node(
      nextShape,
      nextShape === "machine" ? t("Next machine step") : t("New step"),
      0,
      0,
    );
    const ow = origin.width ?? 176;
    const oh = origin.height ?? 56;
    const nw = spawned.width ?? 176;
    const nh = spawned.height ?? 56;
    const gapX = 80;
    const gapY = 72;

    let nx =
      dir === "left"
        ? origin.position.x - nw - gapX
        : dir === "right"
          ? origin.position.x + ow + gapX
          : origin.position.x + (ow - nw) / 2;
    let ny =
      dir === "top"
        ? origin.position.y - nh - gapY
        : dir === "bottom"
          ? origin.position.y + oh + gapY
          : origin.position.y + (oh - nh) / 2;

    nx = Math.round(nx / 16) * 16;
    ny = Math.round(ny / 16) * 16;

    while (
      pg.nodes.some(
        (other) =>
          other.data.shape !== "group" &&
          Math.abs(other.position.x - nx) < nw - 16 &&
          Math.abs(other.position.y - ny) < nh - 8,
      )
    ) {
      if (dir === "left" || dir === "right") ny += nh + 24;
      else nx += nw + 24;
    }

    spawned.position = { x: nx, y: ny };
    spawned.data.layer = origin.data.layer;

    let branchLabel = "";
    let semantic: EdgeSemantic = "default";
    if (origin.data.shape === "decision") {
      const existing = new Set(
        pg.edges
          .filter((e) => e.source === id)
          .map((e) =>
            String(e.label ?? "")
              .trim()
              .toLowerCase(),
          ),
      );
      if (dir === "left" && !existing.has("no") && !existing.has("không")) {
        branchLabel = t("No");
        semantic = "error";
      } else if (!existing.has("yes") && !existing.has("có")) {
        branchLabel = t("Yes");
        semantic = "success";
      } else if (!existing.has("no") && !existing.has("không")) {
        branchLabel = t("No");
        semantic = "error";
      }
    }

    edit((p) => {
      p.nodes.push(spawned);
      p.edges.push(
        edge(
          id,
          spawned.id,
          dir,
          opposite[dir],
          branchLabel,
          undefined,
          semantic,
        ),
      );
    });
    useFlowStore.getState().select([spawned.id]);
  }

  const minWidth =
    data.shape === "group" ? 180 : data.shape === "decision" ? 132 : 112;
  const minHeight =
    data.shape === "group" ? 100 : data.shape === "decision" ? 68 : 44;

  const statusMeta = data.metadata.find(
    (m) => m.key.trim().toLowerCase() === "status" && m.value.trim(),
  )?.value;
  const ownerMeta = data.metadata.find(
    (m) =>
      ["owner", "system", "actor"].includes(m.key.trim().toLowerCase()) &&
      m.value.trim(),
  )?.value;
  const proto = data.protocol?.trim();
  const endpoint = data.endpoint?.trim();
  const payload = data.payload?.trim();
  const sla = data.sla?.trim();

  const linkedTarget =
    data.shape === "module" && data.linkedPage
      ? pages.find((p) => p.id === data.linkedPage)
      : undefined;

  return (
    <div
      className={
        "shape-node " + (selected ? "chosen " : "") + "kind-" + data.shape
      }
      onDoubleClick={(e) => {
        e.stopPropagation();
        beginEdit();
      }}
    >
      <ShapeSvg {...data} />

      <NodeResizer
        isVisible={selected && !locked}
        minWidth={minWidth}
        minHeight={minHeight}
        lineClassName="node-resize-line"
        handleClassName="node-resize-handle"
      />

      {data.shape === "group" ? (
        <div
          className="zone-header"
          style={{
            borderColor: data.stroke + "44",
            // Opaque header: the SVG body is stretched over the whole zone and
            // its dashed border would otherwise cut through the title text.
            background: `linear-gradient(${data.stroke}14, ${data.stroke}14), ${data.fill}`,
          }}
        >
          <span className="zone-title-wrap" style={{ fontSize: data.fontSize }}>
            <Icon size={14} strokeWidth={2} color={data.stroke} />
            {editing ? (
              <input
                autoFocus
                value={draft}
                aria-label={t("Zone name")}
                onChange={(e) => setDraft(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                onBlur={() => commitEdit(true)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitEdit(true);
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    commitEdit(false);
                  }
                }}
              />
            ) : (
              <strong title={data.label}>{data.label}</strong>
            )}
          </span>
          {(proto || endpoint || ownerMeta) && (
            <span
              className="zone-meta"
              title={[proto, endpoint, ownerMeta].filter(Boolean).join(" · ")}
            >
              {[proto, endpoint, ownerMeta].filter(Boolean).join(" · ")}
            </span>
          )}
        </div>
      ) : (
        <div className="node-label" style={{ fontSize: data.fontSize }}>
          <div className="node-label-main">
            <Icon size={15} strokeWidth={1.9} color={data.stroke} />
            {editing ? (
              <textarea
                autoFocus
                rows={Math.min(4, Math.max(1, draft.split("\n").length))}
                value={draft}
                aria-label={t("Block label")}
                onChange={(e) => setDraft(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                onBlur={() => commitEdit(true)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    commitEdit(true);
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    commitEdit(false);
                  }
                }}
              />
            ) : (
              <span title={data.label}>{data.label}</span>
            )}
          </div>
          {!editing && endpoint && (
            <code className="node-endpoint" title={endpoint}>
              {endpoint}
            </code>
          )}
        </div>
      )}

      {proto && data.shape !== "group" && (
        <small
          className={"node-proto proto-" + protocolTone(proto)}
          title={proto}
        >
          {proto}
        </small>
      )}

      {statusMeta && (
        <small
          className={"node-status " + statusTone(statusMeta)}
          title={statusMeta}
        >
          {statusMeta}
        </small>
      )}

      {(ownerMeta || sla) && data.shape !== "group" && (
        <small
          className="node-owner"
          title={[
            ownerMeta && t("Owner · {owner}", { owner: ownerMeta }),
            sla && t("SLA / Cycle · {sla}", { sla }),
          ]
            .filter(Boolean)
            .join(" · ")}
        >
          {ownerMeta}
          {ownerMeta && sla ? " · " : ""}
          {sla && (
            <span className="node-sla-inline">
              {!ownerMeta && <Clock size={9} />} {sla}
            </span>
          )}
        </small>
      )}

      {payload && !linkedTarget && data.shape !== "group" && (
        <Tooltip
          placement="bottom"
          title={
            <pre className="payload-tooltip-pre">
              {payload.slice(0, 500)}
              {payload.length > 500 ? "\n…" : ""}
            </pre>
          }
        >
          <small
            className="node-payload-chip"
            onClick={(e) => e.stopPropagation()}
          >
            <Braces size={10} />
            <span>{t("Data")}</span>
          </small>
        </Tooltip>
      )}

      {Object.values(Position).map((dir) => (
        <span key={dir}>
          <Handle
            type="source"
            position={dir}
            id={dir}
            isConnectable={!locked}
          />
          {selected && !locked && data.shape !== "group" && (
            <button
              type="button"
              className={"quick q-" + dir}
              aria-label={t("Add next step ({direction})", {
                direction: t(dir),
              })}
              title={t("Add next step ({direction})", { direction: dir })}
              onClick={(e) => {
                e.stopPropagation();
                quick(dir);
              }}
            >
              <Plus size={12} />
            </button>
          )}
        </span>
      ))}

      {linkedTarget && (
        <button
          type="button"
          className="drill"
          title={t("Open linked page · {page}", { page: linkedTarget.name })}
          aria-label={t("Open page {page}", { page: linkedTarget.name })}
          onClick={(e) => {
            e.stopPropagation();
            useFlowStore.getState().switchPage(linkedTarget.id);
          }}
        >
          <ExternalLink size={10} />
          <span>{linkedTarget.name}</span>
        </button>
      )}
    </div>
  );
});
