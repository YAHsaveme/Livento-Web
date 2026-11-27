import { useEffect, useId, useState, type KeyboardEvent } from "react";
import type { EditorObject } from "../../studio/stageEditor";
import { FIT_ZOOM_MAX, FIT_ZOOM_MIN } from "../../studio/stageLayout";
import type { StageChange } from "./StageEditor";

type Field = {
  key: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  value: number;
  apply: (value: number) => StageChange | null;
};

function fieldsOf(entry: EditorObject): Field[] {
  if (entry.kind === "background" && entry.fit) {
    const fit = entry.fit;
    return [
      {
        key: "zoom",
        label: "Thu phóng",
        unit: "%",
        min: FIT_ZOOM_MIN * 100,
        max: FIT_ZOOM_MAX * 100,
        value: Math.round(fit.zoom * 100),
        apply: (v) => ({ fit: { ...fit, zoom: v / 100 } }),
      },
      {
        key: "focus-x",
        label: "Điểm giữ ngang",
        unit: "%",
        min: 0,
        max: 100,
        value: fit.focus_x_pct,
        apply: (v) => ({ fit: { ...fit, focus_x_pct: v } }),
      },
      {
        key: "focus-y",
        label: "Điểm giữ dọc",
        unit: "%",
        min: 0,
        max: 100,
        value: fit.focus_y_pct,
        apply: (v) => ({ fit: { ...fit, focus_y_pct: v } }),
      },
    ];
  }
  const object = entry.object;
  if (!object) return [];
  return [
    {
      key: "x",
      label: "Tâm ngang",
      unit: "%",
      min: -20,
      max: 120,
      value: object.x_pct,
      apply: (v) => ({ object: { ...object, x_pct: v } }),
    },
    {
      key: "y",
      label: "Tâm dọc",
      unit: "%",
      min: -20,
      max: 120,
      value: object.y_pct,
      apply: (v) => ({ object: { ...object, y_pct: v } }),
    },
    {
      key: "w",
      label: "Chiều rộng",
      unit: "%",
      min: 2,
      max: 200,
      value: object.w_pct,
      apply: (v) => ({ object: { ...object, w_pct: v } }),
    },
    {
      key: "r",
      label: "Góc xoay",
      unit: "°",
      min: -180,
      max: 180,
      value: object.rotation_deg ?? 0,
      apply: (v) => ({ object: { ...object, rotation_deg: v } }),
    },
  ];
}

function NumberField({
  field,
  disabled,
  onCommit,
}: {
  field: Field;
  disabled: boolean;
  onCommit: (change: StageChange) => void;
}) {
  const id = useId();
  const shown = String(Math.round(field.value * 100) / 100);
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const commit = () => {
    const value = Number(text.replace(",", "."));
    if (!Number.isFinite(value) || text.trim() === "") return setText(shown);
    const clamped = Math.min(field.max, Math.max(field.min, value));
    if (Math.abs(clamped - field.value) < 0.005) return setText(shown);
    const change = field.apply(clamped);
    if (change) onCommit(change);
  };
  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commit();
    } else if (event.key === "Escape") setText(shown);
  };
  return (
    <label className="stage-precise-field" htmlFor={id}>
      <span>
        {field.label} ({field.unit})
      </span>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        step={field.key === "zoom" ? 5 : 0.5}
        min={field.min}
        max={field.max}
        value={text}
        disabled={disabled}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={keyDown}
      />
    </label>
  );
}

// Exact values for whoever needs them: the background's zoom slider is always at hand, the rest is
// tucked under "Nhập số chính xác" so the default view stays simple.
export function StagePreciseFields({
  entry,
  disabled,
  onZoom,
  onCommit,
}: {
  entry: EditorObject;
  disabled: boolean;
  onZoom: (zoom: number) => void;
  onCommit: (change: StageChange) => void;
}) {
  const sliderId = useId();
  const fields = fieldsOf(entry);
  if (!fields.length) return null;
  return (
    <div className="stage-precise">
      {entry.kind === "background" && entry.fit && (
        <label className="stage-zoom-slider" htmlFor={sliderId}>
          <span>Thu phóng ảnh nền: {Math.round(entry.fit.zoom * 100)}%</span>
          <input
            id={sliderId}
            type="range"
            min={FIT_ZOOM_MIN * 100}
            max={FIT_ZOOM_MAX * 100}
            step={5}
            value={Math.round(entry.fit.zoom * 100)}
            disabled={disabled}
            onChange={(event) => onZoom(Number(event.target.value) / 100)}
          />
        </label>
      )}
      <details className="stage-precise-details">
        <summary>Nhập số chính xác</summary>
        <div className="stage-precise-grid">
          {fields.map((field) => (
            <NumberField key={field.key} field={field} disabled={disabled} onCommit={onCommit} />
          ))}
        </div>
        <small>Đơn vị % tính theo khung hình, nên đúng cho mọi độ phân giải khi phát.</small>
      </details>
    </div>
  );
}
