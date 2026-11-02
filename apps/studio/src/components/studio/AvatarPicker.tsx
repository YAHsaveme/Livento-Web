import { Lock, UserRound } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import {
  customAvatarLabel,
  lockedReasonText,
  nextAvatarIndex,
} from "../../features/avatar-picker/logic";
import type { AvatarCatalogItem } from "../../types";

/** A catalog row plus a UI-only note shown when the card cannot be chosen (e.g. used by another host). */
export type PickerItem = AvatarCatalogItem & { note?: string };

function AvatarImage({ item }: { item: PickerItem }) {
  const [failed, setFailed] = useState(false);
  return item.thumbnail_url && !failed ? (
    <img
      src={item.thumbnail_url}
      alt={`Ảnh đại diện của ${item.display_name}`}
      width={240}
      height={240}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  ) : (
    <span className="avatar-card__placeholder" aria-hidden="true">
      <UserRound size={32} />
    </span>
  );
}

/** Radio group of catalog avatars: arrow keys move between usable cards, a locked card stays focusable. */
export function AvatarPicker({
  idPrefix,
  label,
  items,
  byokAllowed,
  value,
  disabled,
  onChange,
}: {
  idPrefix: string;
  label: string;
  items: PickerItem[];
  /** false = no paid plan: tenant BYOK avatars get a "needs paid plan" note. */
  byokAllowed?: boolean;
  value: string;
  disabled?: boolean;
  onChange: (item: AvatarCatalogItem) => void;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  // The selected card is the tab stop even if it became locked (a saved choice), so keyboard users can reach it.
  const selectedIndex = items.findIndex((item) => item.id === value);
  const firstUsable = items.findIndex((item) => item.eligible);
  const tabStop = selectedIndex >= 0 ? selectedIndex : Math.max(0, firstUsable);

  function move(event: KeyboardEvent, index: number) {
    const target = nextAvatarIndex(items, index, event.key);
    if (target === null || disabled) return;
    event.preventDefault();
    onChange(items[target]);
    refs.current[target]?.focus();
  }

  return (
    <div className="avatar-picker" role="radiogroup" aria-label={label}>
      {items.map((item, index) => {
        const selected = value === item.id;
        return (
          <button
            key={item.id}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-disabled={!item.eligible || disabled}
            aria-describedby={item.eligible ? undefined : `${idPrefix}-lock-${item.id}`}
            tabIndex={index === tabStop ? 0 : -1}
            className={`avatar-card${selected ? " is-selected" : ""}${item.eligible ? "" : " is-locked"}`}
            onClick={() => {
              if (item.eligible && !disabled) onChange(item);
            }}
            onKeyDown={(event) => move(event, index)}
          >
            <AvatarImage key={item.thumbnail_url ?? "placeholder"} item={item} />
            <strong>{item.display_name}</strong>
            {customAvatarLabel(item, byokAllowed) && (
              <span className="avatar-card__meta">{customAvatarLabel(item, byokAllowed)}</span>
            )}
            <span className="avatar-card__meta">
              {item.gender === "female" ? "Nữ" : item.gender === "male" ? "Nam" : item.gender}
              {item.suggested_voice_id ? ` · Giọng gợi ý: ${item.suggested_voice_id}` : ""}
            </span>
            <small className="avatar-card__sample">Câu mẫu</small>
            <q>{item.sample_line}</q>
            {!item.eligible && (
              <span className="avatar-card__lock" id={`${idPrefix}-lock-${item.id}`}>
                <Lock size={14} aria-hidden="true" />{" "}
                {item.note ?? lockedReasonText[item.locked_reason ?? ""] ?? "Cần nâng cấp gói"}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
