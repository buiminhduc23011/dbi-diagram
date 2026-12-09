import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Menu, type MenuProps } from "antd";

export function ContextMenu({
  x,
  y,
  items,
  close,
}: {
  x: number;
  y: number;
  items: MenuProps["items"];
  close: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, move] = useState({ left: x, top: y });
  useLayoutEffect(() => {
    const box = ref.current!.getBoundingClientRect();
    move({
      left: Math.max(0, Math.min(x, innerWidth - box.width)),
      top: Math.max(0, Math.min(y, innerHeight - box.height)),
    });
    ref.current!.querySelector<HTMLElement>('[role="menu"]')?.focus();
  }, [x, y]);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (
        !(event.target as Element).closest(
          ".flow-context,.ant-menu-submenu-popup",
        )
      )
        close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", escape);
    };
  }, [close]);
  return (
    <div
      ref={ref}
      className="flow-context"
      style={{ position: "fixed", zIndex: 990, ...position }}
    >
      <Menu selectable={false} items={items} onClick={close} />
    </div>
  );
}
