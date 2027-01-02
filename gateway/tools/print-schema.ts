/** Prints the contract of the gateway. "npm run contract" saves it in schema.graphql. */

import { printSchema } from "graphql";

import { schema } from "../src/schema.ts";

console.log(printSchema(schema));
