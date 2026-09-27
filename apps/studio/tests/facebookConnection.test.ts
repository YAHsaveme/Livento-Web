import assert from "node:assert/strict";
import { test } from "node:test";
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

test("Facebook legacy metadata never substitutes for the server access decision", () => {
  const status = facebookConnectionStatus({
    ...connection,
    metadata: {
      facebook_authorization: {
        source: "graph_user_permissions",
        checked_at: "2026-09-21T15:00:00Z",
        permissions: { pages_read_user_content: "granted" },
      },
    },
  });
  assert.equal(status.state, "unverified");
  assert.match(status.message, /máy chủ/i);
});

test("Facebook development/test access is displayed truthfully when production approval is absent", () => {
  const status = facebookConnectionStatus({
    ...connection,
    facebook_comment_access: {
      mode: "DEVELOPMENT_TEST",
      allowed: true,
      development_eligible: true,
      production_approval_present: false,
      required_permissions: ["pages_read_user_content"],
    },
  });
  assert.equal(status.state, "permitted");
  assert.equal(status.mode, "DEVELOPMENT / TEST");
  assert.match(status.message, /không đồng nghĩa sẵn sàng production/i);
});

test("Facebook missing permission and production approval denial remain visible", () => {
  const status = facebookConnectionStatus({
    ...connection,
    facebook_comment_access: {
      mode: "DEVELOPMENT_TEST",
      allowed: false,
      development_eligible: false,
      production_approval_present: false,
      required_permissions: ["pages_read_user_content"],
      missing_permissions: ["pages_read_user_content"],
      blocked_reason: "required_permissions_missing",
    },
  });
  assert.equal(status.state, "limited");
  assert.match(status.message, /đọc bình luận/);

  const production = facebookConnectionStatus({
    ...connection,
    facebook_comment_access: {
      mode: "PRODUCTION",
      allowed: false,
      development_eligible: false,
      production_approval_present: false,
      required_permissions: ["pages_read_user_content"],
      blocked_reason: "production_approval_absent",
    },
  });
  assert.equal(production.mode, "PRODUCTION");
  assert.match(production.message, /không đồng nghĩa sẵn sàng production/i);
});

test("Frontend cannot turn an API denial into permission with stale or injected metadata", () => {
  const status = facebookConnectionStatus({
    ...connection,
    metadata: {
      mode: "development",
      production_approved: true,
      is_test: true,
      facebook_authorization: { permissions: { pages_read_user_content: "granted" } },
    },
    facebook_comment_access: {
      mode: "DEVELOPMENT_TEST",
      allowed: false,
      development_eligible: false,
      production_approval_present: false,
      required_permissions: ["pages_read_user_content"],
      blocked_reason: "development_asset_not_permitted",
    },
  });
  assert.equal(status.state, "limited");
  assert.match(status.message, /danh sách tài sản/i);
});
