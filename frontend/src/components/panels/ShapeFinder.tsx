import { useMemo, useRef, useState } from "react";
import { Modal } from "antd";
import { ArrowRight, Search } from "lucide-react";
import { names, protocolTone, type FNode, type Page } from "../../model";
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
    const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return pages.flatMap((page) => {
      const visible = new Set(
        page.layers.filter((l) => l.visible).map((l) => l.id),
      );
      return page.nodes
        .filter((node) => {
          const metaStr = node.data.metadata
            .map((m) => `${m.key} ${m.value}`)
            .join(" ");
          const text = [
            node.data.label,
            names[node.data.shape],
            node.data.protocol ?? "",
            node.data.endpoint ?? "",
            metaStr,
            page.name,
          ]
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
      title="Find block, endpoint, or signal"
      className="shape-finder"
      footer={null}
      width={500}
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
          aria-label="Find by label, endpoint, protocol, shape type or page"
          placeholder="Search label, /api/endpoint, PLC address, POST, page…"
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
        {matches.length} visible {matches.length === 1 ? "block" : "blocks"}{" "}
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
                style={{
                  background: node.data.fill,
                  color: node.data.stroke,
                }}
              >
                <Icon size={18} />
              </span>
              <span className="finder-label">
                <strong>
                  {node.data.protocol && (
                    <em
                      className={
                        "finder-proto proto-" + protocolTone(node.data.protocol)
                      }
                    >
                      {node.data.protocol}
                    </em>
                  )}
                  {node.data.label || names[node.data.shape]}
                </strong>
                <small>
                  {page.name} · {names[node.data.shape]}
                  {node.data.endpoint ? ` · ${node.data.endpoint}` : ""}
                </small>
              </span>
              <ArrowRight size={15} />
            </button>
          );
        })}
        {!matches.length && (
          <p className="finder-empty">
            {query.trim()
              ? "No matches. Try a different label, endpoint, protocol or page."
              : "Add a block or show a layer to find items here."}
          </p>
        )}
      </div>
    </Modal>
  );
}
