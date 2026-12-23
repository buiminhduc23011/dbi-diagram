import { dateLocale, getLocale, t } from "../i18n";

// Keep names and endpoints intact in the document; only normalize search keys.
export function searchKey(value: string) {
  return value
    .trim()
    .toLocaleLowerCase("vi")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d");
}

export function matchWords(query: string) {
  const words = searchKey(query).split(/\s+/);
  return (text: string) => {
    const key = searchKey(text);
    return words.every((word) => key.includes(word));
  };
}

export function relativeTime(value: string) {
  const date = new Date(value);
  const minutes = Math.max(
    0,
    Math.floor((Date.now() - date.getTime()) / 60000),
  );
  if (minutes < 1) return t("Just now");
  if (minutes < 60) return t("{count} minutes ago", { count: minutes });
  if (minutes < 1440)
    return t("{count} hours ago", { count: Math.floor(minutes / 60) });
  if (minutes < 10080)
    return t("{count} days ago", { count: Math.floor(minutes / 1440) });
  return date.toLocaleDateString(dateLocale(getLocale()));
}
