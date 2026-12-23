import { Button, Dropdown } from "antd";
import { Languages } from "lucide-react";
import { useI18n, type Locale } from "../i18n";

const options: { key: Locale; label: string }[] = [
  { key: "en", label: "English" },
  { key: "vi", label: "Tiếng Việt" },
];

export function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale, t } = useI18n();
  const label = t("Language");
  return (
    <Dropdown
      trigger={["click"]}
      placement="bottomRight"
      menu={{
        items: options.map((option) => ({
          key: option.key,
          label: option.label,
        })),
        selectable: true,
        selectedKeys: [locale],
        onClick: ({ key }) => setLocale(key as Locale),
      }}
    >
      <Button
        type="text"
        aria-label={label}
        title={label}
        className="language-switch"
        icon={<Languages size={16} />}
      >
        {compact ? null : <span>{locale.toUpperCase()}</span>}
      </Button>
    </Dropdown>
  );
}
