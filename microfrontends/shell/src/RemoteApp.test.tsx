import { render, screen } from "@testing-library/react";
import { lazy } from "react";
import { afterEach, expect, test, vi } from "vitest";

import { RemoteApp } from "./RemoteApp";

afterEach(() => vi.restoreAllMocks());

test("shows the app when it opens", async () => {
  const App = lazy(() => Promise.resolve({ default: () => <p>Mapa</p> }));

  render(<RemoteApp title="Leitos"><App /></RemoteApp>);

  expect(await screen.findByText("Mapa")).toBeVisible();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("when the app does not open, the shell stays and warns", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const App = lazy(() => Promise.reject(new Error("down")));

  render(<RemoteApp title="Leitos"><App /></RemoteApp>);

  expect(await screen.findByRole("alert")).toHaveTextContent("Esta parte do sistema não abriu.");
  expect(screen.getByRole("heading", { name: "Leitos" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeVisible();
});
