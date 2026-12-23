import { Button, Modal } from "antd";
import { useState } from "react";
import { templatePages } from "../utils/starterFlow";
import { current, useFlowStore } from "../store/useFlowStore";
import { TemplateChooser } from "./TemplateChooser";
import { useI18n } from "../i18n";
import { useMemo } from "react";

export function TemplateGallery({
  close,
  fit,
}: {
  close: () => void;
  fit: () => void;
}) {
  const { t, locale } = useI18n();
  const [index, setIndex] = useState(0);
  const s = useFlowStore(),
    p = current();
  const pages = useMemo(
    () => templatePages(index),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [index, locale],
  );
  const layer = p.layers.find((l) => l.visible && !l.locked);
  const isEmpty = !p.nodes.length && !p.edges.length && !!layer;

  function apply(reuse: boolean) {
    const [first, ...extra] = pages;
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
      title={t("Template gallery")}
      className="template-modal"
      onCancel={close}
      footer={
        <>
          <Button onClick={close}>{t("Cancel")}</Button>
          <Button
            onClick={() => apply(false)}
            type={isEmpty ? "default" : "primary"}
          >
            {t("Add new page")}
          </Button>
          {isEmpty && (
            <Button type="primary" onClick={() => apply(true)}>
              {t("Use on this page")}
            </Button>
          )}
        </>
      }
    >
      <TemplateChooser index={index} choose={setIndex} />
    </Modal>
  );
}
