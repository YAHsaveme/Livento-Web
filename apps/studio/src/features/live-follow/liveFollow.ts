import type { RealtimeEvent } from "../../types";
import {
  UNCONFIRMED_LABEL,
  commentLabel,
  normalizeReason,
  positionView,
  type CommentLabel,
  type CommentOutcomeInput,
  type FollowPosition,
  type PositionView,
} from "./liveFollowCopy.ts";

// Follows the Runtime's live_follow facts (schema_version 1) on the Studio live screen.
// It keeps no truth of its own: it applies facts, joins them by comment_key and re-reads the
// snapshot whenever it cannot prove it saw everything. Never times a comment out into
// "not answered": only a final fact does that.

export const FOLLOW_FLAG_ON = import.meta.env?.VITE_LIVENTO_LIVE_FOLLOW_ENABLED === "true";

const COALESCE_MS = 150;
const RESYNC_MIN_MS = 3_000;
const RESYNC_MAX_MS = 30_000;
const POLL_MS = 8_000;
const DISABLED_RECHECK_MS = 30_000;
export const STALE_AFTER_MS = 15_000;
const MAX_COMMENTS = 600;
const MAX_TURNS = 50;
const MAX_SEEN = 1_000;
const MAX_BUFFER = 500;

type FactState =
  "pending" | "deferred" | "selected" | "answered" | "skipped" | "incomplete" | "unconfirmed";

interface CommentFact {
  id: string;
  eventId?: string;
  key?: string;
  state: FactState;
  reason?: string;
  final: boolean;
  turnId?: string;
  responseKind?: string;
  memberCount?: number;
  topic?: string;
}

interface TurnFact {
  id: string;
  kind?: string;
  topic?: string;
  memberIds: string[];
  memberCount: number;
  status: "selected" | "completed" | "cancelled" | "failed";
  responseKind?: string;
  memberHash?: string;
  truncated: boolean;
  manifestVerified: boolean;
  terminalHash?: string;
  terminalCount?: number;
}

interface FollowEvent {
  type: string;
  source_event_id?: string;
  follow_sequence?: number;
  stream_epoch?: string;
  generation?: string | null;
  tenant_id?: string | null;
  business_session_id?: string | null;
  schema_version?: number;
  [field: string]: unknown;
}

export interface LiveFollowView {
  // false: feature off, not attached, or never loaded -> render nothing at all.
  visible: boolean;
  position: PositionView | null;
  stale: boolean;
  // Client time of the last proof the data is current.
  confirmedAt: number;
}

export interface LiveFollowDeps {
  fetchSnapshot: (tenantID: string, sessionID: string, signal: AbortSignal) => Promise<unknown>;
  now?: () => number;
  schedule?: (callback: () => void, ms: number) => () => void;
  isVisible?: () => boolean;
}

export interface LiveFollow {
  reset: (scope: { tenantID: string; sessionID: string } | null) => void;
  // True when the event is a live_follow fact (consumed here, keep it out of the chat feed).
  ingest: (event: RealtimeEvent) => boolean;
  resync: () => void;
  tick: () => void;
  labelFor: (key: string | undefined) => CommentLabel | null;
  getView: () => LiveFollowView;
  subscribe: (listener: () => void) => () => void;
  dispose: () => void;
}

const HIDDEN: LiveFollowView = { visible: false, position: null, stale: false, confirmedAt: 0 };

export function extractFollowEvent(event: RealtimeEvent): FollowEvent | null {
  const payload = event.payload;
  const inner =
    payload && typeof payload.event === "object" && payload.event !== null
      ? (payload.event as Record<string, unknown>)
      : payload;
  const type = inner && typeof inner.type === "string" ? inner.type : "";
  if (!type.startsWith("live_follow.")) return null;
  return inner as FollowEvent;
}

const isFinal = (fact: CommentFact) =>
  fact.state === "answered" || (fact.state === "skipped" && fact.final);

const ids = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

export function createLiveFollow(deps: LiveFollowDeps): LiveFollow {
  const now = deps.now ?? Date.now;
  const schedule =
    deps.schedule ??
    ((callback, ms) => {
      const timer = setTimeout(callback, ms);
      return () => clearTimeout(timer);
    });
  const isVisible =
    deps.isVisible ??
    (() => typeof document === "undefined" || document.visibilityState !== "hidden");

  let scope: { tenantID: string; sessionID: string } | null = null;
  let generation = 0;
  let loading = false;
  let abort: AbortController | null = null;
  let enabled = false;
  let loaded = false;
  let failures = 0;
  let lastLoadAt = -Infinity;
  let confirmedAt = 0;
  let cancelLoadTimer: (() => void) | null = null;
  let cancelNotify: (() => void) | null = null;
  let cancelPoll: (() => void) | null = null;
  let reloadAfter = false;

  let epoch: string | null = null;
  let followGeneration: string | null = null;
  let watermark = -1;
  let dropped = 0;
  let position: FollowPosition | null = null;
  let comments = new Map<string, CommentFact>();
  // Canonical-key outcomes survive Runtime attachment changes, within the same scope.
  let finalOutcomes = new Map<string, CommentFact>();
  let byKey = new Map<string, string>();
  let turns = new Map<string, TurnFact>();
  let orphanTerminals = new Map<string, FollowEvent>();
  let seen = new Set<string>();
  let buffer: FollowEvent[] = [];

  const listeners = new Set<() => void>();
  const labelCache = new Map<string, CommentLabel>();
  let view: LiveFollowView = HIDDEN;
  let viewSource = "";

  function clearState(keepFinals = false) {
    if (keepFinals) retainFinals();
    else finalOutcomes = new Map();
    epoch = null;
    followGeneration = null;
    watermark = -1;
    dropped = 0;
    position = null;
    comments = new Map();
    byKey = new Map();
    turns = new Map();
    orphanTerminals = new Map();
    seen = new Set();
    buffer = [];
    labelCache.clear();
    viewSource = "";
  }

  function retainFinals() {
    for (const fact of comments.values()) {
      if (fact.key && isFinal(fact) && finalOutcomes.get(fact.key)?.state !== "answered")
        finalOutcomes.set(fact.key, { ...fact });
    }
    trim(finalOutcomes, MAX_COMMENTS);
  }

  function notify() {
    if (cancelNotify) return;
    cancelNotify = schedule(() => {
      cancelNotify = null;
      listeners.forEach((listener) => listener());
    }, COALESCE_MS);
  }

  function computeView(): LiveFollowView {
    if (!scope || !enabled || !loaded) return HIDDEN;
    const stale = now() - confirmedAt > STALE_AFTER_MS;
    const next = positionView(position);
    // Rebuild only when something shown changed so useSyncExternalStore stays quiet.
    const source = JSON.stringify([stale, stale ? confirmedAt : 0, position]);
    if (source === viewSource) return view;
    viewSource = source;
    view = { visible: true, position: next, stale, confirmedAt };
    return view;
  }

  function changed() {
    view = computeView();
    notify();
  }

  function clearTimers() {
    cancelLoadTimer?.();
    cancelPoll?.();
    cancelNotify?.();
    cancelLoadTimer = cancelPoll = cancelNotify = null;
  }

  // ---- loading ---------------------------------------------------------------------------

  function requestLoad(delayMs = 0) {
    if (!scope || cancelLoadTimer) return;
    const gap = Math.min(RESYNC_MIN_MS * 2 ** failures, RESYNC_MAX_MS);
    const wait = Math.max(delayMs, lastLoadAt + gap - now(), 0);
    cancelLoadTimer = schedule(() => {
      cancelLoadTimer = null;
      void load();
    }, wait);
  }

  function nextPoll(ms: number) {
    cancelPoll?.();
    cancelPoll = schedule(() => {
      cancelPoll = null;
      if (isVisible()) requestLoad();
      else nextPoll(POLL_MS);
    }, ms);
  }

  async function load() {
    if (!scope) return;
    if (loading) {
      // The read in flight may predate what asked for this one.
      reloadAfter = true;
      return;
    }
    const mine = generation;
    const current = scope;
    loading = true;
    lastLoadAt = now();
    abort = new AbortController();
    let raw: unknown;
    try {
      raw = await deps.fetchSnapshot(current.tenantID, current.sessionID, abort.signal);
    } catch {
      if (mine !== generation) return;
      loading = false;
      failures += 1;
      // A failed read never raises an error banner; the strip just ages into "Chưa cập nhật".
      nextPoll(Math.min(RESYNC_MIN_MS * 2 ** failures, RESYNC_MAX_MS));
      changed();
      return;
    }
    if (mine !== generation) return;
    loading = false;
    failures = 0;
    const snapshot = asObject(raw);
    if (!snapshot || snapshot.enabled !== true) {
      enabled = false;
      loaded = false;
      clearState(true);
      nextPoll(DISABLED_RECHECK_MS);
      changed();
      return;
    }
    applySnapshot(snapshot);
    enabled = true;
    loaded = true;
    confirmedAt = now();
    const pending = buffer;
    buffer = [];
    pending.forEach(applyEvent);
    nextPoll(POLL_MS);
    changed();
    if (reloadAfter) {
      reloadAfter = false;
      requestLoad();
    }
  }

  function applySnapshot(snapshot: Record<string, unknown>) {
    const snapEpoch = typeof snapshot.stream_epoch === "string" ? snapshot.stream_epoch : null;
    const snapMark = typeof snapshot.watermark === "number" ? snapshot.watermark : -1;
    const snapGeneration = typeof snapshot.generation === "string" ? snapshot.generation : null;
    const sameStream = epoch === snapEpoch && followGeneration === snapGeneration;
    // A snapshot older than what events already gave us says nothing new.
    if (loadedOnce() && sameStream && snapMark < watermark) return;
    if (!sameStream) {
      // New Runtime run or generation: only outcomes already final stay true for their comment.
      retainFinals();
      comments = new Map();
      byKey = new Map();
      turns = new Map();
      orphanTerminals = new Map();
      seen = new Set();
      labelCache.clear();
    }
    epoch = snapEpoch;
    followGeneration = snapGeneration;
    watermark = snapMark;
    const snapDropped = typeof snapshot.dropped_events === "number" ? snapshot.dropped_events : 0;
    const droppedMore = loadedOnce() && snapDropped > dropped;
    dropped = snapDropped;
    position = (asObject(snapshot.position) as FollowPosition | null) ?? null;

    for (const raw of Array.isArray(snapshot.turns) ? snapshot.turns : []) {
      const turn = asObject(raw);
      if (!turn || typeof turn.turn_id !== "string") continue;
      const status = String(turn.status);
      rememberTurn({
        id: turn.turn_id,
        kind: str(turn.turn_kind),
        topic: str(turn.topic_code),
        memberIds: ids(turn.member_ids),
        memberCount: typeof turn.member_count === "number" ? turn.member_count : 0,
        status:
          status === "completed" || status === "cancelled" || status === "failed"
            ? status
            : "selected",
        responseKind: str(turn.response_kind),
        memberHash: str(turn.member_ids_sha256),
        truncated: turn.member_ids_truncated === true,
        manifestVerified: false,
      });
    }
    trim(turns, MAX_TURNS);

    for (const raw of Array.isArray(snapshot.comments) ? snapshot.comments : []) {
      const row = asObject(raw);
      if (!row || typeof row.comment_id !== "string") continue;
      const fact = upsert(row.comment_id, str(row.comment_key), str(row.event_id));
      const state = String(row.state);
      if (state === "answered") {
        const turn = row.turn_id ? turns.get(String(row.turn_id)) : undefined;
        setState(fact, "unconfirmed", undefined, false, str(row.turn_id));
        if (turn) setAnswered(fact, turn);
        if (!isFinal(fact)) requestLoad();
      } else if (state === "skipped") {
        setState(
          fact,
          row.final === true ? "skipped" : "deferred",
          row.reason_code,
          row.final === true,
        );
      } else if (state === "selected") {
        setState(fact, "selected", undefined, false, str(row.turn_id));
      } else if (state === "deferred") {
        setState(fact, "deferred", row.reason_code, false);
      } else if (state === "pending") {
        setState(fact, "pending", undefined, false);
      }
    }
    for (const turn of turns.values()) reconcileTurn(turn);
    trimComments();
    if (droppedMore) requestLoad();
  }

  const loadedOnce = () => loaded;

  function trimComments() {
    for (const fact of comments.values()) {
      if (
        fact.key &&
        isFinal(fact) &&
        (fact.state === "answered" || finalOutcomes.get(fact.key)?.state !== "answered")
      )
        finalOutcomes.delete(fact.key);
    }
    while (comments.size + finalOutcomes.size > MAX_COMMENTS) {
      if (finalOutcomes.size) {
        finalOutcomes.delete(finalOutcomes.keys().next().value as string);
        continue;
      }
      const [id, fact] = comments.entries().next().value as [string, CommentFact];
      comments.delete(id);
      if (fact.key && byKey.get(fact.key) === id) byKey.delete(fact.key);
    }
  }

  // ---- facts ------------------------------------------------------------------------------

  function upsert(id: string, key?: string, eventId?: string): CommentFact {
    let fact = comments.get(id);
    if (!fact) {
      fact = { id, state: "pending", final: false };
      comments.set(id, fact);
    }
    if (eventId) fact.eventId = eventId;
    if (key) {
      fact.key = key;
      byKey.set(key, id);
    }
    return fact;
  }

  function setState(
    fact: CommentFact,
    state: FactState,
    reason?: unknown,
    final = false,
    turnId?: string,
  ) {
    // Final outcomes never move back; only a completed turn may overwrite a final skip.
    if (isFinal(fact)) return;
    fact.state = state;
    fact.reason = reason === undefined ? undefined : normalizeReason(reason);
    fact.final = final;
    if (turnId !== undefined) fact.turnId = turnId;
  }

  function provenMember(fact: CommentFact, turn: TurnFact) {
    return (
      turn.status === "completed" &&
      ((turn.kind === "qa" &&
        (turn.responseKind === "answer" || turn.responseKind === "deflection")) ||
        (turn.kind === "chitchat" && turn.responseKind === "chitchat")) &&
      turn.manifestVerified &&
      Number.isInteger(turn.memberCount) &&
      turn.memberCount >= turn.memberIds.length &&
      (turn.truncated || turn.memberCount === turn.memberIds.length) &&
      new Set(turn.memberIds).size === turn.memberIds.length &&
      (turn.terminalCount === undefined || turn.terminalCount === turn.memberCount) &&
      (!turn.terminalHash || turn.terminalHash === turn.memberHash) &&
      (turn.memberIds.includes(fact.id) || (!!fact.key && turn.memberIds.includes(fact.key)))
    );
  }

  function setAnswered(fact: CommentFact, turn: TurnFact) {
    if (fact.state === "answered") return;
    if (!provenMember(fact, turn)) return;
    fact.state = "answered";
    fact.final = true;
    fact.reason = undefined;
    fact.turnId = turn.id;
    fact.responseKind = turn.responseKind;
    fact.memberCount = turn.memberCount;
    fact.topic = turn.topic;
  }

  function reconcileTurn(turn: TurnFact) {
    for (const fact of comments.values()) {
      if (
        fact.turnId === turn.id ||
        turn.memberIds.includes(fact.id) ||
        (!!fact.key && turn.memberIds.includes(fact.key))
      )
        setAnswered(fact, turn);
    }
  }

  function rememberTurn(turn: TurnFact) {
    turns.set(turn.id, turn);
    turn.manifestVerified = !turn.memberHash || turn.truncated;
    if (turn.manifestVerified) return;
    const mine = generation;
    // Runtime ids_sha256: Python code-point sort and length-prefixed UTF-8.
    const ordered = [...turn.memberIds].sort((a, b) => {
      const left = Array.from(a, (c) => c.codePointAt(0)!);
      const right = Array.from(b, (c) => c.codePointAt(0)!);
      for (let i = 0; i < Math.min(left.length, right.length); i++) {
        if (left[i] !== right[i]) return left[i] - right[i];
      }
      return left.length - right.length;
    });
    const manifest = ordered.map((id) => `${Array.from(id).length}:${id}`).join("");
    void crypto.subtle
      .digest("SHA-256", new TextEncoder().encode(manifest))
      .then((digest) => {
        if (mine !== generation || turns.get(turn.id) !== turn) return;
        const hash = Array.from(new Uint8Array(digest), (b) =>
          b.toString(16).padStart(2, "0"),
        ).join("");
        turn.manifestVerified = hash === turn.memberHash;
        if (turn.manifestVerified) reconcileTurn(turn);
        else requestLoad();
        changed();
      })
      .catch(() => {
        if (mine === generation && turns.get(turn.id) === turn) requestLoad();
      });
  }

  function memberFacts(turn: TurnFact) {
    return turn.memberIds.map(
      (id) => [...comments.values()].find((fact) => fact.key === id) ?? upsert(id),
    );
  }

  function finishTurn(turn: TurnFact, event: FollowEvent) {
    const type = event.type;
    turn.status =
      type === "live_follow.turn.completed"
        ? "completed"
        : type === "live_follow.turn.cancelled"
          ? "cancelled"
          : "failed";
    turn.responseKind = str(event.response_kind) ?? turn.responseKind;
    turn.topic = str(event.topic_code) ?? turn.topic;
    turn.terminalHash = str(event.member_ids_sha256);
    turn.terminalCount = typeof event.member_count === "number" ? event.member_count : undefined;
    for (const fact of memberFacts(turn)) {
      if (turn.status === "completed") {
        setAnswered(fact, turn);
        if (!isFinal(fact)) {
          setState(fact, "unconfirmed", undefined, false, turn.id);
          requestLoad();
        }
      } else if (fact.state === "selected" && fact.turnId === turn.id)
        setState(fact, "incomplete", undefined, false, turn.id);
    }
  }

  function applyEvent(event: FollowEvent) {
    const eventID = typeof event.source_event_id === "string" ? event.source_event_id : "";
    if (!eventID || seen.has(eventID) || event.schema_version !== 1) return;
    const seq = event.follow_sequence;
    if (typeof seq !== "number" || !Number.isInteger(seq)) return;
    if (
      (epoch && event.stream_epoch && event.stream_epoch !== epoch) ||
      (followGeneration && event.generation && event.generation !== followGeneration)
    ) {
      requestLoad();
      return;
    }
    if (seq <= watermark) return;
    if (seq !== watermark + 1) {
      requestLoad();
      return;
    }
    seen.add(eventID);
    if (seen.size > MAX_SEEN) seen.delete(seen.values().next().value as string);
    watermark = seq;
    confirmedAt = now();

    switch (event.type) {
      case "live_follow.position.updated":
        position = (asObject(event.position) as FollowPosition | null) ?? null;
        break;
      case "live_follow.comment.cluster_assigned":
        for (const raw of Array.isArray(event.changes) ? event.changes : []) {
          const change = asObject(raw);
          if (change && typeof change.comment_id === "string")
            upsert(change.comment_id, str(change.comment_key), str(change.event_id));
        }
        for (const turn of turns.values()) reconcileTurn(turn);
        break;
      case "live_follow.cluster.turn_selected":
        selectTurn(event);
        break;
      case "live_follow.turn.completed":
      case "live_follow.turn.cancelled":
      case "live_follow.turn.failed": {
        const turn = typeof event.turn_id === "string" ? turns.get(event.turn_id) : undefined;
        if (turn) finishTurn(turn, event);
        else if (typeof event.turn_id === "string") {
          // The members are unknown yet: wait for turn_selected or the snapshot, never guess.
          orphanTerminals.set(event.turn_id, event);
          requestLoad(RESYNC_MIN_MS);
        }
        break;
      }
      case "live_follow.comment.deferred":
      case "live_follow.comment.skipped": {
        const final = event.type.endsWith("skipped") && event.final === true;
        for (const id of ids(event.comment_ids)) {
          setState(upsert(id), final ? "skipped" : "deferred", event.reason_code, final);
        }
        for (const eventId of ids(event.event_ids)) {
          const fact = [...comments.values()].find((item) => item.eventId === eventId);
          if (fact) setState(fact, final ? "skipped" : "deferred", event.reason_code, final);
        }
        break;
      }
      default:
        break;
    }
    // labelFor() compares text, so unchanged labels keep their identity and stay quiet.
    trimComments();
    changed();
  }

  function selectTurn(event: FollowEvent) {
    if (typeof event.turn_id !== "string") return;
    const previous = turns.get(event.turn_id);
    const members = ids(event.member_ids);
    const turn: TurnFact = {
      id: event.turn_id,
      kind: str(event.turn_kind),
      topic: str(event.topic_code),
      memberIds: members,
      memberCount: typeof event.member_count === "number" ? event.member_count : members.length,
      status: "selected",
      memberHash: str(event.member_ids_sha256),
      truncated: event.member_ids_truncated === true,
      manifestVerified: false,
    };
    if (previous && previous.status !== "selected") {
      turn.status = previous.status;
      turn.responseKind = previous.responseKind;
      turn.terminalHash = previous.terminalHash ?? previous.memberHash;
      turn.terminalCount = previous.terminalCount ?? previous.memberCount;
      turn.memberHash ??= turn.terminalHash;
    }
    if (event.member_ids_truncated !== true && turn.memberCount !== members.length) {
      // The frozen set does not match its own count: do not label from it.
      requestLoad();
      return;
    }
    rememberTurn(turn);
    trim(turns, MAX_TURNS);
    for (const fact of memberFacts(turn)) {
      if (fact.state !== "unconfirmed") setState(fact, "selected", undefined, false, turn.id);
    }
    const orphan = orphanTerminals.get(turn.id);
    if (orphan) {
      orphanTerminals.delete(turn.id);
      finishTurn(turn, orphan);
    }
    reconcileTurn(turn);
  }

  // ---- public ----------------------------------------------------------------------------

  function reset(next: { tenantID: string; sessionID: string } | null) {
    generation += 1;
    abort?.abort();
    abort = null;
    clearTimers();
    loading = false;
    reloadAfter = false;
    enabled = false;
    loaded = false;
    failures = 0;
    lastLoadAt = -Infinity;
    clearState();
    scope = next;
    view = HIDDEN;
    viewSource = "";
    listeners.forEach((listener) => listener());
    if (scope) void load();
  }

  function ingest(event: RealtimeEvent): boolean {
    const inner = extractFollowEvent(event);
    if (!inner) return false;
    if (
      !scope ||
      event.tenant_id !== scope.tenantID ||
      (event.session_id && event.session_id !== scope.sessionID) ||
      (inner.tenant_id && inner.tenant_id !== scope.tenantID) ||
      (inner.business_session_id && inner.business_session_id !== scope.sessionID)
    )
      return true;
    if (!loaded) {
      // Before the first snapshot: keep the facts, apply those newer than its watermark.
      // Facts while the feature looked off mean the Runtime attached since: check again.
      if (buffer.length < MAX_BUFFER) buffer.push(inner);
      if (!loading) requestLoad();
      return true;
    }
    applyEvent(inner);
    return true;
  }

  function labelFor(key: string | undefined): CommentLabel | null {
    if (!scope || !enabled || !loaded) return null;
    if (!key) return UNCONFIRMED_LABEL;
    const id = byKey.get(key);
    const current = id ? comments.get(id) : undefined;
    const retained = finalOutcomes.get(key);
    const fact =
      retained?.state === "answered" || !current || !isFinal(current)
        ? (retained ?? current)
        : current;
    if (!fact || fact.state === "unconfirmed") return UNCONFIRMED_LABEL;
    const input: CommentOutcomeInput = {
      state: fact.state,
      reason: fact.reason,
      final: fact.final,
      responseKind: fact.responseKind,
      memberCount: fact.memberCount,
      topic: fact.topic,
      speakingNow:
        fact.state === "selected" &&
        position?.phase === "answering_comment" &&
        position.turn_id === fact.turnId &&
        position.media_started === true,
    };
    const next = commentLabel(input);
    const cached = labelCache.get(key);
    if (
      cached &&
      cached.text === next.text &&
      cached.detail === next.detail &&
      cached.tone === next.tone
    )
      return cached;
    labelCache.set(key, next);
    return next;
  }

  return {
    reset,
    ingest,
    resync: () => requestLoad(),
    tick: () => {
      const before = view;
      view = computeView();
      if (view !== before) notify();
    },
    labelFor,
    getView: () => view,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose: () => {
      generation += 1;
      abort?.abort();
      clearTimers();
      listeners.clear();
      scope = null;
    },
  };
}

function asObject(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

// Oldest entries leave first; the Maps keep insertion order.
function trim<K, V>(map: Map<K, V>, max: number) {
  while (map.size > max) map.delete(map.keys().next().value as K);
}
