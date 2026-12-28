import { useId, useRef, useState, useEffect, useLayoutEffect } from "react";
import { CalendarDays, Check, ChevronDown } from "lucide-react";

export default function Choice({
  label,
  displayLabel = label,
  value,
  options,
  onChange,
  disabled = false,
  compact = false,
}) {
  const id = useId();
  const trigger = useRef(null);
  const menu = useRef(null);
  const search = useRef({ text: "", time: 0 });
  const [active, setActive] = useState(null);
  const entries = Object.entries(options).sort(
    ([a], [b]) => Number(b === "-1") - Number(a === "-1"),
  );
  const selected = entries.findIndex(([key]) => key === String(value));
  const open = active !== null;

  // A top-layer popover stays above sticky actions and works inside dialogs.
  function show(index = Math.max(0, selected)) {
    trigger.current.focus({ preventScroll: true });
    menu.current.showPopover();
    setActive(index);
  }
  function close() {
    menu.current.hidePopover();
    search.current = { text: "", time: 0 };
    setActive(null);
  }
  function choose(i) {
    close();
    if (i !== selected) onChange(entries[i][0]);
  }
  useLayoutEffect(() => {
    if (!open) return;
    const list = menu.current;
    const button = trigger.current;
    function position() {
      const rect = button.getBoundingClientRect();
      const width = Math.min(innerWidth - 24, Math.max(176, rect.width));
      const below = innerHeight - rect.bottom - 18;
      const above = rect.top - 18;
      const up = below < Math.min(292, list.scrollHeight + 2) && above > below;
      Object.assign(list.style, {
        width: `${width}px`,
        left: `${Math.max(12, Math.min(rect.left, innerWidth - width - 12))}px`,
        top: up ? "auto" : `${rect.bottom + 6}px`,
        bottom: up ? `${innerHeight - rect.top + 6}px` : "auto",
        maxHeight: `${Math.min(292, up ? above : below)}px`,
      });
    }
    function scroll(event) {
      if (event.target !== list) position();
    }
    function dismiss(event) {
      if (!button.contains(event.target) && !list.contains(event.target))
        close();
    }
    position();
    document.addEventListener("pointerdown", dismiss);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", scroll, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const list = menu.current;
    const item = list.children[active];
    if (!item) return;
    if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop - 5;
    else if (
      item.offsetTop + item.offsetHeight >
      list.scrollTop + list.clientHeight
    )
      list.scrollTop =
        item.offsetTop + item.offsetHeight - list.clientHeight + 5;
  }, [active, open]);

  function keyDown(e) {
    if (e.ctrlKey || e.metaKey) return;
    const last = entries.length - 1;
    if (e.key === "Tab") {
      if (open) close();
      return;
    }
    if (e.key === "Escape") {
      if (!open) return;
      e.preventDefault();
      close();
      return;
    }
    if (["Enter", " "].includes(e.key)) {
      e.preventDefault();
      if (open) choose(active);
      else show();
      return;
    }
    let next;
    if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    else if (e.key === "ArrowDown" || e.key === "ArrowUp")
      next = open
        ? Math.max(0, Math.min(last, active + (e.key === "ArrowDown" ? 1 : -1)))
        : Math.max(0, selected);
    else if (e.key.length === 1) {
      const now = Date.now();
      const text =
        (now - search.current.time < 700 ? search.current.text : "") +
        e.key.toLowerCase();
      search.current = { text, time: now };
      next = entries.findIndex(([, name]) =>
        name.toLowerCase().startsWith(text),
      );
      if (next < 0) return;
    } else return;
    e.preventDefault();
    if (open) setActive(next);
    else show(next);
  }
  return (
    <div className={`choice ${compact ? "year-choice" : ""}`}>
      {!compact && <label htmlFor={id}>{displayLabel}</label>}
      <button
        id={id}
        type="button"
        ref={trigger}
        role="combobox"
        aria-label={label}
        aria-controls={`${id}-list`}
        aria-expanded={open}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        disabled={disabled || !entries.length}
        className="choice-trigger"
        onKeyDown={keyDown}
        onClick={() => (open ? close() : show())}
        onBlur={() => {
          if (open) close();
        }}
      >
        {compact && <CalendarDays />}
        <span>{entries[selected]?.[1] ?? "Select…"}</span>
        <ChevronDown />
      </button>
      <div
        id={`${id}-list`}
        ref={menu}
        role="listbox"
        aria-label={label}
        popover="manual"
        className="choice-list"
        onMouseDown={(e) => e.preventDefault()}
      >
        {entries.map(([key, name], i) => (
          <div
            key={key}
            role="option"
            id={`${id}-${i}`}
            aria-selected={i === selected}
            data-active={i === active}
            onClick={() => choose(i)}
          >
            <span>{name}</span>
            {i === selected && <Check />}
          </div>
        ))}
      </div>
    </div>
  );
}
