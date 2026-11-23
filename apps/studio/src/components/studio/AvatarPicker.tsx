import { Lock, UserRound } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { usePaged } from "../common/Pager";
import {
  customAvatarLabel,
  lockedReasonText,
  nextAvatarIndex,
  suggestedVoiceName,
} from "../../features/avatar-picker/logic";
import type { AvatarCatalogItem, TTSVoice } from "../../types";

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
  voices = [],
  value,
  disabled,
  onChange,
}: {
  idPrefix: string;
  label: string;
  items: PickerItem[];
  /** Voice list, to show a card's suggested voice by name; without it no voice is named on the card. */
  voices?: TTSVoice[];
  /** false = no paid plan: tenant BYOK avatars get a "needs paid plan" note. */
  byokAllowed?: boolean;
  value: string;
  disabled?: boolean;
  onChange: (item: AvatarCatalogItem) => void;
}) {
  const suggestedVoice = (item: PickerItem) => suggestedVoiceName(item.suggested_voice_id, voices);
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  // The selected card is the tab stop even if it became locked (a saved choice), so keyboard users can reach it.
  const selectedIndex = items.findIndex((item) => item.id === value);
  const firstUsable = items.findIndex((item) => item.eligible);
  const tabStop = selectedIndex >= 0 ? selectedIndex : Math.max(0, firstUsable);
  // Paged (12 per page); the page of the selected card stays in view, also when arrow keys cross a page.
  const paged = usePaged(items, 12, idPrefix, selectedIndex);
  const pendingFocus = useRef<number | null>(null);
  // The tab stop must be a card that is on screen: when the selection sits on another page, the first
  // card of the visible page takes over (otherwise keyboard users could not enter this page).
  const onPage = tabStop >= paged.offset && tabStop < paged.offset + paged.rows.length;
  const visibleTabStop = onPage ? tabStop : paged.offset;
  useEffect(() => {
    const target = pendingFocus.current;
    // Keep the target until its card is mounted (an arrow key that crosses a page renders it a moment later).
    const node = target === null ? null : refs.current[target];
    if (!node) {
      // Drop it if the selection never followed (parent refused the change), so focus is not stolen later.
      if (target !== null && items[target]?.id !== value) pendingFocus.current = null;
      return;
    }
    node.focus();
    pendingFocus.current = null;
  });

  function move(event: KeyboardEvent, index: number) {
    const target = nextAvatarIndex(items, index, event.key);
    if (target === null || disabled) return;
    event.preventDefault();
    onChange(items[target]);
    pendingFocus.current = target;
    refs.current[target]?.focus();
  }

  return (
    <>
      <div className="avatar-picker" role="radiogroup" aria-label={label}>
        {paged.rows.map((item, row) => {
          const index = paged.offset + row;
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
              tabIndex={index === visibleTabStop ? 0 : -1}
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
                {suggestedVoice(item) ? ` · Giọng gợi ý: ${suggestedVoice(item)}` : ""}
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
      {paged.pager}
    </>
  );
}
