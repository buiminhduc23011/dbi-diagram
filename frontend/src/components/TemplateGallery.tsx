import { Button, List, Modal } from "antd";
import { useState } from "react";
import { templates, templatePages } from "../utils/starterFlow";
import { current, useFlowStore } from "../store/useFlowStore";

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
  function apply(reuse: boolean) {
    const [first, ...extra] = templatePages(index);
    if (reuse && (p.nodes.length || p.edges.length || !layer)) return;
    s.edit((doc) => {
      if (reuse) {
        const target = doc.pages.find((pg) => pg.id === p.id)!;
        first.nodes.forEach((n) => (n.data.layer = layer!.id));
        Object.assign(target, {
          name: first.name,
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
      title="Template gallery"
      onCancel={close}
      footer={[
        <Button
          key="empty"
          disabled={!!p.nodes.length || !!p.edges.length || !layer}
          onClick={() => apply(true)}
        >
          Use empty page
        </Button>,
        <Button key="new" type="primary" onClick={() => apply(false)}>
          Create new page
        </Button>,
      ]}
    >
      <List
        dataSource={[...templates]}
        renderItem={(t, i) => (
          <List.Item>
            <Button
              type={i === index ? "primary" : "text"}
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
            >
              {t[0]}
            </Button>
          </List.Item>
        )}
      />
    </Modal>
  );
}
