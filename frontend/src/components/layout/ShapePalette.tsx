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
import { matchWords } from "../../utils/text";
import { useI18n } from "../../i18n";

const shapeHints: Record<Shape, string> = {
  terminal: "Start or end point of the flow",
  process: "Processing step, action or calculation",
  decision: "Branch by condition, result or response code",
  delay: "Timer, PLC wait interval or retry delay",
  machine: "PLC, CNC machine, robot arm or camera",
  io: "Read a sensor, write a register, scan a code or HMI signal",
  api: "Send a request or receive HTTP, REST, gRPC, SOAP response",
  event: "Webhook, MQTT event, callback or PLC alarm",
  queue: "Queue, Kafka, RabbitMQ or MQTT topic",
  database: "SQL database, Redis cache or data store",
  external: "ERP system, payment gateway or partner service",
  module: "Reusable subflow that can link to another page",
  group: "Group blocks by system, network or department",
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
  machine: "PLC",
  api: "API",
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
  const { t } = useI18n();
  const [tab, setTab] = useState("Shapes");
  const [query, search] = useState("");
  const [cat, setCat] = useState<"all" | ShapeCategory>("all");
  const [collapsed, setCollapsed] = useState<
    Partial<Record<ShapeCategory, boolean>>
  >({});
  const s = useFlowStore();

  const toggleGroup = (grp: ShapeCategory) =>
    setCollapsed((prev) => ({ ...prev, [grp]: !prev[grp] }));

  const match = matchWords(query);
  const matches = shapes.filter((k) => {
    if (cat !== "all" && shapeCategory[k] !== cat) return false;
    return match(
      `${names[k]} ${t(names[k])} ${shapeKeywords[k]} ${t(shapeHints[k])}`,
    );
  });

  const orderedGroups: ShapeCategory[] =
    cat === "all" ? ["logic", "machine", "api", "architecture"] : [cat];

  return (
    <Layout.Sider
      width={256}
      theme="light"
      className="palette"
      aria-label={t("Block library")}
    >
      <div className="pane-heading">
        <span role="heading" aria-level={2} className="pane-title">
          {t("Library")}
        </span>
        <div className="pane-heading-actions">
          <Tooltip title={t("Automation and API templates")}>
            <button
              type="button"
              className="pane-pill-btn"
              aria-label={t("Templates")}
              onClick={onTemplates}
            >
              <LayoutTemplate size={13} />
              <span>{t("Templates")}</span>
            </button>
          </Tooltip>
          <Tooltip title={t("Collapse library")}>
            <button
              type="button"
              aria-label={t("Collapse library")}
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
              {name === "Shapes" ? t("Blocks") : t("Layers")}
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
              aria-label={t("Filter blocks")}
              placeholder={t("Search blocks, PLC, API…")}
              value={query}
              onChange={(e) => search(e.target.value)}
              allowClear
            />
            <div className="cat-pills" role="tablist" aria-label={t("Block groups")}>
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="tab"
                  aria-selected={cat === c}
                  className={cat === c ? "cat-pill active" : "cat-pill"}
                  onClick={() => setCat(c)}
                >
                  {t(SHORT_CAT_LABELS[c])}
                </button>
              ))}
            </div>
          </div>

          <div className="palette-content">
            {orderedGroups.map((grp) => {
              const groupShapes = matches.filter(
                (k) => shapeCategory[k] === grp,
              );
              if (!groupShapes.length) return null;
              const isOpen = query.trim().length > 0 || !collapsed[grp];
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
                    <span className="group-title">{t(categoryLabels[grp])}</span>
                    <span className="group-count">{groupShapes.length}</span>
                  </button>
                  {isOpen && (
                    <div className="shape-grid">
                      {groupShapes.map((k) => (
                        <Tooltip
                          key={k}
                          title={t(shapeHints[k])}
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
                            <span className="shape-card-label">{t(names[k])}</span>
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
                <p>{t('No blocks match "{query}"', { query: query.trim() })}</p>
                <button
                  type="button"
                  className="palette-reset-btn"
                  onClick={() => {
                    search("");
                    setCat("all");
                  }}
                >
                  {t("Clear filter")}
                </button>
              </div>
            )}
          </div>

          <div className="palette-footer">
            <MousePointer2 size={12} />
            <span>
              {t("Click, drag and drop, or press")} <kbd>/</kbd>
            </span>
          </div>
        </>
      ) : (
        <div className="palette-content">
          <h3 className="section-kicker">
            <span>{t("Layers on this page")}</span>
            <button
              type="button"
              className="add-layer-btn"
              title={t("Add layer")}
              onClick={() =>
                s.pageEdit((p) =>
                  p.layers.push({
                    id: uid(),
                    name: t("Layer {count}", { count: p.layers.length + 1 }),
                    visible: true,
                    locked: false,
                  }),
                )
              }
            >
              <Plus size={14} /> {t("Add")}
            </button>
          </h3>
          {page.layers.map((l) => {
            const count = page.nodes.filter(
              (n) => n.data.layer === l.id,
            ).length;
            const fallback = page.layers.find(
              (x) => x.id !== l.id && x.visible && !x.locked,
            );
            const needsLayer = count > 0 && !fallback;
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
                    aria-label={t("Layer name")}
                    onChange={(e) =>
                      s.pageEdit((p) => {
                        p.layers.find((x) => x.id === l.id)!.name =
                          e.target.value;
                      })
                    }
                  />
                  <span
                    className="layer-count"
                    title={t("{count} blocks", { count })}
                  >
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
                            ? t("Hide layer")
                            : t("Show layer")
                          : l.locked
                            ? t("Unlock layer")
                            : t("Lock layer")
                      }
                      onClick={() => {
                        s.pageEdit((p) => {
                          p.layers.find((x) => x.id === l.id)![k] = !l[k];
                        });
                        if (k === "visible" && l.visible) s.select([]);
                      }}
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
                      title={
                        l.locked
                          ? t("Unlock before deleting the layer")
                          : needsLayer
                            ? t("Show and unlock another layer to receive these blocks")
                            : count
                              ? t(
                                  "Delete layer and move {count} blocks to {layer}",
                                  { count, layer: fallback?.name ?? "" },
                                )
                              : t("Delete empty layer")
                      }
                      disabled={l.locked || needsLayer}
                      onClick={() =>
                        s.pageEdit((p) => {
                          const remaining = p.layers.filter(
                            (x) => x.id !== l.id,
                          );
                          if (!remaining.length || needsLayer || l.locked)
                            return;
                          if (fallback) {
                            for (const n of p.nodes) {
                              if (n.data.layer === l.id)
                                n.data.layer = fallback.id;
                            }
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
                    disabled={l.locked || !l.visible}
                    onClick={() =>
                      s.pageEdit((p) =>
                        p.nodes
                          .filter(
                            (n) =>
                              s.selected.includes(n.id) &&
                              !p.layers.find((x) => x.id === n.data.layer)
                                ?.locked,
                          )
                          .forEach((n) => (n.data.layer = l.id)),
                      )
                    }
                  >
                    {t("Move {count} blocks here", {
                      count: s.selected.length,
                    })}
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
