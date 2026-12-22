import { useMemo, useState } from "react";
import { Check, Cpu, Globe, Layers, Inbox, PanelsTopLeft } from "lucide-react";
import { templateCatalog, templatePages } from "../utils/starterFlow";
import { PreviewCanvas } from "./DiagramPreview";
import "./templates.css";

export const templateIcons = [Cpu, Globe, Layers, Inbox, PanelsTopLeft];
export const templateLabels = [
  "Máy và PLC",
  "API và webhook",
  "Nhà máy IIoT",
  "Hàng đợi",
  "Kho tự động",
];
export const templateTones = ["sky", "violet", "mint", "amber", "rose"];

export function TemplateChooser({
  index,
  choose,
}: {
  index: number;
  choose: (i: number) => void;
}) {
  const [page, setPage] = useState(0);
  const pages = useMemo(() => templatePages(index), [index]);
  const item = templateCatalog[index];
  return (
    <div className="template-browser">
      <div className="template-list" role="group" aria-label="Chọn mẫu">
        {templateCatalog.map((tpl, i) => {
          const Icon = templateIcons[i];
          return (
            <button
              key={tpl.title}
              type="button"
              aria-pressed={i === index}
              onClick={() => {
                setPage(0);
                choose(i);
              }}
            >
              <i className={"template-icon " + templateTones[i]}>
                <Icon size={19} />
              </i>
              <span>
                {tpl.title}
                <small>{templateLabels[i]}</small>
              </span>
              {index === i && <Check size={16} />}
            </button>
          );
        })}
      </div>
      <div className="template-detail">
        <PreviewCanvas
          key={index + "-" + page}
          page={pages[page] ?? pages[0]}
        />
        {pages.length > 1 && (
          <div className="template-tabs">
            {pages.map((p, i) => (
              <button
                type="button"
                key={p.id}
                onClick={() => setPage(i)}
                aria-pressed={page === i}
              >
                {p.name}
              </button>
            ))}
          </div>
        )}
        <h3>{item.title}</h3>
        <p>{item.summary}</p>
        <div className="template-meta">
          <strong>
            {pages.length} trang ·{" "}
            {pages.reduce((sum, p) => sum + p.nodes.length, 0)} khối
          </strong>
          {item.tags.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
