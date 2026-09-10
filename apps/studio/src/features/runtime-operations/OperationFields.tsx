import { useState } from "react";
import { fieldLabels, resolveSchema } from "./contracts";
import type { Catalog, Operation, Schema } from "./contracts";

export function OperationFields({
  operation,
  catalog,
}: {
  operation: Operation;
  catalog: Catalog;
}) {
  const [rawBody, setRawBody] = useState(false);
  const body = resolveSchema(operation.body, catalog);
  return (
    <div className="runtime-operations__fields">
      {(operation.parameters || [])
        .filter((parameter) => ["path", "query"].includes(parameter.in))
        .map((parameter) => (
          <Field
            key={`${parameter.in}.${parameter.name}`}
            name={`${parameter.in}.${parameter.name}`}
            label={parameter.name}
            schema={resolveSchema(parameter.schema, catalog)}
            required={parameter.required}
          />
        ))}
      {operation.body && (
        <label className="runtime-operations__input-mode">
          <input
            type="checkbox"
            checked={rawBody}
            onChange={(event) => setRawBody(event.target.checked)}
          />
          Nhập nội dung nâng cao bằng JSON
        </label>
      )}
      {rawBody ? (
        <label className="runtime-operations__field">
          <span>Nội dung yêu cầu JSON</span>
          <textarea
            name="raw-body"
            aria-label="Nội dung yêu cầu JSON"
            aria-describedby="runtime-operations-json-help"
            rows={12}
            required
            spellCheck={false}
            placeholder="{}"
          />
          <small id="runtime-operations-json-help">
            Dùng để gửi cấu trúc lồng nhau, chuỗi rỗng hoặc giá trị null. Người duyệt luôn được
            backend xác định từ tài khoản đăng nhập.
          </small>
        </label>
      ) : (
        Object.entries(body.properties || {})
          .filter(([name]) => name !== "actor")
          .map(([name, schema]) => (
            <Field
              key={name}
              name={`body.${name}`}
              label={name}
              schema={resolveSchema(schema, catalog)}
              required={body.required?.includes(name)}
            />
          ))
      )}
      {operation.body && (
        <details className="runtime-operations__schema">
          <summary>Cấu trúc dữ liệu của thao tác</summary>
          <pre>{JSON.stringify(body, null, 2)}</pre>
        </details>
      )}
      {!operation.parameters?.length && !Object.keys(body.properties || {}).length && (
        <p>Thao tác này không cần nhập thêm thông tin.</p>
      )}
    </div>
  );
}

function Field({
  name,
  label,
  schema,
  required,
}: {
  name: string;
  label: string;
  schema: Schema;
  required?: boolean;
}) {
  const title = fieldLabels[label] || schema.title || label;
  const defaultValue =
    schema.default === undefined
      ? ""
      : typeof schema.default === "object"
        ? JSON.stringify(schema.default, null, 2)
        : String(schema.default);
  const common = { name, required, defaultValue, "aria-label": title };
  let input;
  if (schema.enum)
    input = (
      <select {...common}>
        <option value="">Chọn một giá trị</option>
        {schema.enum.map((value) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
      </select>
    );
  else if (schema.type === "boolean")
    input = (
      <select {...common}>
        <option value="">Theo cấu hình mặc định</option>
        <option value="true">Có</option>
        <option value="false">Không</option>
      </select>
    );
  else if (schema.type === "number" || schema.type === "integer")
    input = (
      <input
        {...common}
        type="number"
        min={schema.minimum}
        max={schema.maximum}
        step={schema.type === "integer" ? 1 : "any"}
      />
    );
  else if (schema.type === "array" || schema.type === "object")
    input = (
      <textarea
        {...common}
        rows={5}
        spellCheck={false}
        placeholder={schema.type === "array" ? "[]" : "{}"}
      />
    );
  else
    input = (
      <textarea
        {...common}
        rows={label.includes("text") ? 6 : 2}
        minLength={schema.minLength}
        maxLength={schema.maxLength}
      />
    );
  return (
    <label className="runtime-operations__field">
      <span>
        {title}
        {required && " *"}
      </span>
      {input}
      {(schema.type === "array" || schema.type === "object") && (
        <small>Nhập dữ liệu JSON theo hợp đồng AI.</small>
      )}
    </label>
  );
}

export function readOperationBody(form: HTMLFormElement, operation: Operation, catalog: Catalog) {
  const values = new FormData(form);
  const bodySchema = resolveSchema(operation.body, catalog);
  const parameters: Record<string, string> = {},
    query: Record<string, string> = {},
    body: Record<string, unknown> = {};
  for (const [key, value] of values.entries()) {
    if (typeof value !== "string" || !value.trim()) continue;
    const [location, name] = key.split(".", 2);
    if (location === "path") parameters[name] = value.trim();
    else if (location === "query") query[name] = value.trim();
    else if (location === "body") {
      const schema = resolveSchema(bodySchema.properties?.[name], catalog);
      if (["array", "object", "boolean", "number", "integer"].includes(schema.type || "")) {
        try {
          body[name] = JSON.parse(value);
        } catch {
          throw new Error(`${fieldLabels[name] || name}: dữ liệu chưa đúng định dạng.`);
        }
      } else body[name] = value;
    }
  }
  const rawBody = values.get("raw-body");
  if (typeof rawBody === "string" && rawBody.trim()) {
    try {
      const parsed = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
      return { parameters, query, body: parsed as Record<string, unknown> };
    } catch {
      throw new Error("Nội dung nâng cao phải là một đối tượng JSON hợp lệ.");
    }
  }
  return { parameters, query, ...(operation.body ? { body } : {}) };
}
