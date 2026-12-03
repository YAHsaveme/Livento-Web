import assert from "node:assert/strict";
import { test } from "node:test";
import { facebookConnectionStatus } from "../src/features/facebook/connectionStatus.ts";
import type { PlatformOAuthConnection } from "../src/types.ts";
import {
  facebookConnectionError,
  facebookTesterMessage,
} from "../src/features/facebook/connectionErrors.ts";
import { facebookDevelopmentLabel } from "../src/features/studio-actions/guidedSession.ts";
import { readFileSync } from "node:fs";
import { join } from "node:path";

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
  assert.equal(status.mode, "Đang dùng thử với Facebook");
  assert.equal(facebookDevelopmentLabel, "Đang dùng thử với Facebook");
  assert.match(status.message, /được cho phép dùng thử/);
  assert.doesNotMatch(status.message, /development|production/i);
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
  assert.equal(production.mode, "Đã kết nối");
  assert.match(production.message, /chưa được xác nhận/i);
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
  assert.match(status.message, /chưa được cho phép dùng thử/i);
});

test("Facebook tester failures give the invitation and acceptance steps", () => {
  for (const message of [
    "App not active",
    "This app is not active",
    "Feature unavailable",
    "This app isn't available",
    "not authorized",
    "app is in development mode",
    "missing tester role",
    "tester required",
    "missing role",
    "You are not a tester",
  ]) {
    assert.equal(facebookConnectionError(new Error(message)), facebookTesterMessage);
    assert.equal(
      facebookConnectionError({ code: "access_denied", message }),
      facebookTesterMessage,
    );
  }
  assert.match(facebookTesterMessage, /chấp nhận lời mời trong Facebook/);
});

test("Facebook cancellation, permissions, missing Pages and unknown errors stay Vietnamese", () => {
  assert.match(facebookConnectionError({ code: "access_denied" }), /đã hủy/);
  assert.match(facebookConnectionError("user cancelled"), /đã hủy/);
  assert.match(facebookConnectionError("missing permissions pages_show_list"), /chưa cấp đủ quyền/);
  assert.match(
    facebookConnectionError({ code: "access_denied", message: "missing permissions" }),
    /chưa cấp đủ quyền/,
  );
  for (const message of ["no Pages found", "FACEBOOK_PAGE_NOT_FOUND", "empty_pages"]) {
    assert.match(facebookConnectionError(message), /Tài khoản này chưa quản lý Trang Facebook nào/);
  }
  for (const message of [
    "VALIDATION_ERROR validation error: no eligible account found",
    "validation error: no eligible account was returned",
  ]) {
    assert.match(
      facebookConnectionError({ code: "VALIDATION_ERROR", message }),
      /chọn Trang bạn muốn dùng/,
    );
    assert.match(facebookConnectionError(message), /quyền quản lý doanh nghiệp/);
  }
  const fallback = "Chưa thể kết nối Facebook. Hãy thử lại sau ít phút.";
  for (const error of [
    new Error("Internal provider failure"),
    null,
    { message: "English server message" },
  ])
    assert.equal(facebookConnectionError(error), fallback);
});

test("connection and callback surfaces use safe messages and offer a retry", () => {
  const source = (path: string) =>
    readFileSync(join(process.cwd(), path.replace(/^\.\.\//, "")), "utf8");
  const callback = source("../src/site/platform/PlatformOAuthCallbackPage.tsx");
  assert.match(
    callback,
    /facebookConnectionError\(\{ code: oauthError, message: errorDescription \}\)/,
  );
  assert.match(callback, /facebookConnectionError\(error\)/);
  assert.match(callback, /result.connections.length === 0/);
  assert.match(callback, /Thử lại\s*<\/a>/);
  assert.doesNotMatch(callback, /finishError\(errorDescription/);
  assert.match(
    source("../src/features/studio-actions/platforms.ts"),
    /throw new Error\(facebookConnectionError\(error\)\)/,
  );
  assert.match(source("../src/components/ActionToast.tsx"), /onClick=\{onRetry\}>\s*Thử lại/);
  assert.match(
    source("../src/App.tsx"),
    /onRetry=\{\s*toastError && toast\.startsWith\("Mở trang kết nối Facebook"\)/,
  );
});
