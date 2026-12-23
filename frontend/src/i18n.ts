import { useSyncExternalStore } from "react";
import { vi } from "./locales/vi";

export type Locale = "en" | "vi";

const STORAGE_KEY = "flow.language";
const listeners = new Set<() => void>();

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "vi" || saved === "en") return saved;
  } catch {
    /* Storage can be unavailable in private mode. */
  }
  return "en";
}

let current: Locale = initialLocale();

export function getLocale(): Locale {
  return current;
}

export function setLocale(locale: Locale) {
  if (locale === current) return;
  current = locale;
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    /* Keep the in-memory choice when storage is unavailable. */
  }
  if (typeof document !== "undefined")
    document.documentElement.lang = locale === "vi" ? "vi" : "en";
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const dictionaries: Record<Locale, Record<string, string>> = {
  en: {},
  vi,
};

/**
 * Translate an English source string into the active language.
 * Missing Vietnamese entries fall back to the English source.
 */
export function t(template: string, vars?: Record<string, string | number>) {
  let text = dictionaries[current][template] ?? template;
  if (vars)
    text = text.replace(/\{(\w+)\}/g, (match, key: string) =>
      key in vars ? String(vars[key]) : match,
    );
  return text;
}

export function useI18n() {
  const locale = useSyncExternalStore(subscribe, getLocale, () => "en" as const);
  return { locale, setLocale, t };
}

export const dateLocale = (locale: Locale = current) =>
  locale === "vi" ? "vi-VN" : "en-US";
