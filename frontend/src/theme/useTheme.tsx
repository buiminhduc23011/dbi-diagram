import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { ConfigProvider, theme } from "antd";
import enUS from "antd/locale/en_US";
import viVN from "antd/locale/vi_VN";
import { antdTheme } from "./antdTheme";
import { persist, stored } from "../api/storage";
import { useI18n } from "../i18n";

const ThemeContext = createContext({ dark: false, toggle: () => {} });
export const useTheme = () => useContext(ThemeContext);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { locale } = useI18n();
  const [dark, setDark] = useState(() => {
    const saved = stored("flow.theme");
    return saved
      ? saved === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches;
  });
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  useLayoutEffect(() => {
    document.documentElement.lang = locale === "vi" ? "vi" : "en";
  }, [locale]);
  const toggle = () => {
    persist("flow.theme", dark ? "light" : "dark");
    setDark((value) => !value);
  };
  return (
    <ThemeContext.Provider value={{ dark, toggle }}>
      <ConfigProvider
        locale={locale === "vi" ? viVN : enUS}
        theme={{
          ...antdTheme,
          algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
          token: {
            ...antdTheme.token,
            ...(dark
              ? {
                  colorBgLayout: "#101b2b",
                  colorBgContainer: "#172538",
                  colorBorder: "#374b63",
                  colorText: "#edf3fb",
                  colorTextSecondary: "#bdcadb",
                  colorLink: "#91bcff",
                  colorTextPlaceholder: "#9db1cb",
                }
              : {}),
          },
        }}
      >
        {children}
      </ConfigProvider>
    </ThemeContext.Provider>
  );
}
