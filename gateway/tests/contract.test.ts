import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import {
  type GraphQLNamedType,
  isEnumType,
  isInputObjectType,
  isIntrospectionType,
  isObjectType,
  isSpecifiedScalarType,
  printSchema,
} from "graphql";

import { schema } from "../src/schema.ts";

test("schema.graphql is current", async () => {
  const saved = await readFile(new URL("../schema.graphql", import.meta.url), "utf8");

  assert.equal(saved, `${printSchema(schema)}\n`, "Run: npm run contract");
});

/** In an answer, these say everything with the name. */
const isObvious = (name: string) => name === "id" || name === "name" || name.endsWith("Id");

function withoutDescription(type: GraphQLNamedType): string[] {
  const parts: [string, { description?: string | null | undefined }][] = [["", type]];
  if (isEnumType(type)) parts.push(...type.getValues().map((value) => [value.name, value] as [string, typeof value]));
  if (isInputObjectType(type)) parts.push(...Object.entries(type.getFields()));
  if (isObjectType(type)) {
    for (const field of Object.values(type.getFields())) {
      if (!isObvious(field.name)) parts.push([field.name, field]);
      // An "input" is described by its type.
      for (const arg of field.args) if (arg.name !== "input") parts.push([`${field.name}(${arg.name})`, arg]);
    }
  }
  return parts.filter(([, part]) => !part.description).map(([name]) => `${type.name}.${name}`);
}

test("the schema explains itself", () => {
  const types = Object.values(schema.getTypeMap()).filter(
    (type) => !isIntrospectionType(type) && !isSpecifiedScalarType(type),
  );

  assert.deepEqual(types.flatMap(withoutDescription), []);
});
