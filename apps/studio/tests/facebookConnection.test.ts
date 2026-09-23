import assert from "node:assert/strict";
import { test } from "node:test";
import { readFacebookAuthorizationEvidence } from "@livento/web-contract/platforms";
import { facebookConnectionStatus } from "../src/features/facebook/connectionStatus";
import type { PlatformOAuthConnection } from "../src/types";

const connection: PlatformOAuthConnection = {
  id: "connection-a",
  tenant_id: "tenant-a",
  platform: "facebook",
  external_account_id: "9007199254740993123",
  account_name: "Trang thử nghiệm",
  status: "active",
  created_at: "2026-09-21T15:00:00Z",
  updated_at: "2026-09-21T15:00:00Z",
};

test("Facebook requested or legacy scopes never substitute for verified evidence", () => {
  const status = facebookConnectionStatus({
    ...connection,
    metadata: { scopes: ["pages_manage_posts", "pages_show_list"] },
  });
  assert.equal(status.state, "unverified");
  assert.equal(
    readFacebookAuthorizationEvidence({
      source: "requested_scopes",
      checked_at: "2026-09-21T15:00:00Z",
      permissions: { pages_manage_posts: "granted" },
    }),
    null,
  );
});

test("Facebook declined, expired and missing permissions remain limited", () => {
  const status = facebookConnectionStatus({
    ...connection,
    metadata: {
      facebook_authorization: {
        source: "graph_user_permissions",
        checked_at: "2026-09-21T15:00:00Z",
        permissions: {
          pages_show_list: "granted",
          pages_manage_posts: "declined",
          pages_read_user_content: "expired",
        },
      },
    },
  });
  assert.equal(status.state, "limited");
  assert.match(status.message, /đọc bình luận/);
  assert.doesNotMatch(status.message, /chọn Trang/);
});

test("Facebook complete grant snapshot does not attest live eligibility", () => {
  const status = facebookConnectionStatus({
    ...connection,
    metadata: {
      facebook_authorization: {
        source: "graph_user_permissions",
        checked_at: "2026-09-21T15:00:00Z",
        permissions: Object.fromEntries(
          [
            "pages_show_list",
            "pages_read_engagement",
            "pages_read_user_content",
            "pages_manage_metadata",
            "pages_manage_posts",
          ].map((name) => [name, "granted"]),
        ),
      },
    },
  });
  assert.equal(status.state, "recorded");
  assert.match(status.message, /kiểm tra riêng/);
  assert.equal(connection.external_account_id, "9007199254740993123");
});

test("Facebook malformed evidence and expired connection fail closed", () => {
  for (const permissions of [[], null, { pages_show_list: true }, { pages_show_list: "unknown" }]) {
    assert.equal(
      readFacebookAuthorizationEvidence({
        source: "graph_user_permissions",
        checked_at: "2026-09-21T15:00:00Z",
        permissions,
      }),
      null,
    );
  }
  assert.equal(
    facebookConnectionStatus(
      { ...connection, token_expires_at: "2026-09-20T00:00:00Z" },
      Date.parse("2026-09-22T00:00:00Z"),
    ).state,
    "reconnect",
  );
  assert.equal(
    facebookConnectionStatus({ ...connection, status: "disconnected" }).state,
    "reconnect",
  );
});
