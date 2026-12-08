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
} from "lucide-react";
import { node, edge, type FNode } from "../../model";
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
const opposite = { top: "bottom", bottom: "top", left: "right", right: "left" };
export default memo(function CustomShapeNode({
  data,
  id,
  selected,
}: NodeProps<FNode>) {
  const [editing, setEditing] = useState(false);
  const edit = useFlowStore((s) => s.pageEdit),
    Icon = glyphs[data.shape];
  const locked = current().layers.find((l) => l.id === data.layer)?.locked;
  function quick(dir: Position) {
    const origin = current().nodes.find((n) => n.id === id)!;
    const n = node(
      "process",
      "New process",
      origin.position.x + (dir === "left" ? -238 : dir === "right" ? 238 : 0),
      origin.position.y + (dir === "top" ? -122 : dir === "bottom" ? 122 : 0),
    );
    edit((p) => {
      p.nodes.push(n);
      p.edges.push(edge(id, n.id, dir, opposite[dir]));
    });
    useFlowStore.getState().select([n.id]);
  }
  return (
    <div
      className={
        "shape-node " + (selected ? "chosen " : "") + "kind-" + data.shape
      }
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (!locked) setEditing(true);
      }}
    >
      <ShapeSvg {...data} />
      {selected && (
        <span className="selection-box">
          <i />
          <i />
          <i />
          <i />
        </span>
      )}
      <div className="node-label" style={{ fontSize: data.fontSize }}>
        <Icon size={15} strokeWidth={1.8} color={data.stroke} />
        {editing ? (
          <input
            autoFocus
            defaultValue={data.label}
            onBlur={(e) => {
              const label = e.target.value.trim();
              if (label)
                edit((p) => {
                  p.nodes.find((n) => n.id === id)!.data.label = label;
                });
              setEditing(false);
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />
        ) : (
          <span>{data.label}</span>
        )}
      </div>
      {data.metadata.find((m) => m.key === "status")?.value && (
        <small className="node-status">
          {data.metadata.find((m) => m.key === "status")?.value}
        </small>
      )}
      {data.shape === "decision" && (
        <>
          <b className="branch-hint left">F</b>
          <b className="branch-hint right">T</b>
        </>
      )}
      {Object.values(Position).map((dir) => (
        <span key={dir}>
          <Handle
            type="source"
            position={dir}
            id={dir}
            isConnectable={!locked}
          />
          {selected && !locked && (
            <button
              className={"quick q-" + dir}
              title={"Add process " + dir}
              onClick={() => quick(dir)}
            >
              <Plus size={11} />
            </button>
          )}
        </span>
      ))}
      {data.shape === "group" && (
        <NodeResizer
          isVisible={selected && !locked}
          minWidth={100}
          minHeight={55}
          onResizeEnd={(_, r) =>
            edit((p) => {
              const n = p.nodes.find((n) => n.id === id)!;
              Object.assign(n, {
                width: r.width,
                height: r.height,
                position: { x: r.x, y: r.y },
              });
            })
          }
        />
      )}
      {data.shape === "module" &&
        data.linkedPage &&
        useFlowStore
          .getState()
          .doc.pages.some((p) => p.id === data.linkedPage) && (
          <button
            className="drill"
            title="Open linked page"
            onClick={() => useFlowStore.getState().switchPage(data.linkedPage!)}
          >
            ↗
          </button>
        )}
    </div>
  );
});
