import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  filterWorkspaces,
  isWorkspaceUuid,
  mergeWorkspaces,
  selectedWorkspaceText,
  shortWorkspaceId,
  workspaceName,
  type WorkspaceChoice,
} from "../workspacePicker";

export type WorkspaceLoader = (signal: AbortSignal, search?: string) => Promise<WorkspaceChoice[]>;

const dayOf = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "";

// One picker for every Admin form that needs a workspace id: type a name, customer email or id fragment; a full pasted id also works.
export function WorkspacePicker({
  value,
  onChange,
  load,
  label = "Không gian làm việc",
  hint,
  disabled = false,
  emptyLabel = "",
}: {
  value: string;
  onChange: (id: string, workspace?: WorkspaceChoice) => void;
  load: WorkspaceLoader;
  label?: string;
  hint?: string;
  disabled?: boolean;
  emptyLabel?: string;
}) {
  const uid = useId();
  const [all, setAll] = useState<WorkspaceChoice[]>([]);
  const [remote, setRemote] = useState<WorkspaceChoice[]>([]);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState<WorkspaceChoice | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    load(controller.signal).then(
      (rows) => {
        if (controller.signal.aborted) return;
        setAll(rows);
        setFailed(false);
        setLoading(false);
      },
      () => {
        if (controller.signal.aborted) return;
        setFailed(true);
        setLoading(false);
      },
    );
    return () => controller.abort();
  }, [load]);

  const local = useMemo(() => filterWorkspaces(all, query), [all, query]);
  // Customer name/email search runs on the server when the name filter finds nothing (or the text looks like an email).
  const needRemote =
    query.trim().length >= 2 && !isWorkspaceUuid(query) && (query.includes("@") || !local.length);
  useEffect(() => {
    setRemote([]);
    if (!needRemote) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      load(controller.signal, query).then(
        (rows) => {
          if (!controller.signal.aborted) setRemote(rows);
        },
        () => undefined,
      );
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [load, query, needRemote]);

  const options = useMemo(() => mergeWorkspaces(local, remote).slice(0, 30), [local, remote]);
  useEffect(() => setActive(0), [query]);
  const known = value
    ? (mergeWorkspaces(all, picked ? [picked] : []).find((w) => w.id === value) ?? null)
    : null;

  const pick = (w: WorkspaceChoice) => {
    setPicked(w);
    onChange(w.id, w);
    setQuery("");
    setOpen(false);
  };
  const type = (text: string) => {
    setQuery(text);
    setOpen(true);
    if (isWorkspaceUuid(text)) {
      onChange(text.trim().toLowerCase());
      setQuery("");
      setOpen(false);
    }
  };
  const listId = `${uid}-list`;
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.children[active]?.scrollIntoView?.({ block: "nearest" });
  }, [active]);
  const showList = open && !disabled;
  const status = loading
    ? "Đang tải danh sách…"
    : failed
      ? "Không tải được danh sách. Bạn vẫn có thể dán mã đầy đủ."
      : "";

  return (
    <div className="platform-admin__ws-picker">
      <label htmlFor={`${uid}-input`}>{label}</label>
      <input
        id={`${uid}-input`}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && options[active] ? `${uid}-opt-${active}` : undefined}
        aria-describedby={`${uid}-help`}
        value={query}
        placeholder="Gõ tên, email chủ hoặc dán mã đầy đủ"
        autoComplete="off"
        spellCheck={false}
        maxLength={120}
        disabled={disabled}
        onChange={(e) => type(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((i) => Math.min(i + 1, Math.max(options.length - 1, 0)));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter" && showList && options[active]) {
            e.preventDefault();
            pick(options[active]);
          } else if (e.key === "Escape") setOpen(false);
        }}
      />
      {showList ? (
        <ul
          ref={list}
          id={listId}
          role="listbox"
          aria-label={label}
          className="platform-admin__ws-list"
        >
          {options.map((w, i) => (
            <li
              key={w.id}
              id={`${uid}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              data-active={i === active || undefined}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(w);
              }}
            >
              <strong>{workspaceName(w)}</strong>
              <span>
                {w.customers} người dùng · {shortWorkspaceId(w.id)}
                {w.created_at ? ` · tạo ${dayOf(w.created_at)}` : ""}
              </span>
            </li>
          ))}
          {!options.length ? (
            <li role="presentation" className="platform-admin__ws-empty">
              {loading ? "Đang tải…" : "Không thấy không gian làm việc nào khớp."}
            </li>
          ) : null}
        </ul>
      ) : null}
      <p id={`${uid}-help`} aria-live="polite" className="platform-admin__ws-hint">
        {status || hint || ""}
      </p>
      {value ? (
        <p className="platform-admin__ws-selected">
          <strong>{selectedWorkspaceText(value, known)}</strong>
          <code>{value}</code>
          {!disabled ? (
            <button type="button" onClick={() => onChange("")}>
              Bỏ chọn
            </button>
          ) : null}
        </p>
      ) : emptyLabel ? (
        <p className="platform-admin__ws-selected">{emptyLabel}</p>
      ) : null}
    </div>
  );
}
