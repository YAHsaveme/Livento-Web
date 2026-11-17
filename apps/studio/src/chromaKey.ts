import type { StageObject } from "./studio/stageLayout";

export type ChromaConfig = {
  key: string;
  keyRgb: [number, number, number];
  similarity: number;
  smoothness: number;
  spill: number;
  widthPct: number;
  centerXPct: number;
  bottomPct: number;
  // Set only by a stage layout: centre the avatar vertically instead of anchoring it to bottomPct.
  centerYPct?: number;
  rotationDeg?: number;
};

// Where the keyed avatar sits when a session has no saved layout: 62% wide, centred, on the bottom edge.
export const DEFAULT_AVATAR_PLACEMENT = { widthPct: 62, centerXPct: 50, bottomPct: 0 };

export type PlacementRect = { x: number; y: number; width: number; height: number };

// Longest side of the keyed canvas. The avatar arrives at most ~1080p; keying above 720x1280-class
// resolution only costs GPU time in the headless recorder.
export const MAX_CAPTURE_EDGE = 1280;

const KEY_PATTERN = /^#[0-9a-f]{6}$/i;

function clampNumber(value: unknown, min: number, max: number, fallback: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

// Returns null for anything without a valid "#RRGGBB" key so the page keeps the raw video.
export function parseChromaConfig(raw: unknown): ChromaConfig | null {
  if (typeof raw !== "object" || raw === null) return null;
  const source = raw as Record<string, unknown>;
  const key = typeof source.key === "string" ? source.key.trim() : "";
  if (!KEY_PATTERN.test(key)) return null;
  const channel = (offset: number) => parseInt(key.slice(offset, offset + 2), 16) / 255;
  return {
    key: key.toLowerCase(),
    keyRgb: [channel(1), channel(3), channel(5)],
    similarity: clampNumber(source.similarity, 0, 1, 0.22),
    smoothness: clampNumber(source.smoothness, 0, 1, 0.1),
    spill: clampNumber(source.spill, 0, 1, 0.8),
    widthPct: clampNumber(source.width_pct, 10, 100, DEFAULT_AVATAR_PLACEMENT.widthPct),
    centerXPct: clampNumber(source.center_x_pct, 0, 100, DEFAULT_AVATAR_PLACEMENT.centerXPct),
    bottomPct: clampNumber(source.bottom_pct, -50, 100, DEFAULT_AVATAR_PLACEMENT.bottomPct),
  };
}

// A layout placement replaces width, centre and rotation; without one the key's own bottom-anchored
// placement stays exactly as configured.
export function withAvatarLayout(
  config: ChromaConfig,
  layout: StageObject | undefined,
): ChromaConfig {
  if (!layout) return config;
  return {
    ...config,
    widthPct: layout.w_pct,
    centerXPct: layout.x_pct,
    centerYPct: layout.y_pct,
    rotationDeg: layout.rotation_deg,
  };
}

// The avatar keeps its own aspect ratio: height always derives from the width, never the reverse.
export function placementRect(
  videoWidth: number,
  videoHeight: number,
  canvasWidth: number,
  canvasHeight: number,
  config: Pick<ChromaConfig, "widthPct" | "centerXPct" | "bottomPct" | "centerYPct">,
): PlacementRect {
  const width = (canvasWidth * config.widthPct) / 100;
  const height = width / (videoWidth / videoHeight);
  const x = (canvasWidth * config.centerXPct) / 100 - width / 2;
  const y =
    config.centerYPct === undefined
      ? canvasHeight - (canvasHeight * config.bottomPct) / 100 - height
      : (canvasHeight * config.centerYPct) / 100 - height / 2;
  return { x, y, width, height };
}

export function captureSize(videoWidth: number, videoHeight: number) {
  const scale = Math.min(1, MAX_CAPTURE_EDGE / Math.max(videoWidth, videoHeight));
  return {
    width: Math.max(1, Math.round(videoWidth * scale)),
    height: Math.max(1, Math.round(videoHeight * scale)),
  };
}

export type ChromaSource = HTMLVideoElement | HTMLCanvasElement | HTMLImageElement;

export type ChromaRenderer = {
  render(source: ChromaSource, config: ChromaConfig): void;
  dispose(): void;
};

const VERTEX_SHADER = `
attribute vec2 position;
varying vec2 uv;
void main() {
  uv = vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5);
  gl_Position = vec4(position, 0.0, 1.0);
}`;

// Keys in CbCr so brightness changes of the green screen do not shift the matte. The canvas is
// premultiplied-alpha, so the CSS background shows through instead of being composited here.
const FRAGMENT_SHADER = `
precision mediump float;
varying vec2 uv;
uniform sampler2D frame;
uniform vec3 keyColor;
uniform float similarity;
uniform float smoothness;
uniform float spill;
vec2 cbcr(vec3 c) {
  return vec2(-0.169 * c.r - 0.331 * c.g + 0.5 * c.b, 0.5 * c.r - 0.419 * c.g - 0.081 * c.b);
}
void main() {
  vec3 c = texture2D(frame, uv).rgb;
  float alpha = smoothstep(similarity, similarity + max(smoothness, 0.001), distance(cbcr(c), cbcr(keyColor)));
  c.g -= max(0.0, c.g - max(c.r, c.b)) * spill;
  gl_FragColor = vec4(c * alpha, alpha);
}`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

function sourceSize(source: ChromaSource) {
  if (source instanceof HTMLVideoElement) {
    return { width: source.videoWidth, height: source.videoHeight };
  }
  if (source instanceof HTMLImageElement) {
    return { width: source.naturalWidth, height: source.naturalHeight };
  }
  return { width: source.width, height: source.height };
}

// Fail-open: any WebGL problem returns null (one warning) so the caller keeps showing the raw video.
export function createChromaRenderer(canvas: HTMLCanvasElement): ChromaRenderer | null {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
  });
  const vertex = gl && compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = gl && compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  const program = gl && vertex && fragment ? gl.createProgram() : null;
  if (!gl || !vertex || !fragment || !program) {
    console.warn("chroma key unavailable: WebGL context or shader failed, showing raw video");
    return null;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  const buffer = gl.createBuffer();
  const texture = gl.createTexture();
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) || !buffer || !texture) {
    console.warn("chroma key unavailable: WebGL program failed to link, showing raw video");
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const uniforms = {
    keyColor: uniform("keyColor"),
    similarity: uniform("similarity"),
    smoothness: uniform("smoothness"),
    spill: uniform("spill"),
  };

  return {
    render(source, config) {
      const size = sourceSize(source);
      if (!size.width || !size.height) return;
      const target = captureSize(size.width, size.height);
      if (canvas.width !== target.width || canvas.height !== target.height) {
        canvas.width = target.width;
        canvas.height = target.height;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.uniform3f(uniforms.keyColor, ...config.keyRgb);
      gl.uniform1f(uniforms.similarity, config.similarity);
      gl.uniform1f(uniforms.smoothness, config.smoothness);
      gl.uniform1f(uniforms.spill, config.spill);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose() {
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
