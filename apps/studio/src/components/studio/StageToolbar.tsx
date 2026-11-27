import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export type ToolbarObject = { id: string; label: string; editable: boolean };

export type ToolbarAction = {
  key: string;
  label: string;
  hint: string;
  icon?: LucideIcon;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
};

export type ToolbarGroup = { key: string; label: string; actions: ToolbarAction[] };

// The object list and the buttons that fit the selected object. Dragging stays the main way to
// place things; these are the precise, one-tap versions (and the way to act on an object that is
// hard to grab). Each button's accessible name is "<label>: <hint>" so its effect is spoken.
export function StageToolbar({
  objects,
  selectedId,
  hint,
  groups,
  onSelect,
  children,
}: {
  objects: ToolbarObject[];
  selectedId: string | null;
  hint: string;
  groups: ToolbarGroup[];
  onSelect: (id: string) => void;
  children?: ReactNode;
}) {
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
        {hint}
      </small>
      {groups.map((group) => (
        <div
          key={group.key}
          className="stage-actions stage-toolbar-buttons"
          role="toolbar"
          aria-label={group.label}
          data-group={group.key}
        >
          {group.actions.map(
            ({ key, label, hint: detail, icon: Icon, disabled, danger, onClick }) => (
              <button
                key={key}
                type="button"
                className={`studio-secondary-button${danger ? " session-backdrop-remove" : ""}`}
                title={detail}
                aria-label={`${label}: ${detail}`}
                onClick={onClick}
                disabled={disabled}
              >
                {Icon && <Icon size={15} aria-hidden="true" />} {label}
              </button>
            ),
          )}
        </div>
      ))}
      {children}
    </div>
  );
}
