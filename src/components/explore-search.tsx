"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

/**
 * Search box for /explore. A plain GET form (works without JS); with JS it also
 * updates the URL as you type, debounced, keeping the other filters.
 */
export function ExploreSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [value, setValue] = useState(params.get("q") ?? "");
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>();

  // Keep the box in sync when navigating with back/forward.
  useEffect(() => setValue(params.get("q") ?? ""), [params]);

  function navigate(q: string) {
    const next = new URLSearchParams(params);
    if (q.trim()) next.set("q", q.trim());
    else next.delete("q");
    next.delete("page");
    startTransition(() => router.replace(`${pathname}?${next}`, { scroll: false }));
  }

  return (
    <search>
      <form
        action="/explore"
        method="GET"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          clearTimeout(timer.current);
          navigate(value);
        }}
        className="relative"
      >
        {/* Preserve active filters on a no-JS submit. */}
        {[...params.entries()]
          .filter(([k]) => k !== "q" && k !== "page")
          .map(([k, v], i) => (
            <input key={`${k}-${i}`} type="hidden" name={k} value={v} />
          ))}
        <label htmlFor="explore-q" className="sr-only">
          Search assets
        </label>
        <svg
          aria-hidden
          viewBox="0 0 16 16"
          className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <circle cx="7" cy="7" r="4.5" />
          <path d="m10.5 10.5 3 3" />
        </svg>
        <input
          id="explore-q"
          name="q"
          type="search"
          value={value}
          placeholder="Search trees, robots, low-poly…"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          maxLength={100}
          onChange={(e) => {
            const q = e.target.value;
            setValue(q);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => navigate(q), 250);
          }}
          className="hairline h-8 w-full rounded-control bg-raised pl-8 pr-8 text-sm placeholder:text-muted/70 [&::-webkit-search-cancel-button]:hidden"
        />
        <span
          aria-hidden
          className={`absolute right-2.5 top-1/2 size-3 -translate-y-1/2 rounded-full border border-muted/40 border-t-accent transition-opacity ${
            pending ? "animate-spin opacity-100" : "opacity-0"
          }`}
        />
        <button type="submit" className="sr-only">
          Search
        </button>
      </form>
    </search>
  );
}
