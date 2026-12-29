import { afterEach, expect, test, vi } from "vitest";

import { gatewayBedMap } from "./gateway-bed-map";

afterEach(() => {
  vi.unstubAllGlobals();
});

function answer(body: () => Response | Promise<Response>) {
  const fetch = vi.fn<(url: string, init: { body: string }) => Promise<Response>>(async () => body());
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

test("lists the hospitals", async () => {
  const hospitals = [{ id: "h1", name: "Hospital Modelo", floors: [] }];
  answer(() => Response.json({ data: { hospitals } }));

  expect(await gatewayBedMap.listHospitals()).toEqual(hospitals);
});

test("asks for one floor by its id", async () => {
  const floor = { id: "f1", name: "1º andar", departments: [] };
  const fetch = answer(() => Response.json({ data: { floor } }));

  expect(await gatewayBedMap.findFloor("f1")).toEqual(floor);
  const sent = JSON.parse(fetch.mock.calls[0]?.[1].body ?? "") as { variables: unknown };
  expect(sent.variables).toEqual({ id: "f1" });
});

test.each([
  { name: "a floor that does not exist", body: () => Response.json({ data: { floor: null } }) },
  { name: "errors with status 200", body: () => Response.json({ data: null, errors: [{ message: "x" }] }) },
  { name: "a gateway error", body: () => new Response("", { status: 502 }) },
  { name: "a network failure", body: () => Promise.reject(new TypeError("offline")) },
])("$name is a failure", async ({ body }) => {
  answer(body);

  await expect(gatewayBedMap.findFloor("f1")).rejects.toThrow();
});
