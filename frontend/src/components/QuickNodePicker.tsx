import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import {
  shapes,
  names,
  colors,
  shapeCategory,
  categoryLabels,
  shapeKeywords,
  type Shape,
} from "../model";
import { glyphs } from "./nodes/CustomShapeNode";

export function QuickNodePicker({
  x,
  y,
  connecting,
  onPick,
  onClose,
}: {
  x: number;
  y: number;
  connecting: boolean;
  onPick: (shape: Shape) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const list = connecting ? shapes.filter((s) => s !== "group") : [...shapes];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((k) => {
      const hay =
        `${names[k]} ${shapeKeywords[k]} ${categoryLabels[shapeCategory[k]]}`.toLowerCase();
      return q.split(/\s+/).every((w) => hay.includes(w));
    });
  }, [query, connecting]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    inputRef.current?.focus();
    const onDown = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [onClose]);

  const left = Math.max(12, Math.min(x, window.innerWidth - 276));
  const top = Math.max(54, Math.min(y, window.innerHeight - 340));

  return (
    <div
      ref={boxRef}
      className="quick-picker"
      style={{ left, top }}
      role="dialog"
      aria-label={connecting ? "Connect to new block" : "Quick insert block"}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="quick-picker-head">
        <Search size={14} />
        <input
          ref={inputRef}
          type="text"
          value={query}
          placeholder={
            connecting
              ? "Connect to block (API, PLC, Decision)…"
              : "Insert block (API, PLC, Webhook)…"
          }
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              onClose();
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              setActiveIdx((i) =>
                filtered.length ? (i + 1) % filtered.length : 0,
              );
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIdx((i) =>
                filtered.length
                  ? (i - 1 + filtered.length) % filtered.length
                  : 0,
              );
            } else if (e.key === "Enter" && filtered[activeIdx]) {
              e.preventDefault();
              onPick(filtered[activeIdx]);
            }
          }}
        />
      </div>
      <div className="quick-picker-list">
        {filtered.map((k, idx) => {
          const Icon = glyphs[k];
          return (
            <button
              key={k}
              type="button"
              className={idx === activeIdx ? "qp-item active" : "qp-item"}
              onMouseEnter={() => setActiveIdx(idx)}
              onClick={() => onPick(k)}
            >
              <span
                className="qp-icon"
                style={{ background: colors[k][0], color: colors[k][1] }}
              >
                <Icon size={14} />
              </span>
              <span className="qp-copy">
                <strong>{names[k]}</strong>
                <small>{categoryLabels[shapeCategory[k]]}</small>
              </span>
            </button>
          );
        })}
        {!filtered.length && (
          <p className="qp-empty">No matching blocks found.</p>
        )}
      </div>
    </div>
  );
}
