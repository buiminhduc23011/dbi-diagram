import { useMemo, useRef, useState } from "react";
import { Modal } from "antd";
import { ArrowRight, Search } from "lucide-react";
import { names, type FNode, type Page } from "../../model";
import { glyphs } from "../nodes/CustomShapeNode";

export default function ShapeFinder({
  open,
  pages,
  onChoose,
  close,
}: {
  open: boolean;
  pages: Page[];
  onChoose: (page: Page, node: FNode) => void;
  close: () => void;
}) {
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const matches = useMemo(() => {
    if (!open) return [];
    const words = query.trim().toLocaleLowerCase().split(/\s+/);
    return pages.flatMap((page) => {
      const visible = new Set(
        page.layers.filter((l) => l.visible).map((l) => l.id),
      );
      return page.nodes
        .filter((node) => {
          const text = [node.data.label, names[node.data.shape], page.name]
            .join(" ")
            .toLocaleLowerCase();
          return (
            visible.has(node.data.layer) &&
            words.every((word) => text.includes(word))
          );
        })
        .map((node) => ({ page, node }));
    });
  }, [open, pages, query]);

  return (
    <Modal
      open={open}
      title="Find a shape"
      className="shape-finder"
      footer={null}
      width={480}
      onCancel={close}
      afterOpenChange={(shown) => {
        if (shown) input.current?.focus();
        else setQuery("");
      }}
    >
      <label className="finder-input">
        <Search size={18} />
        <input
          ref={input}
          autoFocus
          type="search"
          value={query}
          aria-label="Find by label, shape type or page"
          placeholder="Search by label, shape type or page…"
          onChange={(e) => {
            setQuery(e.target.value);
            results.current?.scrollTo(0, 0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              results.current?.querySelector("button")?.focus();
            } else if (
              e.key === "Enter" &&
              matches[0] &&
              !e.nativeEvent.isComposing
            ) {
              onChoose(matches[0].page, matches[0].node);
            }
          }}
        />
      </label>
      <p className="finder-count" role="status">
        {matches.length} visible {matches.length === 1 ? "shape" : "shapes"}{" "}
        across this workspace
      </p>
      <div
        ref={results}
        className="finder-results"
        onKeyDown={(e) => {
          const button = (e.target as HTMLElement).closest("button");
          if (!button) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const next =
              e.key === "ArrowDown"
                ? button.nextElementSibling
                : button.previousElementSibling;
            if (next instanceof HTMLButtonElement) next.focus();
            else if (e.key === "ArrowUp") input.current?.focus();
          }
        }}
      >
        {matches.map(({ page, node }) => {
          const Icon = glyphs[node.data.shape];
          return (
            <button
              key={JSON.stringify([page.id, node.id])}
              onClick={() => onChoose(page, node)}
            >
              <span
                className="finder-icon"
                style={{ background: node.data.fill }}
              >
                <Icon size={18} />
              </span>
              <span className="finder-label">
                <strong>{node.data.label || names[node.data.shape]}</strong>
                <small>
                  {page.name} · {names[node.data.shape]}
                </small>
              </span>
              <ArrowRight size={15} />
            </button>
          );
        })}
        {!matches.length && (
          <p className="finder-empty">
            {query.trim()
              ? "No matches. Try a different label, shape type or page."
              : "Add a shape or show a layer to find shapes here."}
          </p>
        )}
      </div>
    </Modal>
  );
}
