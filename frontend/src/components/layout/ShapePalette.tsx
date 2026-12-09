import { useState } from "react";
import { Layout, Button, Input, Tooltip } from "antd";
import {
  Shapes,
  Layers3,
  PanelLeftClose,
  Search,
  GripVertical,
  MousePointer2,
  Plus,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
} from "lucide-react";
import { shapes, names, colors, uid, type Shape, type Page } from "../../model";
import { useFlowStore } from "../../store/useFlowStore";
import { ShapeSvg } from "../nodes/shapeSvgs";

const shapeHints: Record<Shape, string> = {
  terminal: "Start or end point of a process",
  process: "Action, operation, or processing step",
  decision: "Conditional branch (e.g. Yes / No)",
  io: "External data input, output, or notification",
  module: "Reusable subroutine (can link to another page)",
  database: "Persistent storage or database operation",
  group: "Resizable container or swimlane region",
};

export default function ShapePalette({
  page,
  onAdd,
  onTemplates,
  onCollapse,
}: {
  page: Page;
  onAdd: (s: Shape) => void;
  onTemplates: () => void;
  onCollapse: () => void;
}) {
  const [tab, setTab] = useState("Shapes"),
    [query, search] = useState("");
  const s = useFlowStore();
  const matches = shapes.filter((k) =>
    names[k].toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <Layout.Sider width={232} theme="light" className="palette">
      <div className="pane-heading">
        <span>Library</span>
        <Button size="small" onClick={onTemplates}>
          Templates
        </Button>
        <button
          type="button"
          title="Collapse library"
          aria-label="Collapse library"
          onClick={onCollapse}
        >
          <PanelLeftClose size={16} />
        </button>
      </div>
      <div className="palette-tabs">
        {[Shapes, Layers3].map((I, i) => {
          const name = i ? "Layers" : "Shapes";
          return (
            <button
              type="button"
              key={name}
              className={tab === name ? "active" : ""}
              aria-pressed={tab === name}
              onClick={() => setTab(name)}
            >
              <I size={15} />
              {name}
              {name === "Layers" && (
                <span className="tab-count">{page.layers.length}</span>
              )}
            </button>
          );
        })}
      </div>
      {tab === "Shapes" ? (
        <div className="palette-content">
          <Input
            prefix={<Search size={14} />}
            aria-label="Filter shape types"
            placeholder="Filter shape types…"
            value={query}
            onChange={(e) => search(e.target.value)}
            allowClear
          />
          <h4 className="section-kicker">
            Flowchart shapes <span>{matches.length}</span>
          </h4>
          <div className="shape-grid">
            {matches.map((k) => (
              <Tooltip
                key={k}
                title={shapeHints[k]}
                placement="right"
                mouseEnterDelay={0.6}
              >
                <button
                  type="button"
                  className="shape-card"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("shape", k);
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => onAdd(k)}
                >
                  <GripVertical className="card-grip" size={11} />
                  <div className={"sample sample-" + k}>
                    <ShapeSvg
                      shape={k}
                      fill={colors[k][0]}
                      stroke={colors[k][1]}
                      mini
                    />
                  </div>
                  <span>{names[k]}</span>
                </button>
              </Tooltip>
            ))}
          </div>
          {matches.length === 0 ? (
            <p className="palette-hint" role="status">
              No matching shape types.
            </p>
          ) : (
            <p className="palette-hint">
              <MousePointer2 size={13} />
              Click to place or drag onto canvas
            </p>
          )}
        </div>
      ) : (
        <div className="palette-content">
          <h4 className="section-kicker">
            <span>Page layers</span>
            <button
              type="button"
              className="add-layer-btn"
              title="Add layer"
              onClick={() =>
                s.pageEdit((p) =>
                  p.layers.push({
                    id: uid(),
                    name: "Layer " + (p.layers.length + 1),
                    visible: true,
                    locked: false,
                  }),
                )
              }
            >
              <Plus size={14} /> Add
            </button>
          </h4>
          {page.layers.map((l) => {
            const count = page.nodes.filter(
              (n) => n.data.layer === l.id,
            ).length;
            return (
              <div
                className={
                  "layer-card" +
                  (!l.visible ? " is-hidden" : "") +
                  (l.locked ? " is-locked" : "")
                }
                key={l.id}
              >
                <div className="layer-row">
                  <Input
                    size="small"
                    value={l.name}
                    aria-label="Layer name"
                    onChange={(e) =>
                      s.pageEdit((p) => {
                        p.layers.find((x) => x.id === l.id)!.name =
                          e.target.value;
                      })
                    }
                  />
                  <span className="layer-count" title={`${count} shapes`}>
                    {count}
                  </span>
                  {(["visible", "locked"] as const).map((k) => (
                    <button
                      type="button"
                      key={k}
                      className={
                        k === "locked" && l.locked
                          ? "layer-icon warn"
                          : "layer-icon"
                      }
                      title={
                        k === "visible"
                          ? l.visible
                            ? "Hide layer"
                            : "Show layer"
                          : l.locked
                            ? "Unlock layer"
                            : "Lock layer"
                      }
                      onClick={() =>
                        s.pageEdit((p) => {
                          p.layers.find((x) => x.id === l.id)![k] = !l[k];
                        })
                      }
                    >
                      {k === "visible" ? (
                        l.visible ? (
                          <Eye size={14} />
                        ) : (
                          <EyeOff size={14} />
                        )
                      ) : l.locked ? (
                        <Lock size={14} />
                      ) : (
                        <Unlock size={14} />
                      )}
                    </button>
                  ))}
                  {page.layers.length > 1 && (
                    <button
                      type="button"
                      className="layer-icon danger"
                      title="Delete layer (moves shapes to default layer)"
                      onClick={() =>
                        s.pageEdit((p) => {
                          const remaining = p.layers.filter(
                            (x) => x.id !== l.id,
                          );
                          if (!remaining.length) return;
                          const fallback = remaining[0].id;
                          for (const n of p.nodes) {
                            if (n.data.layer === l.id) n.data.layer = fallback;
                          }
                          p.layers = remaining;
                        })
                      }
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
                {s.selected.length > 0 && (
                  <Button
                    size="small"
                    block
                    className="layer-assign-btn"
                    onClick={() =>
                      s.pageEdit((p) =>
                        p.nodes
                          .filter((n) => s.selected.includes(n.id))
                          .forEach((n) => (n.data.layer = l.id)),
                      )
                    }
                  >
                    Move {s.selected.length} selected here
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
      <div className="library-foot">
        <div className="key-icon">⌘</div>
        <span>Keyboard shortcuts</span>
        <button
          type="button"
          title="Show keyboard shortcuts"
          onClick={() => window.dispatchEvent(new Event("shortcuts"))}
        >
          ?
        </button>
      </div>
    </Layout.Sider>
  );
}
