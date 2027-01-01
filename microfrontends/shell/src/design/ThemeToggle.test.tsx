import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { ThemeToggle } from "./ThemeToggle";

const pageTheme = () => document.documentElement.dataset.theme;

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

test("starts dark and changes to light and back", () => {
  render(<ThemeToggle />);
  expect(pageTheme()).toBe("dark");

  fireEvent.click(screen.getByRole("button", { name: "Usar tema claro" }));
  expect(pageTheme()).toBe("light");

  fireEvent.click(screen.getByRole("button", { name: "Usar tema escuro" }));
  expect(pageTheme()).toBe("dark");
});

test("remembers the choice on the next visit", () => {
  render(<ThemeToggle />);
  fireEvent.click(screen.getByRole("button"));
  cleanup();

  render(<ThemeToggle />);

  expect(pageTheme()).toBe("light");
  expect(screen.getByRole("button", { name: "Usar tema escuro" })).toBeInTheDocument();
});

test("still works when the browser refuses storage", () => {
  const refuse = () => {
    throw new DOMException("denied", "SecurityError");
  };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(refuse);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(refuse);

  render(<ThemeToggle />);
  fireEvent.click(screen.getByRole("button", { name: "Usar tema claro" }));

  expect(pageTheme()).toBe("light");
});
