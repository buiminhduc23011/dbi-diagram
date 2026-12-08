import { useState } from "react";
import { Layout, Button, Input } from "antd";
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
} from "lucide-react";
import { shapes, names, colors, uid, type Shape, type Page } from "../../model";
import { useFlowStore } from "../../store/useFlowStore";
import { ShapeSvg } from "../nodes/shapeSvgs";
export default function ShapePalette({
  page,
  onAdd,
  onCollapse,
}: {
  page: Page;
  onAdd: (s: Shape) => void;
  onCollapse: () => void;
}) {
  const [tab, setTab] = useState("Shapes"),
    [query, search] = useState("");
  const s = useFlowStore();
  const matches = shapes.filter((k) =>
    names[k].toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <Layout.Sider width={230} theme="light" className="palette">
      <div className="pane-heading">
        <span>Library</span>
        <button title="Collapse library" onClick={onCollapse}>
          <PanelLeftClose size={16} />
        </button>
      </div>
      <div className="palette-tabs">
        {[Shapes, Layers3].map((I, i) => {
          const name = i ? "Layers" : "Shapes";
          return (
            <button
              key={name}
              className={tab === name ? "active" : ""}
              aria-pressed={tab === name}
              onClick={() => setTab(name)}
            >
              <I size={15} />
              {name}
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
              <button
                className="shape-card"
                key={k}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("shape", k);
                  e.dataTransfer.effectAllowed = "copy";
                }}
                onClick={() => onAdd(k)}
              >
                <GripVertical className="card-grip" size={10} />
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
            ))}
          </div>
          {matches.length === 0 ? (
            <p className="palette-hint" role="status">
              No matching shape types.
            </p>
          ) : (
            <p className="palette-hint">
              <MousePointer2 size={14} />
              Click to add or drag onto the canvas
            </p>
          )}
        </div>
      ) : (
        <div className="palette-content">
          <h4 className="section-kicker">
            Page layers{" "}
            <button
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
              <Plus size={15} />
            </button>
          </h4>
          {page.layers.map((l) => (
            <div className="layer-row" key={l.id}>
              <Input
                size="small"
                value={l.name}
                aria-label="Layer name"
                onChange={(e) =>
                  s.pageEdit((p) => {
                    p.layers.find((x) => x.id === l.id)!.name = e.target.value;
                  })
                }
              />
              {(["visible", "locked"] as const).map((k) => (
                <button
                  key={k}
                  title={k === "visible" ? "Toggle visibility" : "Toggle lock"}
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
              {s.selected.length > 0 && (
                <Button
                  size="small"
                  title="Assign selected shapes"
                  onClick={() =>
                    s.pageEdit((p) =>
                      p.nodes
                        .filter((n) => s.selected.includes(n.id))
                        .forEach((n) => (n.data.layer = l.id)),
                    )
                  }
                >
                  Assign
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="library-foot">
        <div className="key-icon">⌘</div>
        <span>Keyboard shortcuts</span>
        <button
          title="Show keyboard shortcuts"
          onClick={() => window.dispatchEvent(new Event("shortcuts"))}
        >
          ?
        </button>
      </div>
    </Layout.Sider>
  );
}
