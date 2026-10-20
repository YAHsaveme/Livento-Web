import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const profile = {
  user_id: "customer-1",
  phone_e164: null,
  phone_verified_at: null,
  survey_email_consent: "unknown",
  survey_phone_consent: "opted_out",
  consent_updated_at: "2026-10-09T00:00:00Z",
  created_at: "2026-10-09T00:00:00Z",
  updated_at: "2026-10-09T00:00:00Z",
};

test("contact API pins merchant transport, exact paths, verbs and allowlisted body", async () => {
  const { createCustomerProfileApi } = await import("../src/api/customerProfile.ts");
  const calls: unknown[] = [];
  const client = createCustomerProfileApi({
    async request(path: string, options: unknown) {
      calls.push({ path, options });
      return profile;
    },
  } as never);
  assert.deepEqual(await client.readContactProfile(), profile);
  for (const consent of ["unknown", "opted_in", "opted_out"] as const) {
    const input = {
      phone_e164: null,
      survey_email_consent: consent,
      survey_phone_consent: consent,
    };
    assert.deepEqual(
      await client.updateContactProfile({
        ...input,
        email: "must-not-send",
        password_hash: "must-not-send",
        google_id: "must-not-send",
        access_token: "must-not-send",
        secret: "must-not-send",
      } as typeof input),
      profile,
    );
    assert.deepEqual(calls.at(-1), {
      path: "/customer/profile/contact",
      options: { method: "PUT", body: input },
    });
  }
  const input = {
    phone_e164: "+84912345678",
    survey_email_consent: "opted_in",
    survey_phone_consent: "unknown",
  } as const;
  await client.updateContactProfile(input);
  assert.deepEqual(calls.at(-1), {
    path: "/customer/profile/contact",
    options: { method: "PUT", body: input },
  });
  assert.deepEqual(calls[0], { path: "/customer/profile/contact", options: { method: "GET" } });
  assert.notEqual(profile.survey_email_consent, profile.survey_phone_consent);
});

test("contact types and source expose only the agreed profile contract", () => {
  const client = source("api/customerProfile.ts");
  assert.match(client, /import type \{ ApiTransport \}/);
  assert.match(client, /export type ContactConsent = "unknown" \| "opted_in" \| "opted_out"/);
  for (const field of Object.keys(profile)) assert.match(client, new RegExp(`${field}:`));
  assert.match(client, /phone_e164: string \| null/);
  assert.match(client, /phone_verified_at: string \| null/);
  for (const text of [client, source("components/CustomerContactSettings.tsx")]) {
    assert.doesNotMatch(
      text,
      /password|google_id|token|secret|credential|localStorage|sessionStorage|platform-admin|type=["']email["']|name=["']email["']/i,
    );
    assert.doesNotMatch(text, /mock:|fallbackOnError: true|console\./);
  }
});

test("settings preserve independent tri-state choices and server state, with safe load/save feedback", () => {
  const ui = source("components/CustomerContactSettings.tsx");
  assert.match(ui, /import \{ api \} from "\.\.\/api"/);
  assert.match(ui, /api\s*\.readContactProfile\(\)/);
  assert.match(ui, /api\s*\.updateContactProfile\(/);
  assert.match(ui, /useState<ContactProfile \| null>\(null\)/);
  assert.match(ui, /value="unknown">Chưa lựa chọn/);
  assert.match(ui, /value="opted_in">Đồng ý/);
  assert.match(ui, /value="opted_out">Không đồng ý/);
  assert.match(ui, /phone\.trim\(\) \|\| null/);
  assert.match(ui, /setEmailConsent\(.*survey_email_consent\)/);
  assert.match(ui, /setPhoneConsent\(.*survey_phone_consent\)/);
  assert.match(ui, /role="alert"/);
  assert.match(ui, /role="status"/);
  assert.match(ui, /disabled=\{saving\}/);
  assert.doesNotMatch(ui, /error\.message|JSON\.stringify|<pre|phone\s*\?\s*"opted/);
  const api = source("api.ts");
  assert.match(api, /ReturnType<typeof createCustomerProfileApi>/);
  assert.match(api, /createCustomerProfileApi\(this\)/);
  assert.match(source("components/WorkspacePanel.tsx"), /<CustomerContactSettings\s*\/>/);
  assert.match(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    /tests\/customerContactSettings\.test\.ts/,
  );
});
