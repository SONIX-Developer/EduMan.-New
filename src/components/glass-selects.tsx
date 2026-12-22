"use client";

import { useEffect } from "react";

/**
 * Upgrades every native <select> in the app to one shared EduMan listbox.
 * The native select stays in the DOM (hidden) so forms, server actions and
 * React handlers keep working with no changes on the pages.
 */

const OPTION_INITIALS = /^[A-Za-z][A-Za-z.'-]*(?:\s+[A-Za-z][A-Za-z.'-]*)+/;

function initialsFor(label: string): string {
  const text = label.trim();
  const match = text.match(OPTION_INITIALS);
  if (match) {
    const parts = match[0].split(/\s+/);
    return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
  }
  const first = text.replace(/^[^A-Za-z0-9]+/, "").charAt(0);
  return first ? first.toUpperCase() : "•";
}

function setNativeValue(select: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
  if (setter) setter.call(select, value);
  else select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

type Managed = { trigger: HTMLButtonElement; stop: () => void };

export function GlassSelects() {
  useEffect(() => {
    const managed = new Map<HTMLSelectElement, Managed>();
    let openPopover: HTMLDivElement | null = null;
    let activeSelect: HTMLSelectElement | null = null;
    let activeOptionIndex = -1;
    let optionButtons: HTMLButtonElement[] = [];
    let closeActive: (() => void) | null = null;

    function closePopover() {
      if (openPopover) {
        const node = openPopover;
        openPopover = null;
        node.dataset.closing = "true";
        window.setTimeout(() => node.remove(), 140);
      }
      activeSelect = null;
      activeOptionIndex = -1;
      optionButtons = [];
      closeActive = null;
      for (const entry of managed.values()) entry.trigger.setAttribute("aria-expanded", "false");
    }

    function setText(node: HTMLElement | null, value: string) {
      if (node && node.textContent !== value) node.textContent = value;
    }

    function sync(select: HTMLSelectElement, trigger: HTMLButtonElement) {
      const option = select.options[select.selectedIndex];
      const label = option?.textContent?.trim() ?? "";
      const placeholder = select.dataset.placeholder ?? "Choose an option";
      const empty = !optional(select, option);
      trigger.disabled = select.disabled;
      const labelNode = trigger.querySelector<HTMLElement>("[data-select-label]");
      setText(labelNode, label || placeholder);
      labelNode?.classList.toggle("opacity-60", empty);
      setText(trigger.querySelector<HTMLElement>("[data-select-initials]"), label ? initialsFor(label) : "E");
      const aria = select.getAttribute("aria-label") ?? (label || placeholder);
      if (trigger.getAttribute("aria-label") !== aria) trigger.setAttribute("aria-label", aria);
    }

    function optional(select: HTMLSelectElement, option: HTMLOptionElement | undefined) {
      if (!option) return false;
      if (option.value === "") return false;
      return true;
    }

    function open(select: HTMLSelectElement, trigger: HTMLButtonElement) {
      if (select.disabled) return;
      if (activeSelect === select && openPopover) {
        closePopover();
        return;
      }
      closePopover();
      activeSelect = select;
      trigger.setAttribute("aria-expanded", "true");

      const options = Array.from(select.options);
      const popover = document.createElement("div");
      popover.className = "eduman-pop glass-strong";
      popover.setAttribute("role", "listbox");
      popover.setAttribute("aria-label", select.getAttribute("aria-label") ?? "Choose an option");
      openPopover = popover;

      const searchable = options.length > 6;
      if (searchable) {
        const searchWrap = document.createElement("div");
        searchWrap.className = "eduman-pop-search";
        const searchIcon = document.createElement("span");
        searchIcon.className = "eduman-pop-search-icon";
        searchIcon.textContent = "⌕";
        const search = document.createElement("input");
        search.type = "text";
        search.placeholder = "Search…";
        search.setAttribute("aria-label", "Search options");
        searchWrap.append(searchIcon, search);
        popover.append(searchWrap);

        search.addEventListener("input", () => {
          const query = search.value.trim().toLowerCase();
          for (const button of optionButtons) {
            const label = (button.dataset.label ?? "").toLowerCase();
            button.hidden = Boolean(query) && !label.includes(query);
          }
        });
      }

      const list = document.createElement("div");
      list.className = "eduman-pop-list";
      popover.append(list);

      options.forEach((option, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "eduman-pop-option";
        button.setAttribute("role", "option");
        button.dataset.value = option.value;
        button.dataset.label = option.textContent ?? "";
        button.disabled = option.disabled && index !== select.selectedIndex;
        if (option.value === select.value) {
          button.setAttribute("aria-selected", "true");
          button.classList.add("is-selected");
        }
        button.innerHTML = `
          <span class="eduman-pop-avatar">${escapeHtml(option.value === "" ? "–" : initialsFor(option.textContent ?? ""))}</span>
          <span class="eduman-pop-text">${escapeHtml(option.textContent?.trim() ?? "")}</span>
          <span class="eduman-pop-check" aria-hidden="true">✓</span>
        `;
        button.addEventListener("click", () => {
          setNativeValue(select, option.value);
          sync(select, trigger);
          closePopover();
          trigger.focus();
        });
        list.append(button);
        optionButtons.push(button);
      });

      const rect = trigger.getBoundingClientRect();
      const width = Math.max(rect.width, 15 * 16);
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
      popover.style.width = `${Math.min(width, window.innerWidth - 16)}px`;
      popover.style.left = `${left}px`;
      popover.style.visibility = "hidden";
      document.body.append(popover);
      const height = popover.offsetHeight;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top = spaceBelow < height + 16 && rect.top > height + 16 ? rect.top - height - 6 : rect.bottom + 6;
      popover.style.top = `${Math.max(8, Math.min(top, window.innerHeight - height - 8))}px`;
      popover.style.visibility = "visible";

      activeOptionIndex = Math.max(
        0,
        optionButtons.findIndex((button) => button.classList.contains("is-selected")),
      );
      optionButtons[activeOptionIndex]?.scrollIntoView({ block: "nearest" });

      closeActive = () => closePopover();
    }

    function escapeHtml(value: string): string {
      return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function enhance(select: HTMLSelectElement) {
      if (managed.has(select)) return;
      if (select.dataset.edumanSkip === "true") return;

      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "eduman-select-trigger";
      trigger.setAttribute("aria-haspopup", "listbox");
      trigger.setAttribute("aria-expanded", "false");
      if (select.id) trigger.dataset.for = select.id;
      trigger.innerHTML = `
        <span class="eduman-select-avatar" data-select-initials aria-hidden="true">E</span>
        <span class="eduman-select-label" data-select-label></span>
        <span class="eduman-select-chevron" aria-hidden="true">▾</span>
      `;

      const originalId = select.id;
      const originalTabIndex = select.getAttribute("tabindex");
      const originalAriaHidden = select.getAttribute("aria-hidden");
      select.classList.add("eduman-select-native");
      select.tabIndex = -1;
      select.setAttribute("aria-hidden", "true");
      if (originalId) {
        // Move the id to the trigger so labels and tests target the visible control.
        trigger.id = originalId;
        select.removeAttribute("id");
      }
      select.after(trigger);

      const onTrigger = () => open(select, trigger);
      const onChange = () => sync(select, trigger);
      trigger.addEventListener("click", onTrigger);
      select.addEventListener("change", onChange);
      const form = select.form;
      const onReset = () => window.setTimeout(() => sync(select, trigger), 0);
      form?.addEventListener("reset", onReset);

      const entry: Managed = {
        trigger,
        stop: () => {
          trigger.removeEventListener("click", onTrigger);
          select.removeEventListener("change", onChange);
          form?.removeEventListener("reset", onReset);
          trigger.remove();
          // Restore the native select so a later mount can upgrade it again
          // (React Strict Mode runs effects twice in development).
          select.classList.remove("eduman-select-native");
          if (originalId) select.id = originalId;
          if (originalTabIndex === null) select.removeAttribute("tabindex");
          else select.setAttribute("tabindex", originalTabIndex);
          if (originalAriaHidden === null) select.removeAttribute("aria-hidden");
          else select.setAttribute("aria-hidden", originalAriaHidden);
        },
      };
      managed.set(select, entry);
      sync(select, trigger);
    }

    function scan() {
      for (const [select, entry] of managed) {
        if (!select.isConnected) {
          entry.stop();
          managed.delete(select);
        }
      }
      document.querySelectorAll<HTMLSelectElement>("select:not(.eduman-select-native)").forEach(enhance);
      for (const [select, entry] of managed) sync(select, entry.trigger);
    }

    function onDocumentClick(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const label = target.closest("label");
      if (label?.htmlFor) {
        const trigger = document.getElementById(label.htmlFor) as HTMLButtonElement | null;
        if (trigger?.classList.contains("eduman-select-trigger")) {
          event.preventDefault();
          const select = Array.from(managed.entries()).find(([, entry]) => entry.trigger === trigger)?.[0];
          if (select) open(select, trigger);
        }
      }
      if (!openPopover) return;
      if (openPopover.contains(target)) return;
      if (target.closest(".eduman-select-trigger")) return;
      closePopover();
    }

    function onKeyDown(event: KeyboardEvent) {
      if (!openPopover || !activeSelect) return;
      const visible = optionButtons.filter((button) => !button.hidden && !button.disabled);
      if (event.key === "Escape") {
        event.preventDefault();
        closePopover();
        managed.get(activeSelect)?.trigger.focus();
        return;
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        activeOptionIndex = (activeOptionIndex + step + visible.length) % visible.length;
        const next = visible[activeOptionIndex];
        next?.scrollIntoView({ block: "nearest" });
        optionButtons.forEach((button) => button.classList.remove("is-active"));
        next?.classList.add("is-active");
        return;
      }
      if (event.key === "Enter") {
        const active = visible[activeOptionIndex];
        if (active) {
          event.preventDefault();
          active.click();
        }
      }
    }

    // Upgrade after hydration finishes. Mutating the DOM during hydration
    // makes React throw a hydration mismatch and rebuild the tree.
    let started = false;
    const startTimer = window.setTimeout(() => {
      if (!started) return;
      observer.observe(document.body, { childList: true, subtree: true });
      scan();
    }, 400);

    // Scan on DOM changes, but disconnect while scanning so our own trigger
    // updates cannot schedule another scan in a loop.
    let scanQueued = false;
    const observer = new MutationObserver(() => {
      if (scanQueued) return;
      scanQueued = true;
      queueMicrotask(() => {
        scanQueued = false;
        observer.disconnect();
        try {
          scan();
        } finally {
          if (started) observer.observe(document.body, { childList: true, subtree: true });
        }
      });
    });
    started = true;
    document.addEventListener("click", onDocumentClick, true);
    document.addEventListener("keydown", onKeyDown);
    const onViewportChange = () => closePopover();
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, true);
    if (document.readyState === "complete") window.setTimeout(scan, 200);
    else window.addEventListener("load", () => window.setTimeout(scan, 200), { once: true });

    return () => {
      window.clearTimeout(startTimer);
      observer.disconnect();
      document.removeEventListener("click", onDocumentClick, true);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
      closeActive?.();
      for (const entry of managed.values()) entry.stop();
      managed.clear();
    };
  }, []);

  return null;
}
