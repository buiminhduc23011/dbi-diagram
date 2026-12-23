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
import { matchWords } from "../utils/text";
import { useI18n } from "../i18n";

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
  const { t, locale } = useI18n();
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const list = connecting ? shapes.filter((s) => s !== "group") : [...shapes];
    const match = matchWords(query);
    return list.filter((k) => {
      const hay =
        `${t(names[k])} ${shapeKeywords[k]} ${t(categoryLabels[shapeCategory[k]])}`.toLowerCase();
      return match(hay);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, connecting, locale]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, locale]);

  useEffect(() => {
    boxRef.current
      ?.querySelector(".qp-item.active")
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIdx]);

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
      aria-label={connecting ? t("Connect to a new block") : t("Quick insert block")}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="quick-picker-head">
        <Search size={14} />
        <input
          ref={inputRef}
          aria-label={t("Search block type")}
          type="text"
          value={query}
          placeholder={connecting ? t("Connect to a block…") : t("Search blocks, API, PLC…")}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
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
                <strong>{t(names[k])}</strong>
                <small>{t(categoryLabels[shapeCategory[k]])}</small>
              </span>
            </button>
          );
        })}
        {!filtered.length && (
          <p className="qp-empty">{t("No matching blocks found.")}</p>
        )}
      </div>
    </div>
  );
}
