import { useEffect, useMemo, useRef, useState } from "react";
import { Modal } from "antd";
import { CornerDownLeft, Search, type LucideIcon } from "lucide-react";
import { names, shapeKeywords, type FNode, type Page } from "../../model";
import { matchWords } from "../../utils/text";
import { glyphs } from "../nodes/CustomShapeNode";

export type Command = {
  title: string;
  icon: LucideIcon;
  keywords: string;
  run: () => void;
  shortcut?: string;
};

export default function ShapeFinder({
  open,
  pages,
  commands,
  onChoose,
  close,
}: {
  open: boolean;
  pages: Page[];
  commands: Command[];
  onChoose: (page: Page, node: FNode) => void;
  close: () => void;
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const matches = useMemo(() => {
    if (!open) return [];
    const filter = matchWords(query);
    return pages.flatMap((page) => {
      const visible = new Set(
        page.layers.filter((l) => l.visible).map((l) => l.id),
      );
      return page.nodes
        .filter(
          ({ data }) =>
            visible.has(data.layer) &&
            filter(
              [
                data.label,
                names[data.shape],
                shapeKeywords[data.shape],
                data.protocol,
                data.endpoint,
                data.metadata.map((m) => m.key + " " + m.value).join(" "),
                page.name,
              ].join(" "),
            ),
        )
        .map((node) => ({ page, node }));
    });
  }, [open, pages, query]);

  const matchAction = matchWords(query.replace(/^>/, ""));
  const actions = commands.filter((c) =>
    matchAction(c.title + " " + c.keywords),
  );
  const blocks = query.startsWith(">") ? [] : matches;
  const blockItems = blocks.slice(0, 100).map(({ page, node }) => ({
    title: node.data.label || names[node.data.shape],
    icon: glyphs[node.data.shape],
    note: [
      page.name,
      node.data.protocol || names[node.data.shape],
      node.data.endpoint,
    ]
      .filter(Boolean)
      .join(" · "),
    run: () => onChoose(page, node),
    style: { background: node.data.fill, color: node.data.stroke },
    shortcut: "",
  }));
  const actionItems = actions.map((c) => ({
    ...c,
    note: "Lệnh",
    style: { background: "var(--bg-accent)", color: "var(--accent)" },
  }));
  const items = query.trim()
    ? [...blockItems, ...actionItems]
    : [...actionItems, ...blockItems];
  const index = Math.min(active, items.length - 1);

  useEffect(() => {
    if (open)
      results.current?.children[index]?.scrollIntoView({ block: "nearest" });
  }, [index, open]);

  return (
    <Modal
      open={open}
      title="Tìm khối và lệnh"
      className="shape-finder"
      footer={null}
      width={550}
      onCancel={close}
      afterOpenChange={(shown) => {
        if (shown) input.current?.focus();
        else {
          setQuery("");
          setActive(0);
        }
      }}
    >
      <label className="finder-input">
        <Search size={18} />
        <input
          ref={input}
          autoFocus
          type="search"
          value={query}
          role="combobox"
          aria-expanded={open}
          aria-controls="finder-options"
          aria-activedescendant={index >= 0 ? "finder-row-" + index : undefined}
          aria-label="Tìm khối, API hoặc lệnh"
          placeholder="Tên khối, địa chỉ PLC, API hoặc >lệnh…"
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            results.current?.scrollTo(0, 0);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || !items.length) return;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setActive(
                (index + (e.key === "ArrowUp" ? -1 : 1) + items.length) %
                  items.length,
              );
            } else if (e.key === "Enter" && items[index]) {
              e.preventDefault();
              items[index].run();
            }
          }}
        />
      </label>
      <p className="finder-count" role="status">
        {blocks.length > 100 ? "Hiện 100 trong " : ""}
        {blocks.length} khối · {actions.length} lệnh
      </p>
      <div
        id="finder-options"
        role="listbox"
        aria-label="Kết quả"
        ref={results}
        className="finder-results"
      >
        {items.map(({ title, icon: Icon, style, run, note, shortcut }, i) => (
          <button
            key={i}
            id={"finder-row-" + i}
            type="button"
            role="option"
            aria-selected={i === index}
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={run}
          >
            <span className="finder-icon" style={style}>
              <Icon size={17} />
            </span>
            <span className="finder-label">
              <strong>{title}</strong>
              <small>{note}</small>
            </span>
            {shortcut && <kbd>{shortcut}</kbd>}
            {i === index && <CornerDownLeft size={15} />}
          </button>
        ))}
      </div>
      {!items.length && (
        <p className="finder-empty">
          Không tìm thấy kết quả. Hãy thử tên khối, trang hoặc giao thức khác.
        </p>
      )}
      <div className="finder-guide">
        <span>↑ ↓ Di chuyển</span>
        <span>Enter Chọn</span>
        <span>Esc Đóng</span>
      </div>
    </Modal>
  );
}
