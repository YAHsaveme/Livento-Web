import assert from "node:assert/strict";
import { test } from "node:test";
import {
  channelIsReady,
  channelStepHidden,
  initialStep,
  isScriptAuthorable,
  type StepInput,
} from "../src/features/studio-actions/guidedStep.ts";
import { isMerchantScriptApproved } from "../src/features/studio-actions/merchantPreparationReadiness.ts";
import type { MerchantPreparation, StreamSession } from "../src/types.ts";

const stream = (status: string, extra: object = {}) =>
  ({
    id: "s",
    tenant_id: "t",
    platform: "facebook",
    platform_connection_id: "c",
    status,
    cast: [{ ai_host_id: "h", position: 0 }],
    ...extra,
  }) as unknown as StreamSession;
const input = (status: string, extra: Partial<StepInput> = {}): StepInput => ({
  stream: stream(status),
  scriptFirst: true,
  scriptApproved: true,
  channelReady: true,
  runtimeActive: false,
  catalogReady: false,
  ...extra,
});
const prep = (...states: string[]) =>
  ({
    id: "set",
    product_ids: states.map((_, index) => `p${index}`),
    items: Object.fromEntries(states.map((state, index) => [`p${index}`, { state }])),
  }) as unknown as MerchantPreparation;

test("script-first: a live session opens the live room", () => {
  assert.equal(initialStep(input("live")), 3);
});

test("script-first: a session without a cast starts at the host", () => {
  assert.equal(
    initialStep(input("draft", { stream: stream("draft", { cast: [], metadata: {} }) })),
    0,
  );
});

test("script-first: an unapproved script stays at the content step with no avatar", () => {
  assert.equal(initialStep(input("draft", { scriptApproved: false })), 1);
});

test("script-first Facebook: a session with no Page stays at the first step", () => {
  assert.equal(initialStep(input("draft", { channelReady: false })), 0);
});

test("script-first Facebook: no Page blocks the first step even with the script unapproved", () => {
  assert.equal(initialStep(input("draft", { channelReady: false, scriptApproved: false })), 0);
});

test("script-first TikTok: an approved script without a destination goes to the channel step", () => {
  const tiktok = stream("draft", { platform: "tiktok" });
  assert.equal(initialStep(input("draft", { stream: tiktok, channelReady: false })), 2);
});

test("the channel step is hidden for script-first Facebook only", () => {
  assert.deepEqual(
    [
      channelStepHidden(stream("draft"), true),
      channelStepHidden(stream("draft"), false),
      channelStepHidden(stream("draft", { platform: "tiktok" }), true),
    ],
    [true, false, false],
  );
});

test("script-first: approved script and channel, avatar not connected, goes to connect", () => {
  assert.equal(initialStep(input("draft")), 3);
});

test("script-first: a preparing session goes to connect even though no avatar is active", () => {
  assert.equal(initialStep(input("preparing", { runtimeActive: false, catalogReady: false })), 3);
});

test("script-first: a ready session opens the merged connect and go-live page", () => {
  assert.equal(initialStep(input("ready")), 3);
});

test("old order: a ready or live session still opens the separate launch step", () => {
  assert.deepEqual(
    [
      initialStep(input("ready", { scriptFirst: false, runtimeActive: true, catalogReady: true })),
      initialStep(input("live", { scriptFirst: false })),
    ],
    [4, 4],
  );
});

test("old order: no avatar keeps the owner at the content step", () => {
  assert.equal(initialStep(input("draft", { scriptFirst: false })), 1);
});

test("old order: avatar and bound script go on to channel", () => {
  assert.equal(
    initialStep(
      input("preparing", {
        scriptFirst: false,
        runtimeActive: true,
        catalogReady: true,
        channelReady: false,
      }),
    ),
    2,
  );
});

test("a Facebook channel is ready once a Page is chosen, in the new order only", () => {
  assert.deepEqual(
    [channelIsReady(stream("draft"), [], true), channelIsReady(stream("draft"), [], false)],
    [true, false],
  );
});

test("a destination channel needs a selected destination", () => {
  assert.equal(channelIsReady(stream("draft", { platform: "tiktok" }), [], true), false);
});

test("a script can be written until the stream ends", () => {
  assert.deepEqual([isScriptAuthorable("draft"), isScriptAuthorable("ended")], [true, false]);
});

test("a script is approved when every product is approved, with no receipt", () => {
  assert.equal(isMerchantScriptApproved(prep("APPROVED", "APPROVED")), true);
});

test("a script with one product still under review is not approved", () => {
  assert.equal(isMerchantScriptApproved(prep("APPROVED", "REVIEWABLE")), false);
});

test("no script is not approved", () => {
  assert.equal(isMerchantScriptApproved(null), false);
});

test("script-first: a ready session opens the launch step even when local state is not restored", () => {
  assert.equal(initialStep(input("ready", { scriptApproved: false, channelReady: false })), 3);
});
