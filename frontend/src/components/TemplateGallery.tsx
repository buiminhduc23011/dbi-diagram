import { Button, Modal } from "antd";
import { useState } from "react";
import {
  Cpu,
  Globe,
  Layers,
  Inbox,
  PanelsTopLeft,
  Check,
} from "lucide-react";
import { templateCatalog, templatePages } from "../utils/starterFlow";
import { current, useFlowStore } from "../store/useFlowStore";

const ICONS = [Cpu, Globe, Layers, Inbox, PanelsTopLeft];

export function TemplateGallery({
  close,
  fit,
}: {
  close: () => void;
  fit: () => void;
}) {
  const [index, setIndex] = useState(0);
  const s = useFlowStore(),
    p = current();
  const layer = p.layers.find((l) => l.visible && !l.locked);
  const isCurrentEmpty = !p.nodes.length && !p.edges.length && !!layer;

  function apply(reuse: boolean) {
    const [first, ...extra] = templatePages(index);
    if (reuse && !isCurrentEmpty) return;
    s.edit((doc) => {
      if (reuse) {
        const target = doc.pages.find((pg) => pg.id === p.id)!;
        first.nodes.forEach((n) => (n.data.layer = layer!.id));
        Object.assign(target, {
          name: first.name,
          direction: first.direction,
          nodes: first.nodes,
          edges: first.edges,
        });
      } else doc.pages.push(first);
      doc.pages.push(...extra);
    });
    s.switchPage(reuse ? p.id : first.id);
    close();
    requestAnimationFrame(fit);
  }

  return (
    <Modal
      open
      width={680}
      title="Automation & API Integration Templates"
      onCancel={close}
      footer={[
        <Button key="cancel" onClick={close}>
          Cancel
        </Button>,
        <Button
          key="empty"
          disabled={!isCurrentEmpty}
          onClick={() => apply(true)}
        >
          Use current empty page
        </Button>,
        <Button key="new" type="primary" onClick={() => apply(false)}>
          Insert as new page
        </Button>,
      ]}
    >
      <p className="tpl-subtitle">
        Production-ready blueprints for machine/PLC control sequences, webhook
        pipelines, and external partner API integrations.
      </p>
      <div className="tpl-grid" role="listbox" aria-label="Diagram templates">
        {templateCatalog.map((t, i) => {
          const Icon = ICONS[i] ?? Cpu;
          const active = i === index;
          return (
            <button
              key={t.title}
              type="button"
              role="option"
              aria-selected={active}
              className={active ? "tpl-card active" : "tpl-card"}
              onClick={() => setIndex(i)}
              onDoubleClick={() => apply(isCurrentEmpty)}
            >
              <div className="tpl-card-top">
                <span className="tpl-icon">
                  <Icon size={17} />
                </span>
                <span className="tpl-cat">{t.category}</span>
                {active && (
                  <span className="tpl-check">
                    <Check size={13} />
                  </span>
                )}
              </div>
              <h4>{t.title}</h4>
              <p>{t.summary}</p>
              <div className="tpl-tags">
                {t.tags.map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
