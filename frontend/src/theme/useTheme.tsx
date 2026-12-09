import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { ConfigProvider, theme } from "antd";
import { antdTheme } from "./antdTheme";

const ThemeContext = createContext({ dark: false, toggle: () => {} });
export const useTheme = () => useContext(ThemeContext);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem("flow.theme");
    return saved
      ? saved === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches;
  });
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  const toggle = () => {
    localStorage.setItem("flow.theme", dark ? "light" : "dark");
    setDark(!dark);
  };
  return (
    <ThemeContext.Provider value={{ dark, toggle }}>
      <ConfigProvider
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
