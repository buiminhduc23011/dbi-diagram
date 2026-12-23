import { useEffect, useRef, useState } from "react";
import { App, Dropdown, Input, Modal, Tooltip } from "antd";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  CopyPlus,
  FileStack,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { blank, uid, type Page } from "../../model";
import { useFlowStore } from "../../store/useFlowStore";
import { useI18n } from "../../i18n";

export function PageTabs({ readOnly }: { readOnly: boolean }) {
  const { t } = useI18n();
  const { modal, message } = App.useApp();
  const { doc, pageId, edit, switchPage } = useFlowStore();
  const [rename, setRename] = useState<{ id: string; name: string }>();
  const list = useRef<HTMLDivElement>(null);
  const active = doc.pages.findIndex((p) => p.id === pageId);
  const page = doc.pages[active];
  useEffect(() => {
    list.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pageId, active]);

  function newPage() {
    let suffix = doc.pages.length + 1;
    while (doc.pages.some((p) => p.name === t("Page {number}", { number: suffix })))
      suffix++;
    const created = blank(t("Page {number}", { number: suffix }));
    edit((d) => d.pages.push(created));
    switchPage(created.id);
  }
  function copyPage() {
    const copy = structuredClone(page);
    copy.id = uid();
    copy.name = page.name.slice(0, 140) + t(" (copy)");
    const ids = new Map(copy.nodes.map((n) => [n.id, uid()]));
    for (const n of copy.nodes) {
      n.id = ids.get(n.id)!;
      if (n.data.linkedPage === page.id) n.data.linkedPage = copy.id;
    }
    for (const e of copy.edges) {
      e.id = uid();
      e.source = ids.get(e.source)!;
      e.target = ids.get(e.target)!;
    }
    edit((d) => d.pages.splice(active + 1, 0, copy));
    switchPage(copy.id);
  }
  function move(offset: number) {
    edit((d) => {
      const [item] = d.pages.splice(active, 1);
      d.pages.splice(active + offset, 0, item);
    });
  }
  function remove() {
    if (doc.pages.length < 2) return;
    const linked = doc.pages.some(
      (p) =>
        p.id !== pageId && p.nodes.some((n) => n.data.linkedPage === pageId),
    );
    modal.confirm({
      title: t("Delete page “{name}”?", { name: page.name }),
      content: linked
        ? t(
            "Blocks linked to this page will lose their link. You can undo to restore them.",
          )
        : t(
            "All blocks and connections on this page will be deleted. You can undo to restore them.",
          ),
      okText: t("Delete page"),
      cancelText: t("Cancel"),
      okButtonProps: { danger: true },
      autoFocusButton: "cancel",
      onOk: () => {
        const state = useFlowStore.getState();
        if (state.doc.id !== doc.id || state.doc.pages.length < 2) return;
        edit((d) => {
          d.pages = d.pages.filter((p) => p.id !== pageId);
          for (const p of d.pages)
            for (const node of p.nodes)
              if (node.data.linkedPage === pageId) delete node.data.linkedPage;
        });
        switchPage(doc.pages[active - 1]?.id ?? doc.pages[1].id);
        message.success(
          t("Page deleted. Press {mod} Z to undo.", {
            mod: /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl",
          }),
        );
      },
    });
  }
  function startRename(p: Page) {
    setRename({ id: p.id, name: p.name });
  }
  function finishRename() {
    if (!rename?.name.trim()) return;
    edit((d) => {
      const target = d.pages.find((p) => p.id === rename.id);
      if (target) target.name = rename.name.trim();
    });
    setRename(undefined);
  }
  return (
    <div className="page-tabs">
      <div
        ref={list}
        className="page-scroll"
        role="tablist"
        aria-label={t("Pages")}
      >
        {doc.pages.map((p, i) => (
          <div
            key={p.id}
            className={"page-item" + (p.id === pageId ? " current" : "")}
          >
            <button
              type="button"
              id={"page-" + p.id}
              role="tab"
              aria-controls="page-canvas"
              aria-selected={p.id === pageId}
              title={p.name}
              tabIndex={p.id === pageId ? 0 : -1}
              onClick={() => switchPage(p.id)}
              onDoubleClick={() => {
                if (!readOnly) startRename(p);
              }}
              onKeyDown={(e) => {
                const to =
                  e.key === "ArrowLeft"
                    ? i - 1
                    : e.key === "ArrowRight"
                      ? i + 1
                      : e.key === "Home"
                        ? 0
                        : e.key === "End"
                          ? doc.pages.length - 1
                          : -1;
                if (doc.pages[to]) {
                  e.preventDefault();
                  switchPage(doc.pages[to].id);
                  list.current
                    ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
                    [to]?.focus();
                }
              }}
            >
              <FileStack size={14} />
              <span>{p.name}</span>
            </button>
          </div>
        ))}
      </div>
      {!readOnly && (
        <Dropdown
          trigger={["click"]}
          placement="topLeft"
          menu={{
            items: [
              {
                key: "rename",
                label: t("Rename page"),
                icon: <Pencil size={15} />,
              },
              {
                key: "copy",
                label: t("Duplicate page"),
                icon: <CopyPlus size={15} />,
              },
              {
                key: "left",
                label: t("Move left"),
                icon: <ArrowLeft size={15} />,
                disabled: active === 0,
              },
              {
                key: "right",
                label: t("Move right"),
                icon: <ArrowRight size={15} />,
                disabled: active === doc.pages.length - 1,
              },
              { type: "divider" },
              {
                key: "delete",
                label: t("Delete page"),
                icon: <Trash2 size={15} />,
                danger: true,
                disabled: doc.pages.length === 1,
              },
            ],
            onClick: ({ key }) => {
              if (key === "rename") startRename(page);
              if (key === "copy") copyPage();
              if (key === "left" || key === "right")
                move(key === "left" ? -1 : 1);
              if (key === "delete") remove();
            },
          }}
        >
          <button aria-label={t("Page options")} className="page-menu">
            <ChevronDown size={14} />
          </button>
        </Dropdown>
      )}
      {!readOnly && (
        <Tooltip title={t("Add page")}>
          <button
            type="button"
            className="add-page"
            aria-label={t("Add page")}
            onClick={newPage}
          >
            <Plus size={16} />
          </button>
        </Tooltip>
      )}
      {rename && (
        <Modal
          open
          title={t("Rename page")}
          width={380}
          onOk={finishRename}
          onCancel={() => setRename(undefined)}
          okText={t("Rename")}
          okButtonProps={{ disabled: !rename.name.trim() }}
        >
          <Input
            aria-label={t("Page name")}
            autoFocus
            maxLength={150}
            value={rename.name}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setRename({ ...rename, name: e.target.value })}
            onPressEnter={finishRename}
          />
        </Modal>
      )}
    </div>
  );
}
