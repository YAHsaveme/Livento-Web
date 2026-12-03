// Synthetic Admin V2 fixtures only. No live API, account, or customer data.
const foundationSpecs = require("./platform-admin-foundation.json");
const business = require("../../tests/fixtures/platform-admin-business.golden.json");
const available = (value) => ({
  availability: "available",
  value,
  reason: "recorded_source_value",
});
const missing = (availability = "unknown") => ({
  availability,
  value: null,
  reason: "producer_unavailable",
});
const rate = (numerator, denominator) => ({
  availability: denominator ? "available" : "unknown",
  value: denominator ? (100 * numerator) / denominator : null,
  reason: denominator ? "recorded_source_value" : "no_eligible_denominator",
  numerator,
  denominator,
});
const id = (value) => `71000000-0000-4000-8000-${String(value).padStart(12, "0")}`;
const longName = "Khách hàng thử nghiệm Nguyễn Thị Ánh Hồng – Cửa hàng bán lẻ miền Trung ".repeat(
  3,
);
const maskedEmail = "f***@e***.test";
const maskedPhone = "+84***67";
const prohibited = {
  raw_comments: "PROHIBITED_RAW_COMMENT",
  buyer_email: "PROHIBITED_BUYER_PII",
  provider_payload: "PROHIBITED_PROVIDER_PAYLOAD",
  source_ip: "PROHIBITED_RAW_IP",
  access_token: "PROHIBITED_CREDENTIAL",
};
const unk = (reason) => ({ availability: "unknown", reason, value: null });
const usd = (value) => ({ availability: "available", reason: "recorded_source_value", value });
const noQty = {
  events: 0,
  input_tokens: null,
  output_tokens: null,
  characters: null,
  audio_ms: null,
  seconds: null,
};
const kind = (m, q, src) => ({ ...m, quantities: { ...noQty, ...q }, usage_source: src });
function sessionCosts({ from, to, limit, offset }, scenario) {
  const none = scenario === "measured-zero" || scenario === "empty";
  const unmeasured = scenario === "unknown" || scenario === "unsupported";
  const livekit = unk("livekit_usd_not_measured");
  const all = none
    ? []
    : [
        {
          tenant_id: id(2),
          stream_session_id: id(31),
          started_at: new Date((Date.parse(from) + Date.parse(to)) / 2).toISOString(),
          live_seconds: { availability: "available", reason: "recorded_source_value", value: 1860 },
          kinds: {
            LLM: unmeasured
              ? kind(unk("no_cost_evidence"), {}, null)
              : kind(
                  usd(0.4821),
                  { events: 42, input_tokens: 182000, output_tokens: 24100 },
                  "provider",
                ),
            TTS: unmeasured
              ? kind(unk("no_cost_evidence"), {}, null)
              : kind(usd(0.3), { events: 40, characters: 21000, audio_ms: 1500000 }, "measured"),
            AVATAR: unmeasured
              ? kind(unk("no_cost_evidence"), {}, null)
              : kind(usd(1.55), { events: 1, seconds: 1860 }, "measured"),
            LIVEKIT: kind(livekit, { events: 1, seconds: 1860 }, "measured"),
          },
          total_usd: unmeasured
            ? unk("kinds_missing")
            : { availability: "partial", reason: "kinds_missing", value: null },
          known_usd: unmeasured ? null : 2.3321,
          per_live_minute_usd: unk("total_cost_incomplete"),
          missing_kinds: unmeasured ? ["LLM", "TTS", "AVATAR", "LIVEKIT"] : ["LIVEKIT"],
        },
        {
          tenant_id: id(3),
          stream_session_id: id(32),
          started_at: from,
          live_seconds: unk("session_not_ended"),
          kinds: {
            LLM: kind(
              unk("rate_not_configured"),
              { events: 12, input_tokens: 50400, output_tokens: 6200 },
              "provider",
            ),
            TTS: kind(unk("rate_not_configured"), { events: 11, characters: 7300 }, "measured"),
            AVATAR: kind(unk("no_cost_evidence"), {}, null),
            LIVEKIT: kind(livekit, {}, null),
          },
          total_usd: unk("kinds_missing"),
          known_usd: null,
          per_live_minute_usd: unk("live_seconds_zero"),
          missing_kinds: ["LLM", "TTS", "AVATAR", "LIVEKIT"],
        },
      ];
  const sessions = all.slice(offset, offset + limit);
  const known = sessions.reduce((sum, row) => sum + (row.known_usd ?? 0), 0);
  return {
    window: { from, to },
    rates_version: unmeasured ? null : "mau-2026-10",
    currency: "USD",
    summary: {
      sessions: sessions.length,
      total_usd: unk("sessions_incomplete"),
      known_usd: sessions.some((row) => row.known_usd !== null) ? known : null,
      per_live_minute_usd: unk("page_incomplete"),
      by_kind: {
        LLM: unk("page_incomplete"),
        TTS: unk("page_incomplete"),
        AVATAR: unk("page_incomplete"),
        LIVEKIT: livekit,
      },
      margin: unk("plan_price_basis_not_configured"),
    },
    sessions,
    total: all.length,
    limit,
    offset,
    next_offset: offset + limit < all.length ? offset + limit : null,
    observed_at: to,
  };
}
function tenantCosts({ from, to, limit, offset }, scenario) {
  const none = scenario === "measured-zero" || scenario === "empty";
  const noFx = scenario === "unknown" || scenario === "unsupported";
  const partial = { availability: "partial", reason: "kinds_missing", value: null };
  const avatar = (minutes, cost, revenue, margin) => ({
    minutes,
    usd: cost === null ? unk("no_cost_evidence") : usd(cost),
    known_usd: cost,
    vnd:
      cost === null
        ? unk("avatar_usd_unknown")
        : noFx
          ? unk("fx_rate_not_configured")
          : usd(Math.round(cost * 27500)),
    revenue_vnd: revenue,
    margin_pct:
      cost === null
        ? unk("avatar_vnd_unknown")
        : noFx
          ? unk("avatar_vnd_unknown")
          : revenue <= 0
            ? unk("no_paid_revenue_in_window")
            : usd(margin),
  });
  const tenant = (n, plan, a) => ({
    tenant_id: id(40 + n),
    plan_code: plan,
    sessions: 3 + n,
    live_seconds: { availability: "available", reason: "recorded_source_value", value: 3600 },
    kinds: {
      LLM: kind(unk("rate_not_configured"), { events: 3 }, "provider"),
      TTS: kind(unk("rate_not_configured"), { events: 3 }, "measured"),
      AVATAR: kind(a.usd, a.minutes === null ? {} : { events: 1, seconds: a.minutes * 60 }, null),
      LIVEKIT: kind(unk("livekit_usd_not_measured"), {}, null),
    },
    total_usd: partial,
    known_usd: a.known_usd,
    per_live_minute_usd: unk("total_cost_incomplete"),
    missing_kinds: ["LLM", "TTS", "LIVEKIT"],
    avatar: a,
  });
  const a1 = avatar(31, 5.89, 399000, 59.4);
  const a2 = avatar(120, 22.8, 399000, -57.14); // negative margin
  const a3 = avatar(null, null, 0, 0);
  const all = none ? [] : [tenant(1, "pro", a1), tenant(2, "pro", a2), tenant(3, null, a3)];
  return {
    window: { from, to },
    rates_version: noFx ? null : "mau-2026-10",
    currency: "USD",
    plan_source: "latest_paid_plan_order_before_window_end",
    fx: noFx
      ? { usd_vnd: null, status: "not_configured" }
      : { usd_vnd: 27500, status: "configured" },
    summary: {
      sessions: all.length,
      total_usd: unk("tenants_incomplete"),
      known_usd: none || noFx ? null : 28.69,
      per_live_minute_usd: unk("not_computed_for_tenant_aggregate"),
      by_kind: {
        LLM: unk("tenants_incomplete"),
        TTS: unk("tenants_incomplete"),
        AVATAR: unk("tenants_incomplete"),
        LIVEKIT: unk("livekit_usd_not_measured"),
      },
      margin: unk("plan_price_basis_not_configured"),
    },
    by_plan: none
      ? []
      : [
          {
            plan_code: "none",
            tenants: 1,
            sessions: 4,
            total_usd: unk("kinds_missing"),
            known_usd: null,
            avatar: avatar(null, null, 0, 0),
          },
          {
            plan_code: "pro",
            tenants: 2,
            sessions: 9,
            total_usd: partial,
            known_usd: 28.69,
            avatar: avatar(151, 28.69, 798000, 1.13),
          },
        ],
    tenants: all.slice(offset, offset + limit),
    total: all.length,
    truncated: false,
    limit,
    offset,
    next_offset: offset + limit < all.length ? offset + limit : null,
    observed_at: to,
  };
}
const endpoints = [
  "dashboard",
  "overview",
  "revenue",
  "revenue/orders",
  "revenue/plans",
  "media-orders",
  "plans",
  "audit/rows",
  "costs/sessions",
  "costs/tenants",
  "users",
  "merchants",
  "feedback/summary",
  "feedback",
  "survey-contacts",
  "analytics/web",
  "analytics/studio",
  "analytics/realtime",
  "analytics/geography",
  "data-quality",
  "operations/communications",
  "audit-security",
  "avatars",
  "live-sessions",
  "tts-endpoint",
  "support-cases",
  "support-cases/summary",
  "support-cases/71000000-0000-4000-8000-000000000001",
  "support-cases/71000000-0000-4000-8000-000000000001/history",
];

function fixtureResponse(url, scenario = "measured", count = 7) {
  const parsed = new URL(url, "http://127.0.0.1");
  const endpoint = parsed.pathname.replace(/^\/api\/v1\/platform-admin\//, "");
  if (!endpoints.includes(endpoint)) throw new Error(`UNMATCHED_FIXTURE_ROUTE: ${parsed.pathname}`);
  const params = parsed.searchParams;
  const from = params.get("from") || "2026-10-01T00:00:00.000Z";
  const to = params.get("to") || "2026-10-08T00:00:00.000Z";
  const window = { from, to };
  const bucket = params.get("bucket") || "day";
  const limit = Number(params.get("limit") || 25);
  const offset = Number(params.get("offset") || 0);
  const paged = { limit, offset };
  if (endpoint === "tts-endpoint")
    return {
      base_url: "http://203.0.113.9:52226",
      source: scenario === "empty" || scenario === "measured-zero" ? "env" : "override",
      env_base_url: "http://203.0.113.1:8000",
      updated_by: scenario === "empty" || scenario === "measured-zero" ? null : "operator",
      updated_at:
        scenario === "empty" || scenario === "measured-zero" ? null : "2026-10-08T01:00:00.000Z",
      reachable: true,
    };
  if (endpoint === "live-sessions")
    return {
      sessions:
        scenario === "empty" || scenario === "measured-zero"
          ? []
          : [
              {
                id: "b0000000-0000-4000-8000-000000000001",
                tenant_id: "c0000000-0000-4000-8000-000000000001",
                title: "Live thử nghiệm",
                status: "live",
                created_at: "2026-10-08T01:00:00.000Z",
                updated_at: "2026-10-08T01:05:00.000Z",
              },
            ],
    };
  if (endpoint === "avatars") {
    const at = "2026-10-20T03:00:00.000Z";
    const empty = scenario === "empty" || scenario === "measured-zero";
    const avatarStatus = ["active", "hidden", "retired"].includes(params.get("status"))
      ? params.get("status")
      : "active";
    return {
      avatars: empty
        ? []
        : [
            {
              id: "a0000000-0000-4000-8000-000000000001",
              slug: "nhat-anh",
              display_name: "Nhật Anh",
              gender: "male",
              language: "vi",
              thumbnail_url: null,
              kind: "lemonslice_agent",
              provider_ref: "agent_0123456789abcdef",
              suggested_voice_id: null,
              sample_line: "Xin chào cả nhà",
              tier: "standard",
              status: avatarStatus,
              sort_order: 10,
              min_plan_code: null,
              created_at: at,
              updated_at: at,
            },
          ],
    };
  }
  // Synthetic metadata matching M4 OpenAPI; no source message/contact store.
  if (endpoint.startsWith("support-cases")) {
    const at = "2026-10-01T20:30:00Z";
    const status = params.get("status") || "new";
    const priority = params.get("priority") || "normal";
    const item = {
      id: id(1),
      requester_id: id(2),
      tenant_id: null,
      category: "support",
      status,
      priority,
      assignee: null,
      version: 1,
      created_at: at,
      updated_at: at,
      resolved_at: null,
    };
    const empty = scenario === "empty" || scenario === "measured-zero";
    if (endpoint === "support-cases/summary")
      return {
        availability: "available",
        total: empty ? 0 : 1,
        new: 0,
        open: 0,
        pending: 0,
        resolved: 0,
        closed: 0,
        [status]: empty ? 0 : 1,
      };
    if (endpoint === "support-cases")
      return { availability: "available", ...paged, items: empty || offset ? [] : [item] };
    if (endpoint.endsWith("/history"))
      return {
        availability: "available",
        ...paged,
        items:
          empty || offset
            ? []
            : [
                {
                  case_id: id(1),
                  version: 1,
                  kind: "create",
                  operator_subject: id(3),
                  status: "new",
                  priority: "normal",
                  resolution_code: "",
                  created_at: at,
                },
              ],
      };
    if (endpoint.endsWith("/commands"))
      throw new Error("COMMAND_FIXTURE_REQUIRES_EXPLICIT_HANDLER");
    const { tenant_id, assignee, ...detail } = item;
    return {
      ...detail,
      title: "Hỗ trợ thử nghiệm",
      summary: "Thông tin đã che",
      internal_context: "",
      resolution_code: "",
      resolution_summary: "",
    };
  }
  const zero = scenario === "measured-zero" || scenario === "empty";
  const n = zero ? 0 : count;
  const observation = { bucket, observed_at: to, time_zone: "Asia/Ho_Chi_Minh" };
  const value = (v) =>
    ["unknown", "unsupported"].includes(scenario) ? missing(scenario) : available(v);
  const subscription = {
    tenant_id: id(2),
    plan_id: id(3),
    plan_code: "synthetic",
    plan_name: "Gói thử nghiệm bán lẻ",
    status: "active",
    current_period_start: from,
    current_period_end: to,
  };
  const customer = {
    id: id(offset + 1),
    name: longName,
    email_masked: maskedEmail,
    active: params.get("state") !== "inactive",
    signup_at: from,
    phone_masked: maskedPhone,
    phone_verified_at: from,
    email_consent: "opted_in",
    phone_consent: "opted_in",
    consent_updated_at: from,
    last_paid_at: from,
    workspaces: [
      { id: id(2), name: longName, role: "owner", joined_at: from, subscriptions: [subscription] },
    ],
    workspaces_has_more: false,
    subscriptions_has_more: false,
    last_activity: {
      availability: "available",
      value: null,
      reason: "no_product_activity_in_window",
    },
    auth_provider: { availability: "unsupported", reason: "no_safe_auth_provider_producer" },
    ...prohibited,
  };
  const funnel = {
    id: "signup_to_first_paid_30d",
    availability: "available",
    reason:
      "recorded_signup_to_first_valid_payment_mature_user_cohort_not_marketing_or_trial_conversion",
    window,
    ...observation,
    identity: "canonical_user_id_not_website_session_or_workspace",
    conversion_window_seconds: 2592000,
    followup_policy: "only_signups_with_complete_30_day_followup_before_window_end_in_denominator",
    steps: [
      { id: "signup", count: n, conversion_rate: rate(n, n) },
      { id: "first_paid", count: 0, conversion_rate: rate(0, n) },
    ],
    overall_conversion: rate(0, n),
    drop_off_count: available(n),
    drop_off_rate: rate(n, n),
    largest_drop_off: n
      ? { from_step: "signup", to_step: "first_paid", count: n, rate: rate(n, n) }
      : null,
    maturing_signups: available(0),
    p50_time_to_convert_seconds: missing(),
    series: [],
  };
  const surface = (surface) => ({
    bucket,
    summary: {
      surface,
      from,
      to,
      now: scenario === "stale" ? "2020-01-01T00:00:00.000Z" : to,
      users: value(n),
      sessions: value(n * 2),
      sessions_per_user: zero ? missing() : value(2),
      average_engaged_seconds: zero ? missing() : value(74),
      active_now: missing("unsupported"),
      active_30m: value(n),
      dau: value(n),
      wau: value(n),
      mau: missing(),
      top_routes: {
        availability: "available",
        items: zero ? [] : [{ key: surface === "website" ? "/" : "/studio", events: n }],
      },
      top_features: { availability: "unsupported", items: null, reason: "not_applicable" },
      retention_d7: {
        availability: "unknown",
        cohort_users: null,
        returning_users: null,
        rate: null,
        reason: "history_unavailable",
      },
    },
    series: {
      availability: "available",
      bucket,
      points: zero ? [] : [{ timestamp: from, users: n, sessions: n * 2, events: n * 3 }],
    },
  });
  const geo = (surface) => ({
    surface,
    from,
    to,
    availability: "available",
    coverage_scope: "observed_consented_events",
    history_availability: "available",
    total_events: 100,
    covered_events: 5,
    unknown_events: 95,
    region_coverage_percent: available(5),
    regions: [
      {
        country_code: "VN",
        region_code: "VN-DN",
        region_name: "Khu vực Đà Nẵng gần đúng",
        accuracy_class: "coarse_region",
        events: 5,
      },
    ],
  });
  const quality = (surface) => ({
    surface,
    from,
    to,
    coverage_scope: "observed_events",
    latest_ingested_event_at: { availability: "available", value: to },
    latest_occurred_event_at: { availability: "available", value: to },
    source_freshness_seconds: available(0),
    average_ingestion_lag_seconds: available(2),
    heartbeat_producer_available: available(1),
    region_coverage_percent: available(5),
    consented_event_coverage: missing("unsupported"),
    duplicate_events: missing("unsupported"),
    rejected_events: missing("unsupported"),
  });
  const cases = {
    dashboard: () => {
      const fixture = structuredClone(business);
      fixture.window = window;
      fixture.generated_at = scenario === "stale" ? "2020-01-01T00:00:00.000Z" : to;
      fixture.measurement_scope = "local";
      fixture.metrics.find((metric) => metric.id === "live_sessions_now").value = n;
      fixture.merchants = { ...fixture.merchants, ...paged };
      return fixture;
    },
    overview: () => ({
      window,
      ...observation,
      registered_users: n,
      new_users: n,
      total_workspaces: n,
      new_workspaces: n,
      active_users: n,
      inactive_users: 0,
      customers_with_workspace: n,
      customers_with_phone: n,
      survey_email_eligible: n,
      survey_phone_eligible: n,
      signup_series: zero ? [] : [{ at: from, users: n }],
      account_state_semantics:
        "current_account_flags_not_product_activity_or_historical_account_state",
      signup_payment_funnel: funnel,
      live_sessions_now: {
        availability: "available",
        reason: "business_status_snapshot_not_provider_health",
        value: 3,
      },
    }),
    revenue: () => ({
      window,
      ...observation,
      ...paged,
      transactions: n,
      paid_count: n,
      pending: 0,
      failed: 0,
      cancelled: 0,
      expired: 0,
      paid_revenue_vnd: value(n * 100000),
      aov_vnd: n ? value(100000) : missing(),
      mrr: missing(),
      arr: missing(),
      refunds: missing(),
      payment_success_rate: rate(n, n),
      first_time_payers: available(n),
      series: zero ? [] : [{ at: from, paid_count: n, revenue_vnd: n * 100000 }],
      by_plan: zero
        ? []
        : [{ id: "Gói bán lẻ thử nghiệm", paid_count: n, revenue_vnd: n * 100000 }],
      by_merchant: zero ? [] : [{ id: id(2), paid_count: n, revenue_vnd: n * 100000 }],
      previous_period: {
        window: {
          from: new Date(Date.parse(from) - (Date.parse(to) - Date.parse(from))).toISOString(),
          to: from,
        },
        paid_revenue_vnd: available(0),
        delta_vnd: available(n * 100000),
        delta_percent: missing(),
      },
      transaction_status_semantics:
        "current_recorded_status_of_orders_created_in_window_not_historical_status_or_provider_attempts",
    }),
    "revenue/orders": () => {
      const orderStatus = params.get("order_status") || "";
      const creditGrant = params.get("credit_grant") || "";
      const orderID = params.get("order_id");
      const orders = zero
        ? []
        : [
            {
              order_id: "81000000-0000-4000-8000-000000000001",
              created_at: from,
              paid_at: from,
              status: orderStatus || "paid",
              amount_vnd: 990000,
              currency: "VND",
              provider: "payos",
              plan_code: "topup_60",
              product_kind: "topup",
              credit_grant_status: creditGrant || "granted",
              refund_state: null,
              refund_amount_vnd: null,
              paid_after_expiry: false,
              merchant_id: id(2),
              workspace_name: "Cửa hàng mẫu",
              customer_email_masked: "c***@e***.com",
            },
            // Rows that offer the order actions: cancel (pending), refund (paid), refund in progress, refunded.
            ...[
              ["02", "pending", null],
              ["03", "paid", null],
              ["04", "paid", "pending"],
              ["05", "paid", "refunded"],
            ].map(([n, status, refund]) => ({
              order_id: `81000000-0000-4000-8000-0000000000${n}`,
              created_at: from,
              paid_at: status === "paid" ? from : null,
              status,
              amount_vnd: 399000,
              currency: "VND",
              provider: "payos",
              plan_code: "pro",
              product_kind: "plan",
              credit_grant_status: status === "paid" ? "granted" : "none",
              refund_state: refund,
              refund_amount_vnd: refund ? 399000 : null,
              paid_after_expiry: false,
              merchant_id: id(2),
              workspace_name: "Cửa hàng mẫu",
              customer_email_masked: "c***@e***.com",
            })),
          ].filter(
            (item) =>
              (!orderID || item.order_id === orderID) &&
              (!orderStatus || item.status === orderStatus) &&
              (!creditGrant || item.credit_grant_status === creditGrant),
          );
      // time_basis=paid_at: the paid cohort, newest paid first, including an order created before the window.
      if (params.get("time_basis") === "paid_at" && !zero) {
        const day = 86400000;
        const paid = orders
          .filter((item) => item.status === "paid")
          .map((item, index) => ({
            ...item,
            created_at:
              index === 0 ? new Date(Date.parse(from) - day).toISOString() : item.created_at,
            paid_at: new Date(Date.parse(from) + (index + 1) * 3600000).toISOString(),
          }))
          .sort((a, b) => Date.parse(b.paid_at) - Date.parse(a.paid_at));
        return {
          window,
          items: paid,
          total: paid.length,
          ...paged,
          order_status: "",
          credit_grant: creditGrant,
          time_zone: "Asia/Ho_Chi_Minh",
          observed_at: to,
          time_basis: "paid_at",
        };
      }
      return {
        window,
        items: orders,
        total: orders.length,
        ...paged,
        order_status: orderStatus,
        credit_grant: creditGrant,
        time_zone: "Asia/Ho_Chi_Minh",
        observed_at: to,
        // A supporting API echoes the requested basis even when the cohort is empty.
        ...(params.get("time_basis") === "paid_at" ? { time_basis: "paid_at" } : {}),
      };
    },
    "media-orders": () => ({
      success: true,
      data: {
        orders: zero
          ? []
          : [
              {
                id: "7a000000-0000-4000-8000-000000000001",
                code: "AB12CD34",
                order_type: "photo",
                quantity: 3,
                units_charged: 3,
                unit_kind: "photo",
                status: "new",
                tenant_id: id(2),
                form: { product_name: "Kem dưỡng da" },
                created_at: from,
                updated_at: from,
              },
            ],
        limit: 25,
        offset: 0,
        has_more: false,
      },
    }),
    "revenue/plans": () => {
      const row = (plan_code, product_kind, paid) => ({
        plan_code,
        product_kind,
        paid_count: paid,
        total_vnd: paid * 399000,
        refunded_count: 0,
        refunded_vnd: 0,
        net_vnd: paid * 399000,
        photo_units_sold: paid * 10,
        video_units_sold: 0,
      });
      return {
        window,
        time_zone: "Asia/Ho_Chi_Minh",
        plan_code: "",
        product_kind: "",
        items: zero ? [] : [row("photo_10", "plan", 2)],
        totals: row("*", "*", zero ? 0 : 2),
        units_used: { photo_units: 0, video_units: 0 },
        observed_at: to,
      };
    },
    "costs/sessions": () => sessionCosts({ from, to, limit, offset }, scenario),
    "costs/tenants": () => tenantCosts({ from, to, limit, offset }, scenario),
    users: () => ({ ...paged, total: zero ? 0 : 26, items: zero ? [] : [customer] }),
    merchants: () => ({
      ...paged,
      total: zero ? 0 : 26,
      items: zero ? [] : [{ id: id(offset + 2), name: longName, created_at: from, customers: n }],
    }),
    "feedback/summary": () => ({
      window,
      bucket,
      availability: scenario === "unknown" ? "unknown" : "available",
      submissions: scenario === "unknown" ? null : n,
      unique_customers: scenario === "unknown" ? null : n,
      average_rating: scenario === "unknown" || zero ? null : 4,
      rating_distribution: zero ? [] : [{ rating: 4, count: n }],
      category_distribution: zero ? [] : [{ key: "product", count: n }],
      source_distribution: zero ? [] : [{ key: "studio", count: n }],
      follow_up_allowed: scenario === "unknown" ? null : n,
      new_unresolved: scenario === "unknown" ? null : n,
      trend: zero ? [] : [{ at: from, count: n }],
    }),
    feedback: () => ({
      ...paged,
      availability: "available",
      total: zero ? 0 : 26,
      has_more: !zero && offset === 0,
      items: zero
        ? []
        : [
            {
              id: id(offset + 4),
              submitted_at: from,
              category: params.get("category") || "product",
              rating: Number(params.get("rating") || 4),
              message:
                "Ý kiến thử nghiệm: cần hướng dẫn dễ hiểu hơn khi sử dụng. ".repeat(18) +
                "<img src=x onerror=alert(1)>",
              allow_follow_up: params.get("follow_up") !== "false",
              status: "new",
              source: "studio",
              customer_id: id(1),
              customer_name: longName,
              email_masked: maskedEmail,
              phone_masked: maskedPhone,
              workspace_id: id(2),
              workspace_name: longName,
              plan_summary: [subscription],
              ...prohibited,
            },
          ],
    }),
    "survey-contacts": () => ({
      window,
      ...paged,
      availability: "available",
      channel: params.get("channel"),
      cohort: params.get("cohort"),
      evaluated_candidates: zero ? 0 : 25,
      has_more_candidates: !zero && offset === 0,
      items: zero
        ? []
        : [
            {
              user_id: id(offset + 1),
              name: longName,
              email_masked: params.get("channel") === "email" ? maskedEmail : null,
              phone_masked: params.get("channel") === "phone" ? maskedPhone : null,
              signup_at: from,
              consent_updated_at: from,
              current_subscriptions: [subscription],
              last_paid_at: from,
              ...prohibited,
            },
          ],
    }),
    "analytics/web": () => surface("website"),
    "analytics/studio": () => surface("studio"),
    "analytics/realtime": () => ({
      now: scenario === "stale" ? "2020-01-01T00:00:00.000Z" : new Date().toISOString(),
      website_active_5m: value(n),
      website_active_30m: value(n * 2),
      studio_online_2m: value(n * 3),
    }),
    "analytics/geography": () => ({ website: geo("website"), studio: geo("studio") }),
    "data-quality": () => ({
      website: quality("website"),
      studio: quality("studio"),
      contract_version: "1.0",
      observed_at: to,
      window,
      time_zone: "UTC",
      availability: "partial",
      reason: "catalog_contains_missing_or_partial_producers",
      metric_catalog: foundationSpecs.map(
        ([
          id,
          category,
          unit,
          measurement_kind,
          source,
          route,
          coverage_scope,
          availability,
          producer_gap,
          target,
          operator,
        ]) => ({
          id,
          category,
          unit,
          measurement_kind,
          source,
          source_route: `/api/v1/platform-admin/${route}`,
          coverage_scope,
          availability,
          producer_gap,
          value: null,
          reason: producer_gap,
          blocked_cards: [id],
          latest_source_event_at: missing(),
          source_freshness_seconds: missing("unsupported"),
          ...(operator ? { target, target_operator: operator } : {}),
          ...(id === "configured_provider_rate_per_minute"
            ? {
                inputs: ["lemonslice_over_cap", "llm", "gpu", "livekit"].map((provider) => ({
                  provider,
                  availability: "unknown",
                  value: null,
                  unit: "USD/minute",
                  provenance: "configured_estimate",
                  reason: "cost_input_not_configured",
                })),
              }
            : {}),
        }),
      ),
    }),
    // Aggregate-only outbox projection: no recipient, tenant/user id, payload, last_error, dedupe key, or SMTP detail.
    // Unknown/unsupported keep every count null (never numeric zero); measured-zero/empty are real measured zeros.
    "operations/communications": () => {
      const unavailable = scenario === "unknown" || scenario === "unsupported";
      const unknownAt = {
        availability: "unknown",
        reason: "outbox_projection_unavailable",
        value: null,
      };
      const outbox = (pending, sending, sent, dead, cancelled) => ({
        pending,
        sending,
        sent,
        dead,
        cancelled,
        oldest_pending_at: unavailable
          ? unknownAt
          : { availability: "available", value: pending ? "2026-10-07T01:15:00Z" : null },
        oldest_dead_at: unavailable
          ? unknownAt
          : { availability: "available", value: dead ? "2026-10-06T08:30:00Z" : null },
      });
      return {
        contract_version: "1.0",
        observed_at: to,
        window,
        time_zone: "Asia/Ho_Chi_Minh",
        email_outbox: unavailable
          ? outbox(null, null, null, null, null)
          : zero
            ? outbox(0, 0, 0, 0, 0)
            : outbox(3, 1, 120, 2, 4),
      };
    },
    plans: () => ({
      items: zero
        ? []
        : ["free", "starter", "pro"].map((code, index) => ({
            code,
            name: `Gói ${code}`,
            description: "",
            amount_vnd: index * 199000,
            original_amount_vnd: index * 199000,
            product_kind: "plan",
            billing_period_unit: "day",
            validity_days: 30,
            live_minutes: index * 120,
            photo_units: index * 10,
            video_units: index,
            is_active: true,
            is_featured: false,
            checkout_enabled: index > 0,
            sort_order: index + 1,
            updated_at: from,
          })),
    }),
    "audit/rows": () => ({
      window: { from, to },
      items: zero
        ? []
        : Array.from({ length: Math.min(limit, 30 - offset) }, (_, index) => ({
            id: `7d000000-0000-4000-8000-${String(offset + index).padStart(12, "0")}`,
            recorded_at: new Date(Date.parse(to) - (offset + index) * 1000).toISOString(),
            subject_id: id(3),
            route: index % 2 ? "plans" : "media-orders",
            outcome: index % 2 ? "denied" : "allowed",
            event_count: 1,
            window_from: null,
            window_to: null,
            page_limit: null,
            page_offset: null,
          })),
      limit,
      offset,
      has_more: !zero && offset + limit < 30,
      next_offset: !zero && offset + limit < 30 ? offset + limit : null,
      observed_at: to,
    }),
    "audit-security": () => ({
      ...paged,
      total_events: zero ? 0 : 50,
      last_recorded_at: to,
      items: zero
        ? []
        : Array.from({ length: 25 }, (_, index) => ({
            route: `/api/v1/platform-admin/${endpoints[index % endpoints.length]}`,
            outcome: index % 2 ? "denied" : "allowed",
            events: 1,
            last_recorded_at: new Date(Date.parse(to) - index * 1000).toISOString(),
          })),
    }),
  };
  return cases[endpoint]();
}

// POST /platform-admin/orders/{id}/(cancel|refund): the answer shapes of the reports OpenAPI.
const orderCommandPath = /^orders\/([0-9a-f-]{36})\/(cancel|refund)$/;
function orderCommandResponse(endpoint, body) {
  const match = orderCommandPath.exec(endpoint);
  if (!match) return null;
  if (match[2] === "cancel") return { order_id: match[1], status: "cancelled", replayed: false };
  const part = (granted, recovered) => ({ granted, recovered, unrecovered: granted - recovered });
  return {
    order_id: match[1],
    state: "refunded",
    amount_vnd: body.amount_vnd,
    reason: body.reason,
    operator: "operator-a",
    provider_reference: body.provider_reference ?? null,
    requested_at: "2026-10-08T00:00:00.000Z",
    completed_at: "2026-10-08T00:00:01.000Z",
    partial_clawback: true,
    minutes_ms: part(3600000, 2400000),
    photo_units: part(10, 10),
    video_units: part(2, 1),
    replayed: false,
  };
}
module.exports = {
  endpoints,
  fixtureResponse,
  orderCommandResponse,
  orderCommandPath,
  maskedEmail,
  maskedPhone,
  prohibited,
};
