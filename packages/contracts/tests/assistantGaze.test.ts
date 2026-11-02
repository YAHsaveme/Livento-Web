import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "../src/assistant.ts";

test("gaze is opt-in for fine mouse without reduced motion", () => {
  assert.equal(typeof api.assistantGazeEnabled, "function");
  for (const reducedMotion of [false, true])
    for (const finePointer of [false, true])
      assert.equal(
        api.assistantGazeEnabled({ reducedMotion, finePointer }),
        !reducedMotion && finePointer,
      );
});
test("gaze uses deadzone, circular eased reach, signs, finite inputs and rounding", () => {
  assert.equal(typeof api.computeAssistantGaze, "function");
  const center = { x: 0, y: 0 };
  for (const pointer of [center, { x: 3, y: 0 }, { x: NaN, y: 0 }, { x: 0, y: Infinity }])
    assert.deepEqual(api.computeAssistantGaze(pointer, center), center);
  for (const [pointer, want] of [
    [
      { x: 300, y: 0 },
      { x: 1, y: 0 },
    ],
    [
      { x: -300, y: 0 },
      { x: -1, y: 0 },
    ],
    [
      { x: 0, y: 300 },
      { x: 0, y: 1 },
    ],
    [
      { x: 0, y: -300 },
      { x: 0, y: -1 },
    ],
    [
      { x: 120, y: 0 },
      { x: 0.75, y: 0 },
    ],
    [
      { x: 60, y: 0 },
      { x: 0.438, y: 0 },
    ],
    [
      { x: 300, y: 300 },
      { x: 0.707, y: 0.707 },
    ],
  ])
    assert.deepEqual(api.computeAssistantGaze(pointer, center), want);
  for (const reachPx of [0, -1, Infinity])
    assert.deepEqual(api.computeAssistantGaze({ x: 300, y: 0 }, center, { reachPx }), center);
  const far = api.computeAssistantGaze({ x: 1e6, y: 1e6 }, center);
  assert.ok(Math.hypot(far.x, far.y) <= 1);
  assert.ok(Object.is(api.computeAssistantGaze({ x: -0, y: -0 }, center).x, 0));
  let previous = 0;
  for (const x of [24, 60, 120, 240, 480]) {
    const v = api.computeAssistantGaze({ x, y: 0 }, center).x;
    assert.ok(v >= previous);
    previous = v;
  }
});
test("exponential stepping is frame-rate independent and does not overshoot", () => {
  assert.equal(typeof api.stepAssistantGaze, "function");
  let current = { x: 0, y: 0 };
  const target = { x: 1, y: -1 };
  for (let i = 0; i < 6; i++) current = api.stepAssistantGaze(current, target, 100 / 6, 90);
  const once = api.stepAssistantGaze({ x: 0, y: 0 }, target, 100, 90);
  assert.ok(Math.abs(current.x - once.x) < 0.001);
  assert.ok(current.x > 0 && current.x < 1);
  assert.ok(current.y < 0 && current.y > -1);
  assert.deepEqual(api.assistantPresentation.gaze, {
    reachPx: 240,
    deadzonePx: 4,
    tauMs: 90,
    maxFrameMs: 50,
    settleEpsilon: 0.002,
    rangeXPercent: 4.7,
    rangeYPercent: 3.9,
    precision: 3,
  });
});

function fixture(reducedMotion = false, finePointer = true) {
  const log: string[] = [];
  const target = () => {
    const listeners = new Map<string, Function>();
    return {
      listeners,
      addEventListener(name: string, fn: Function, options?: any) {
        listeners.set(name, fn);
        if (name === "pointermove" || name === "pointerdown") assert.equal(options?.passive, true);
      },
      removeEventListener(name: string) {
        listeners.delete(name);
      },
      emit(name: string, event: any = {}) {
        listeners.get(name)?.(event);
      },
    };
  };
  const core = (left: number) => {
    const values = new Map<string, string>();
    return {
      values,
      style: {
        setProperty(k: string, v: string) {
          log.push("write");
          values.set(k, v);
        },
        removeProperty(k: string) {
          log.push("remove");
          values.delete(k);
        },
      },
      getBoundingClientRect() {
        log.push("read");
        return { left, top: 0, width: 60, height: 60 };
      },
    };
  };
  const cores = [core(0), core(300)];
  const root = {
    dataset: new Proxy({} as Record<string, string>, {
      set(target, key, value) {
        log.push("attribute");
        target[key as string] = value;
        return true;
      },
    }),
    querySelectorAll() {
      return cores;
    },
  };
  const reduce = { ...target(), matches: reducedMotion },
    fine = { ...target(), matches: finePointer };
  const document = { ...target(), hidden: false, documentElement: target() };
  const frames = new Map<number, FrameRequestCallback>();
  let next = 0,
    time = 0;
  const host = {
    ...target(),
    document,
    matchMedia(q: string) {
      return q.includes("reduced") ? reduce : fine;
    },
    requestAnimationFrame(fn: FrameRequestCallback) {
      frames.set(++next, fn);
      return next;
    },
    cancelAnimationFrame(id: number) {
      frames.delete(id);
    },
  };
  let mutation: Function = () => {};
  let disconnected = false;
  const previous = globalThis.MutationObserver;
  globalThis.MutationObserver = class {
    constructor(fn: Function) {
      mutation = fn;
    }
    observe() {}
    disconnect() {
      disconnected = true;
    }
  } as any;
  const start = () => {
    assert.equal(typeof api.observeAssistantGaze, "function");
    return api.observeAssistantGaze(root as any, host as any);
  };
  const tick = () => {
    time += 16.7;
    const pending = [...frames.values()];
    frames.clear();
    pending.forEach((fn) => fn(time));
  };
  const settle = () => {
    let n = 0;
    while (frames.size && n++ < 150) tick();
    assert.equal(frames.size, 0, "settles without a perpetual frame loop");
  };
  return {
    log,
    cores,
    root,
    reduce,
    fine,
    document,
    frames,
    host,
    start,
    tick,
    settle,
    mutate: () => mutation(),
    restore: () => {
      globalThis.MutationObserver = previous;
    },
    disconnected: () => disconnected,
  };
}
test("observer disables coarse/reduced input and cleans up idempotently", () => {
  for (const policy of [
    [true, true],
    [false, false],
  ]) {
    const f = fixture(...(policy as [boolean, boolean]));
    try {
      const stop = f.start();
      assert.equal(f.root.dataset.assistantGaze, "off");
      assert.equal(f.document.listeners.has("pointermove"), false);
      assert.equal(f.cores[0].values.get("--assistant-gaze-x"), "0");
      stop();
      stop();
      assert.equal(f.cores[0].values.size, 0);
      assert.equal(f.reduce.listeners.size, 0);
      assert.ok(f.disconnected());
    } finally {
      f.restore();
    }
  }
});
test("observer batches mouse samples, reads all cores before writes and settles separately", () => {
  const f = fixture();
  try {
    const stop = f.start();
    f.log.length = 0;
    for (let i = 0; i < 50; i++)
      f.document.emit("pointermove", { pointerType: "mouse", clientX: 150, clientY: 30 });
    assert.equal(f.frames.size, 1);
    f.tick();
    assert.deepEqual(f.log.slice(0, 2), ["read", "read"]);
    assert.equal(f.log.filter((x) => x === "read").length, 2);
    f.settle();
    assert.equal(f.cores[0].values.get("--assistant-gaze-x"), "0.75");
    assert.equal(f.cores[1].values.get("--assistant-gaze-x"), "-0.938");
    assert.equal(f.root.dataset.assistantGaze, "tracking");
    f.log.length = 0;
    f.mutate();
    assert.equal(f.frames.size, 1);
    f.tick();
    assert.equal(f.log.filter((x) => x === "read").length, 2);
    stop();
    assert.equal(f.frames.size, 0);
    assert.equal(f.document.listeners.size, 0);
    assert.equal(f.host.listeners.size, 0);
    assert.equal(f.document.documentElement.listeners.size, 0);
    assert.equal(f.root.dataset.assistantGaze, undefined);
  } finally {
    f.restore();
  }
});
test("observer resets on leave blur cancel touch and pen; hidden snaps and preferences detach live", () => {
  const f = fixture();
  try {
    const stop = f.start();
    const move = () => {
      f.document.emit("pointermove", { pointerType: "mouse", clientX: 500, clientY: 30 });
      f.settle();
      assert.equal(f.cores[0].values.get("--assistant-gaze-x"), "1");
    };
    for (const reset of [
      () => f.host.emit("blur"),
      () => f.document.documentElement.emit("pointerleave"),
      () => f.document.emit("pointercancel"),
      () => f.document.emit("pointermove", { pointerType: "touch" }),
      () => f.document.emit("pointermove", { pointerType: "pen" }),
      () => f.document.emit("pointerdown", { pointerType: "touch" }),
    ]) {
      move();
      reset();
      assert.equal(f.root.dataset.assistantGaze, "idle");
      f.settle();
      assert.equal(f.cores[0].values.get("--assistant-gaze-x"), "0");
    }
    move();
    f.document.hidden = true;
    f.document.emit("visibilitychange");
    assert.equal(f.frames.size, 0);
    assert.equal(f.cores[0].values.get("--assistant-gaze-x"), "0");
    f.document.emit("pointermove", { pointerType: "mouse", clientX: 500, clientY: 30 });
    assert.equal(f.frames.size, 0);
    f.document.hidden = false;
    move();
    f.reduce.matches = true;
    f.reduce.emit("change");
    assert.equal(f.root.dataset.assistantGaze, "off");
    assert.equal(f.document.listeners.has("pointermove"), false);
    assert.equal(f.cores[0].values.get("--assistant-gaze-x"), "0");
    f.reduce.matches = false;
    f.reduce.emit("change");
    move();
    for (const [key, value] of [
      ["assistantMascot", "handoff"],
      ["assistantState", "suppressed-region"],
    ]) {
      f.root.dataset[key] = value;
      f.mutate();
      f.settle();
      assert.equal(f.cores[0].values.get("--assistant-gaze-x"), "0");
      delete f.root.dataset[key];
      move();
    }
    stop();
    stop();
  } finally {
    f.restore();
  }
});

test("rounding cannot move saturated gaze outside its circular boundary", () => {
  const vector = api.computeAssistantGaze({ x: 100, y: 10000 }, { x: 0, y: 0 });
  assert.ok(Math.hypot(vector.x, vector.y) <= 1, JSON.stringify(vector));
  assert.equal(Number(vector.x.toFixed(3)), vector.x);
  assert.equal(Number(vector.y.toFixed(3)), vector.y);
});

test("removing a core still completes all layout reads before cleanup writes", () => {
  const f = fixture();
  try {
    const stop = f.start();
    f.document.emit("pointermove", { pointerType: "mouse", clientX: 150, clientY: 30 });
    f.settle();
    f.cores.shift();
    f.log.length = 0;
    f.mutate();
    f.tick();
    assert.equal(f.log[0], "read");
    stop();
  } finally {
    f.restore();
  }
});

test("pointer bursts only sample and defer DOM writes until the frame", () => {
  const f = fixture();
  try {
    const stop = f.start();
    f.log.length = 0;
    for (let i = 0; i < 50; i++)
      f.document.emit("pointermove", { pointerType: "mouse", clientX: 150, clientY: 30 });
    assert.deepEqual(f.log, []);
    f.settle();
    assert.equal(f.root.dataset.assistantGaze, "tracking");
    stop();
  } finally {
    f.restore();
  }
});
