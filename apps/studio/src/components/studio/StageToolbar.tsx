import type { LucideIcon } from "lucide-react";
import { ArrowDown, ArrowUp, Minus, Plus, RotateCcw, Trash2 } from "lucide-react";
import type { QuickAction } from "../../studio/stageEditor";

const PLACEMENT: { action: QuickAction; label: string; hint: string }[] = [
  { action: "center", label: "Giữa", hint: "Đưa vào giữa khung theo chiều ngang" },
  { action: "left", label: "Lệch trái", hint: "Đưa sang bên trái" },
  { action: "right", label: "Lệch phải", hint: "Đưa sang bên phải" },
];

const SIZE: { action: QuickAction; label: string; hint: string; icon: LucideIcon }[] = [
  { action: "bigger", label: "To", hint: "Phóng to thêm một phần tư", icon: Plus },
  { action: "smaller", label: "Nhỏ", hint: "Thu nhỏ bớt một phần năm", icon: Minus },
];

export type ToolbarObject = { id: string; label: string; editable: boolean };

// Quick buttons for the selected object. Dragging stays the main way to place things; these are
// the precise, one-tap versions (and the way to act on an object that is hard to grab).
export function StageToolbar({
  objects,
  selectedId,
  disabled,
  canReset,
  canRemove,
  canForward,
  canBackward,
  onSelect,
  onAction,
  onReset,
  onRemove,
}: {
  objects: ToolbarObject[];
  selectedId: string | null;
  disabled: boolean;
  canReset: boolean;
  canRemove: boolean;
  canForward: boolean;
  canBackward: boolean;
  onSelect: (id: string) => void;
  onAction: (action: QuickAction) => void;
  onReset: () => void;
  onRemove: () => void;
}) {
  const selected = objects.find((entry) => entry.id === selectedId);
  const off = disabled || !selected?.editable;
  return (
    <div className="stage-toolbar">
      <div className="stage-toolbar-objects" role="group" aria-label="Chọn đối tượng trên khung">
        {objects.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className="studio-secondary-button stage-chip"
            aria-pressed={entry.id === selectedId}
            disabled={!entry.editable}
            onClick={() => onSelect(entry.id)}
          >
            {entry.label}
          </button>
        ))}
      </div>
      <small className="stage-toolbar-hint" role="status">
        {selected
          ? `Đang chọn: ${selected.label}. Kéo trên khung, hoặc dùng phím mũi tên để dịch 1%.`
          : "Chạm hoặc bấm vào một đối tượng trên khung để chỉnh."}
      </small>
      <div
        className="stage-actions stage-toolbar-buttons"
        role="toolbar"
        aria-label="Chỉnh nhanh đối tượng đang chọn"
      >
        {PLACEMENT.map(({ action, label, hint }) => (
          <button
            key={action}
            type="button"
            className="studio-secondary-button"
            title={hint}
            aria-label={`${label}: ${hint}`}
            onClick={() => onAction(action)}
            disabled={off}
          >
            {label}
          </button>
        ))}
        {SIZE.map(({ action, label, hint, icon: Icon }) => (
          <button
            key={action}
            type="button"
            className="studio-secondary-button"
            title={hint}
            aria-label={`${label}: ${hint}`}
            onClick={() => onAction(action)}
            disabled={off}
          >
            <Icon size={15} aria-hidden="true" /> {label}
          </button>
        ))}
        <button
          type="button"
          className="studio-secondary-button"
          title="Đưa lên trên một lớp"
          aria-label="Lên lớp: đưa đối tượng lên trên"
          onClick={() => onAction("forward")}
          disabled={off || !canForward}
        >
          <ArrowUp size={15} aria-hidden="true" /> Lên lớp
        </button>
        <button
          type="button"
          className="studio-secondary-button"
          title="Đưa xuống dưới một lớp"
          aria-label="Xuống lớp: đưa đối tượng xuống dưới"
          onClick={() => onAction("backward")}
          disabled={off || !canBackward}
        >
          <ArrowDown size={15} aria-hidden="true" /> Xuống lớp
        </button>
        <button
          type="button"
          className="studio-secondary-button"
          title="Về vị trí và cỡ mặc định"
          aria-label="Đặt lại: về vị trí và cỡ mặc định"
          onClick={onReset}
          disabled={off || !canReset}
        >
          <RotateCcw size={15} aria-hidden="true" /> Đặt lại
        </button>
        {canRemove && (
          <button
            type="button"
            className="studio-secondary-button session-backdrop-remove"
            title="Gỡ khỏi phiên"
            aria-label="Gỡ: bỏ đối tượng khỏi phiên"
            onClick={onRemove}
            disabled={off}
          >
            <Trash2 size={15} aria-hidden="true" /> Gỡ
          </button>
        )}
      </div>
    </div>
  );
}
