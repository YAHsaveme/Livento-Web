# Merchant session history and report

The Results module includes the new panel only when `VITE_SESSION_HISTORY_ENABLED=true` at build time. Default remains OFF, as the M6 brief specifies; source deployment alone does not enable it. Activation requires the user's flag approval and a rebuild, not a browser localStorage change. No new API, provider call, price or migration is needed.

The panel uses the existing M6 stream-service GET history endpoint, with bounded cursor pages, date/status filters and summary over the whole selected window. Calendar days use Asia/Ho_Chi_Minh (UTC+7), and the last selected day is included. The range is limited to366days,20rows/page. Invalid dates and windows fail locally. Repeated cursors stop pagination visibly.

Session detail uses existing state events. Display/export includes only event time and status, never raw provider reason or actor IDs. A scoped JSON report is downloaded only after the timeline loads; unknown values remain null. A 401/403 clears cached report data. Workspace change remounts the panel and aborts outstanding reads, preventing a late old-workspace response from replacing current results. The history panel has its own error boundary and remains separate from optional ClickHouse analytics failures.

Duration and credit are recorded milliseconds, shown in minutes; null is not zero. Aggregates explicitly disclose unknown session counts. Normal end rate applies only to finished sessions with terminal evidence, excluding cancellation before start. A recorded start is not proof of successful broadcast on Facebook. Viewer/order/revenue/answered-comment measures have no supported source in this contract and are disclosed as unavailable, not invented.

Tests cover Vietnamese calendar boundaries, impossible dates, maximum window, unknown vs zero and ratio formatting. Browser proof at390/1280px covers paging, dates, private JSON, stale-workspace races and permission-revocation cache clearing; it is included in the existing guided visual gate. Fake APIs only, no real tenant/email/payment/provider interaction.
