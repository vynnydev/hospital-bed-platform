import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { REFUSALS as ADMISSION } from "../microfrontends/beds/src/features/admission/labels.ts";
import { REFUSALS as BED_ACTIONS } from "../microfrontends/beds/src/features/bed-actions/labels.ts";
import { REFUSALS as CLEANING } from "../microfrontends/housekeeping/src/features/cleaning/labels.ts";

const schema = readFileSync(new URL("../gateway/schema.graphql", import.meta.url), "utf8");

function valuesOf(name: string) {
  const body = new RegExp(`^enum ${name} \\{(.*?)^\\}`, "ms").exec(schema)?.[1];
  if (!body) throw new Error(`The gateway has no enum ${name}`);
  return body.replaceAll(/""".*?"""/gs, "").trim().split(/\s+/).sort();
}

/** The apps know the gateway only by its contract, so a new refusal there does not break their build. */
for (const { screen, texts, enums } of [
  { screen: "admission", texts: ADMISSION, enums: ["RefusalReason"] },
  { screen: "bed actions", texts: BED_ACTIONS, enums: ["CleaningRefusal", "BedChangeRefusal", "DischargeRefusal"] },
  { screen: "cleaning", texts: CLEANING, enums: ["CleaningRefusal"] },
]) {
  test(`every refusal of the gateway has a text: ${screen}`, () => {
    expect(Object.keys(texts).sort()).toEqual([...new Set(enums.flatMap(valuesOf))].sort());
  });
}
