"use client";

import { useEffect, useRef } from "react";

type SearchFieldProps = {
  id: string;
  name: string;
  defaultValue?: string;
  placeholder?: string;
  label: string;
  autoFocus?: boolean;
  /** Quiet time before the form submits. */
  delay?: number;
  className?: string;
};

/**
 * A search box that submits its form after the user stops typing, so results
 * refresh without a tap. A pending submit is cancelled by the next keystroke,
 * which avoids a queue of stale requests.
 */
export function SearchField({
  id,
  name,
  defaultValue = "",
  placeholder,
  label,
  autoFocus,
  delay = 350,
  className = "input",
}: SearchFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function cancel() {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }

  useEffect(() => cancel, []);

  return (
    <input
      ref={inputRef}
      id={id}
      name={name}
      type="search"
      defaultValue={defaultValue}
      placeholder={placeholder}
      aria-label={label}
      autoFocus={autoFocus}
      autoComplete="off"
      enterKeyHint="search"
      className={className}
      onChange={() => {
        cancel();
        const form = inputRef.current?.form;
        if (!form) return;
        timer.current = setTimeout(() => form.requestSubmit(), delay);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        cancel();
        inputRef.current?.form?.requestSubmit();
      }}
    />
  );
}
