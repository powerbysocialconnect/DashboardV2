"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MapPin } from "lucide-react";

type Suggestion = { label: string; name: string; area: string };

/**
 * Location box with city suggestions for the chosen country (GET /api/stalls/places).
 * Typing freely always works, so a small village that is not in the list can still be saved.
 * Pattern: ARIA 1.2 combobox with a listbox, focus stays in the input (aria-activedescendant).
 */
export function StallPlaceField({
  label,
  value,
  country,
  onChange,
  disabled,
  placeholder,
}: {
  label: string;
  value: string;
  country: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const uid = useId();
  const inputId = `${uid}-input`;
  const listId = `${uid}-list`;
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  /** Set when the seller picked a suggestion, so the pick itself does not reopen the list. */
  const picked = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const q = value.trim();
    if (disabled || !country || q.length < 2 || picked.current === value) {
      setItems([]);
      setOpen(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/stalls/places?country=${encodeURIComponent(country)}&q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        const json = res.ok ? await res.json() : null;
        const next: Suggestion[] = Array.isArray(json?.places) ? json.places : [];
        setItems(next);
        setActive(-1);
        // A saved place is looked up on load too: only show the list while the seller is in the field.
        setOpen(next.length > 0 && document.activeElement === inputRef.current);
      } catch {
        // Offline or cancelled: the seller can still type the place by hand.
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, country, disabled]);

  function choose(item: Suggestion) {
    picked.current = item.label.slice(0, 80);
    onChange(item.label.slice(0, 80));
    setOpen(false);
    setActive(-1);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!items.length) return;
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActive(event.key === "ArrowDown" ? 0 : items.length - 1);
        return;
      }
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + items.length) % items.length);
    } else if (event.key === "Enter") {
      // With a highlighted suggestion Enter picks it; otherwise it submits the form as usual.
      if (open && active >= 0 && items[active]) {
        event.preventDefault();
        choose(items[active]);
      }
    } else if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        setActive(-1);
      }
    }
  }

  const showList = open && items.length > 0;
  return (
    <div className="pc-sd-field pc-sd-place">
      <label htmlFor={inputId}>{label}</label>
      <input
        ref={inputRef}
        id={inputId}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        maxLength={80}
        disabled={disabled}
        value={value}
        placeholder={placeholder}
        onChange={(e) => {
          picked.current = null;
          onChange(e.target.value);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          setOpen(false);
          setActive(-1);
        }}
        onFocus={() => {
          if (items.length && picked.current !== value) setOpen(true);
        }}
      />
      <ul id={listId} role="listbox" aria-label={`${label} suggestions`} className="pc-sd-place-list" hidden={!showList}>
        {items.map((item, i) => (
          <li
            key={item.label}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            className={i === active ? "is-active" : undefined}
            // mousedown keeps focus in the input, so the list is still there when the click lands.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose(item)}
            onMouseMove={() => active !== i && setActive(i)}
          >
            <MapPin aria-hidden="true" />
            <span>
              <b>{item.name}</b>
              {item.area ? <small>{item.area}</small> : null}
            </span>
          </li>
        ))}
      </ul>
      <p className="pc-sd-sr-only" role="status" aria-live="polite">
        {showList ? `${items.length} suggestions. Use the up and down arrow keys, Enter to choose.` : ""}
      </p>
    </div>
  );
}
