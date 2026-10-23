export interface AdminTab<T extends string> {
  id: T;
  label: string;
}

/** Page-level tabs (arrow keys, Home/End). Panels use id `${prefix}-panel-${id}`. */
export function AdminTabs<T extends string>({
  prefix,
  label,
  tabs,
  active,
  onChange,
}: {
  prefix: string;
  label: string;
  tabs: readonly AdminTab<T>[];
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div
      className="platform-admin__tabs"
      role="tablist"
      aria-label={label}
      onKeyDown={(event) => {
        const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
        if (!keys.includes(event.key)) return;
        event.preventDefault();
        const at = tabs.findIndex((tab) => tab.id === active);
        const next =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? tabs.length - 1
              : (at + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
        onChange(tabs[next].id);
        document.getElementById(`${prefix}-tab-${tabs[next].id}`)?.focus();
      }}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          id={`${prefix}-tab-${tab.id}`}
          type="button"
          role="tab"
          aria-selected={tab.id === active}
          aria-controls={`${prefix}-panel-${tab.id}`}
          tabIndex={tab.id === active ? 0 : -1}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
