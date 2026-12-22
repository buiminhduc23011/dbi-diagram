import { Button, Modal } from "antd";
import { useState } from "react";
import { templatePages } from "../utils/starterFlow";
import { current, useFlowStore } from "../store/useFlowStore";
import { TemplateChooser } from "./TemplateChooser";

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
  const isEmpty = !p.nodes.length && !p.edges.length && !!layer;

  function apply(reuse: boolean) {
    const [first, ...extra] = templatePages(index);
    if (reuse && !isEmpty) return;
    s.edit((doc) => {
      if (reuse) {
        const target = doc.pages.find((pg) => pg.id === p.id)!;
        first.nodes.forEach((n) => (n.data.layer = layer!.id));
        Object.assign(target, {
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
      width={870}
      title="Thư viện mẫu"
      className="template-modal"
      onCancel={close}
      footer={
        <>
          <Button onClick={close}>Hủy</Button>
          <Button
            onClick={() => apply(false)}
            type={isEmpty ? "default" : "primary"}
          >
            Thêm trang mới
          </Button>
          {isEmpty && (
            <Button type="primary" onClick={() => apply(true)}>
              Dùng trên trang này
            </Button>
          )}
        </>
      }
    >
      <TemplateChooser index={index} choose={setIndex} />
    </Modal>
  );
}
