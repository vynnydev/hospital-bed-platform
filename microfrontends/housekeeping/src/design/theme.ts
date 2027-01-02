export type Theme = "dark" | "light";

const KEY = "theme";

/** The theme chosen before in this browser. Dark is the default. */
export function savedTheme(): Theme {
  try {
    return localStorage.getItem(KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // The browser refuses storage: the choice is valid only until the page closes.
  }
}
