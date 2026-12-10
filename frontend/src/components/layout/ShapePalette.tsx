import { useState } from "react";
import { Layout, Button, Input, Tooltip } from "antd";
import {
  Shapes,
  Layers3,
  PanelLeftClose,
  LayoutTemplate,
  Search,
  GripVertical,
  MousePointer2,
  Plus,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  ChevronDown,
} from "lucide-react";
import {
  shapes,
  names,
  colors,
  shapeCategory,
  categoryLabels,
  shapeKeywords,
  uid,
  type Shape,
  type ShapeCategory,
  type Page,
} from "../../model";
import { useFlowStore } from "../../store/useFlowStore";
import { ShapeSvg } from "../nodes/shapeSvgs";

const shapeHints: Record<Shape, string> = {
  terminal: "Start trigger or completion point of a flow",
  process: "Internal processing step, worker task, or calculation",
  decision: "Conditional gateway / branch (Yes/No, 200/500, Pass/NG)",
  delay: "Timer, PLC dwell time, polling interval, or retry backoff",
  machine: "PLC controller, CNC machine, robot arm, vision camera, or station",
  io: "Hardware sensor read, register write, barcode scan, or HMI I/O",
  api: "HTTP REST / gRPC / SOAP API request & response endpoint",
  event: "Incoming Webhook, MQTT event, callback, or PLC fault interrupt",
  queue: "Message broker, Kafka/RabbitMQ/MQTT topic, or buffer queue",
  database: "SQL database, historian, Redis cache, or persistent storage",
  external: "3rd-party partner system, ERP (SAP), bank gateway, or vendor cloud",
  module: "Reusable sub-flow module (supports drill-down to another page)",
  group: "System zone, network boundary, or cross-team/machine swimlane",
};

const CATEGORIES: ("all" | ShapeCategory)[] = [
  "all",
  "machine",
  "api",
  "logic",
  "architecture",
];

const SHORT_CAT_LABELS: Record<"all" | ShapeCategory, string> = {
  all: "All",
  machine: "OT/PLC",
  api: "API/IT",
  logic: "Logic",
  architecture: "Zones",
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
  const [tab, setTab] = useState("Shapes");
  const [query, search] = useState("");
  const [cat, setCat] = useState<"all" | ShapeCategory>("all");
  const [collapsed, setCollapsed] = useState<Partial<Record<ShapeCategory, boolean>>>({});
  const s = useFlowStore();

  const toggleGroup = (grp: ShapeCategory) =>
    setCollapsed((prev) => ({ ...prev, [grp]: !prev[grp] }));

  const q = query.trim().toLowerCase();
  const matches = shapes.filter((k) => {
    if (cat !== "all" && shapeCategory[k] !== cat) return false;
    if (!q) return true;
    const hay = `${names[k]} ${shapeKeywords[k]} ${shapeHints[k]}`.toLowerCase();
    return q.split(/\s+/).every((w) => hay.includes(w));
  });

  const orderedGroups: ShapeCategory[] =
    cat === "all" ? ["logic", "machine", "api", "architecture"] : [cat];

  return (
    <Layout.Sider width={256} theme="light" className="palette">
      <div className="pane-heading">
        <span className="pane-title">Components</span>
        <div className="pane-heading-actions">
          <Tooltip title="Automation & API Templates">
            <button
              type="button"
              className="pane-pill-btn"
              aria-label="Templates"
              onClick={onTemplates}
            >
              <LayoutTemplate size={13} />
              <span>Templates</span>
            </button>
          </Tooltip>
          <Tooltip title="Collapse library">
            <button
              type="button"
              aria-label="Collapse library"
              onClick={onCollapse}
            >
              <PanelLeftClose size={16} />
            </button>
          </Tooltip>
        </div>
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
              <I size={14} />
              {name === "Shapes" ? "Blocks" : "Layers"}
              {name === "Layers" && (
                <span className="tab-count">{page.layers.length}</span>
              )}
            </button>
          );
        })}
      </div>
      {tab === "Shapes" ? (
        <>
          <div className="palette-controls">
            <Input
              prefix={<Search size={13} />}
              aria-label="Filter blocks"
              placeholder="Filter blocks, PLC, API…"
              value={query}
              onChange={(e) => search(e.target.value)}
              allowClear
            />
            <div className="cat-pills" role="tablist" aria-label="Block categories">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="tab"
                  aria-selected={cat === c}
                  className={cat === c ? "cat-pill active" : "cat-pill"}
                  onClick={() => setCat(c)}
                >
                  {SHORT_CAT_LABELS[c]}
                </button>
              ))}
            </div>
          </div>

          <div className="palette-content">
            {orderedGroups.map((grp) => {
              const groupShapes = matches.filter((k) => shapeCategory[k] === grp);
              if (!groupShapes.length) return null;
              const isOpen = q.length > 0 || !collapsed[grp];
              return (
                <div
                  key={grp}
                  className={`palette-group${isOpen ? "" : " is-collapsed"}`}
                >
                  <button
                    type="button"
                    className="palette-group-header"
                    aria-expanded={isOpen}
                    onClick={() => toggleGroup(grp)}
                  >
                    <ChevronDown size={12} className="group-chevron" />
                    <span className="group-title">{categoryLabels[grp]}</span>
                    <span className="group-count">{groupShapes.length}</span>
                  </button>
                  {isOpen && (
                    <div className="shape-grid">
                      {groupShapes.map((k) => (
                        <Tooltip
                          key={k}
                          title={shapeHints[k]}
                          placement="right"
                          mouseEnterDelay={0.45}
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
                            <span className="shape-card-label">{names[k]}</span>
                          </button>
                        </Tooltip>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {matches.length === 0 && (
              <div className="palette-empty" role="status">
                <p>No blocks match "{query.trim()}"</p>
                <button
                  type="button"
                  className="palette-reset-btn"
                  onClick={() => {
                    search("");
                    setCat("all");
                  }}
                >
                  Clear filter
                </button>
              </div>
            )}
          </div>

          <div className="palette-footer">
            <MousePointer2 size={12} />
            <span>
              Click, drag, or press <kbd>Tab</kbd>
            </span>
          </div>
        </>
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
    </Layout.Sider>
  );
}
