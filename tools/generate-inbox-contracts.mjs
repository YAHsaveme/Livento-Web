import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { format, resolveConfig } from "prettier";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaPath = path.join(root, "packages/contracts/schemas/notifications.openapi.json");
const outputPath = path.join(root, "packages/contracts/src/notifications.ts");
const input = readFileSync(schemaPath, "utf8");
const spec = JSON.parse(input);
function tsType(schema) {
  if (schema.$ref) {
    if (!/^#\/components\/schemas\/[A-Za-z][A-Za-z0-9]*$/.test(schema.$ref))
      throw Error("Unsupported contract reference");
    return schema.$ref.split("/").at(-1);
  }
  if (schema.enum) return schema.enum.map((value) => JSON.stringify(value)).join(" | ");
  if (Array.isArray(schema.type))
    return schema.type.map((type) => tsType({ ...schema, type })).join(" | ");
  if (schema.type === "string") return "string";
  if (schema.type === "integer" || schema.type === "number") return "number";
  if (schema.type === "null") return "null";
  if (schema.type === "boolean") return "boolean";
  if (schema.type === "array") return `Array<${tsType(schema.items)}>`;
  throw Error("Unsupported inbox schema type");
}
let output = `// Generated from API docs/openapi/notifications.openapi.json. Do not edit.\n// Source SHA256: ${createHash("sha256").update(input).digest("hex")}\n`;
for (const [name, schema] of Object.entries(spec.components.schemas)) {
  if (schema.type !== "object" || schema.additionalProperties !== false)
    throw Error("Inbox contract requires closed object schemas");
  output += `export interface ${name} {\n`;
  for (const [field, value] of Object.entries(schema.properties))
    output += `  ${JSON.stringify(field)}${schema.required.includes(field) ? "" : "?"}: ${tsType(value)};\n`;
  output += "}\n";
}
output = await format(output, { ...(await resolveConfig(outputPath)), parser: "typescript" });
if (process.argv.includes("--check")) {
  if (readFileSync(outputPath, "utf8") !== output)
    throw Error("Generated inbox DTOs drifted from the mirrored API OpenAPI contract");
  console.log("PASS generated inbox DTOs match canonical OpenAPI mirror");
} else {
  writeFileSync(outputPath, output);
  console.log("Generated inbox DTOs");
}
