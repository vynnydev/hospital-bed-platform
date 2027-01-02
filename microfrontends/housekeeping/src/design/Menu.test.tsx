import { render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import { Menu } from "./Menu";

afterEach(() => history.replaceState(null, "", "/"));

test.each([
  { address: "/", current: "Mapa" },
  { address: "/limpeza", current: "Limpeza" },
])("in $address, the current page is $current", ({ address, current }) => {
  history.replaceState(null, "", address);
  render(<Menu />);

  const links = screen.getAllByRole("link");
  expect(links.map((link) => link.getAttribute("href"))).toEqual(["/", "/limpeza"]);
  expect(links.filter((link) => link.hasAttribute("aria-current"))).toEqual([
    screen.getByRole("link", { name: current }),
  ]);
});
