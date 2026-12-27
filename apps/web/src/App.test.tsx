import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import { App } from "@/App";
import { product } from "@/config/product";

test("shows the configured product name", () => {
  render(<App systemStatus={{ isReady: () => new Promise(() => {}) }} />);

  expect(screen.getByRole("heading", { name: product.name })).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("Verificando o sistema");
});

test.each([
  { ready: true, message: "Sistema disponível" },
  { ready: false, message: "Sistema indisponível" },
])("tells the user when ready is $ready", async ({ ready, message }) => {
  render(<App systemStatus={{ isReady: () => Promise.resolve(ready) }} />);

  expect(await screen.findByText(new RegExp(message))).toBeInTheDocument();
});
