import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { ConfigProvider, theme } from "antd";
import viVN from "antd/locale/vi_VN";
import { antdTheme } from "./antdTheme";
import { persist, stored } from "../api/storage";

const ThemeContext = createContext({ dark: false, toggle: () => {} });
export const useTheme = () => useContext(ThemeContext);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(() => {
    const saved = stored("flow.theme");
    return saved
      ? saved === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches;
  });
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  const toggle = () => {
    persist("flow.theme", dark ? "light" : "dark");
    setDark((value) => !value);
  };
  return (
    <ThemeContext.Provider value={{ dark, toggle }}>
      <ConfigProvider
        locale={viVN}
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
