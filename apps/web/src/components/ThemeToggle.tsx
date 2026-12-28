import { useEffect, useState } from "react";

import { applyTheme, savedTheme } from "@/theme";

const icons = {
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z",
} as const;

export function ThemeToggle() {
  const [theme, setTheme] = useState(savedTheme);
  useEffect(() => applyTheme(theme), [theme]);

  const isDark = theme === "dark";
  const label = isDark ? "Usar tema claro" : "Usar tema escuro";
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-band-control hover:bg-band-control-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-band"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-5 fill-none stroke-current stroke-2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={isDark ? icons.sun : icons.moon} />
      </svg>
    </button>
  );
}
