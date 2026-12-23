import { useMemo, useState } from "react";
import { Check, Cpu, Globe, Layers, Inbox, PanelsTopLeft } from "lucide-react";
import { templateCatalog, templatePages } from "../utils/starterFlow";
import { PreviewCanvas } from "./DiagramPreview";
import { useI18n } from "../i18n";
import "./templates.css";

export const templateIcons = [Cpu, Globe, Layers, Inbox, PanelsTopLeft];
export const templateLabels = [
  "Machines and PLC",
  "APIs and webhooks",
  "Factory IIoT",
  "Queues",
  "Automated warehouse",
];
export const templateTones = ["sky", "violet", "mint", "amber", "rose"];

export function TemplateChooser({
  index,
  choose,
}: {
  index: number;
  choose: (i: number) => void;
}) {
  const { t, locale } = useI18n();
  const [page, setPage] = useState(0);
  const pages = useMemo(
    () => templatePages(index),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [index, locale],
  );
  const item = templateCatalog[index];
  return (
    <div className="template-browser">
      <div className="template-list" role="group" aria-label={t("Choose a template")}>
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
                {t(tpl.title)}
                <small>{t(templateLabels[i])}</small>
              </span>
              {index === i && <Check size={16} />}
            </button>
          );
        })}
      </div>
      <div className="template-detail">
        <PreviewCanvas
          key={index + "-" + page + "-" + locale}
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
        <h3>{t(item.title)}</h3>
        <p>{t(item.summary)}</p>
        <div className="template-meta">
          <strong>
            {t("{pages} pages · {blocks} blocks", {
              pages: pages.length,
              blocks: pages.reduce((sum, p) => sum + p.nodes.length, 0),
            })}
          </strong>
          {item.tags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
