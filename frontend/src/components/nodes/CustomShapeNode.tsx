import { memo, useState } from "react";
import { Handle, Position, NodeResizer, type NodeProps } from "@xyflow/react";
import {
  CircleDot,
  Square,
  GitBranch,
  ArrowRightLeft,
  Database,
  PanelsTopLeft,
  Group,
  Plus,
  ExternalLink,
} from "lucide-react";
import { node, edge, fitNodeSize, type FNode } from "../../model";
import { useFlowStore, current } from "../../store/useFlowStore";
import { ShapeSvg } from "./shapeSvgs";

export const glyphs = {
  terminal: CircleDot,
  process: Square,
  decision: GitBranch,
  io: ArrowRightLeft,
  module: PanelsTopLeft,
  database: Database,
  group: Group,
};

const opposite = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
} as const;

export default memo(function CustomShapeNode({
  data,
  id,
  selected,
}: NodeProps<FNode>) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const edit = useFlowStore((s) => s.pageEdit);
  const pages = useFlowStore((s) => s.doc.pages);
  const page = useFlowStore(
    (s) => s.doc.pages.find((p) => p.id === s.pageId) ?? s.doc.pages[0],
  );
  const Icon = glyphs[data.shape];
  const locked = page.layers.find((l) => l.id === data.layer)?.locked;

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

    const ow = origin.width ?? 172;
    const oh = origin.height ?? 54;
    const nw = 172;
    const nh = 54;
    const gapX = 76;
    const gapY = 68;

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

    const spawned = node("process", "New step", nx, ny);
    spawned.data.layer = origin.data.layer;

    let branchLabel = "";
    if (origin.data.shape === "decision") {
      const existing = new Set(
        pg.edges
          .filter((e) => e.source === id)
          .map((e) => String(e.label ?? "").trim().toLowerCase()),
      );
      if (dir === "left" && !existing.has("no")) branchLabel = "No";
      else if (!existing.has("yes")) branchLabel = "Yes";
      else if (!existing.has("no")) branchLabel = "No";
    }

    edit((p) => {
      p.nodes.push(spawned);
      p.edges.push(edge(id, spawned.id, dir, opposite[dir], branchLabel));
    });
    useFlowStore.getState().select([spawned.id]);
  }

  const minWidth =
    data.shape === "group" ? 140 : data.shape === "decision" ? 124 : 104;
  const minHeight =
    data.shape === "group" ? 80 : data.shape === "decision" ? 64 : 42;

  const statusMeta = data.metadata.find(
    (m) => m.key.trim().toLowerCase() === "status" && m.value.trim(),
  )?.value;
  const ownerMeta = data.metadata.find(
    (m) => m.key.trim().toLowerCase() === "owner" && m.value.trim(),
  )?.value;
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
        onResizeEnd={(_, r) =>
          edit((p) => {
            const target = p.nodes.find((n) => n.id === id);
            if (target) {
              Object.assign(target, {
                width: Math.round(r.width),
                height: Math.round(r.height),
                position: { x: Math.round(r.x), y: Math.round(r.y) },
              });
            }
          })
        }
      />

      <div className="node-label" style={{ fontSize: data.fontSize }}>
        <Icon size={15} strokeWidth={1.8} color={data.stroke} />
        {editing ? (
          <textarea
            autoFocus
            rows={Math.min(4, Math.max(1, draft.split("\n").length))}
            value={draft}
            aria-label="Shape label"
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

      {statusMeta && <small className="node-status">{statusMeta}</small>}
      {ownerMeta && data.shape !== "group" && (
        <small className="node-owner" title={"Owner: " + ownerMeta}>
          {ownerMeta}
        </small>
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
              title={"Quick-add connected step (" + dir + ")"}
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
          title={"Open linked page: " + linkedTarget.name}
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
