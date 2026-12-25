'use client'

import { Children, useEffect, useRef, useState, type ReactNode } from 'react'

/* Every PollVote screen is one page on a phone: what does not fit moves to the next page instead of scrolling.
   Same piece as the TBN app's src/components/OnePage.tsx. */
const cn = (...parts: unknown[]) => parts.filter(Boolean).join(' ')
export const screen = 'max-sm:flex max-sm:h-[100dvh] max-sm:min-h-0 max-sm:flex-col max-sm:overflow-hidden max-sm:py-3'
export const column = 'max-sm:flex max-sm:min-h-0 max-sm:w-full max-sm:flex-1 max-sm:flex-col max-sm:gap-3'

function usePhone() {
  const [phone, setPhone] = useState(false)
  useEffect(() => {
    const media = window.matchMedia('(max-width: 639px)')
    const change = () => setPhone(media.matches)
    change()
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  return phone
}

const FOOT = 52;

/** Which page each block lands on. Everything on page 0 when it all fits. */
export function packPages(heights: number[], space: number, gap: number): number[] {
  const total = heights.reduce((sum, h) => sum + h, 0) + gap * Math.max(0, heights.length - 1);
  if (total <= space) return heights.map(() => 0);
  const room = space - FOOT;
  let page = 0, used = 0;
  return heights.map((h) => {
    if (used && used + gap + h > room) { page += 1; used = 0; }
    used += (used ? gap : 0) + h;
    return page;
  });
}

/**
 * Shows as many of its children as fit in the space left, then "1 of 3" with Back and Next.
 * The parent must be a flex column with a fixed height. Fields typed into stay filled in when the page turns.
 * On wider screens it is a plain box with `className`.
 */
export function FitPages({ children, className, gap = 10, cols = 1, label = "Page", from, start = "first", show }: {
  children: ReactNode; className?: string; gap?: number; cols?: number; label?: string;
  /** Conversations open on the newest page. */
  start?: "first" | "last";
  /** Turn to the page holding this block; a new object turns again. */
  show?: { block: number };
  /** Start again at page one when this changes (a filter, a tab). */
  from?: string;
}) {
  const phone = usePhone();
  if (!phone) return <div className={className}>{children}</div>;
  return <Pages key={from} gap={gap} cols={cols} label={label} start={start} show={show}>{children}</Pages>;
}

function Pages({ children, gap, cols, label, start, show }: { children: ReactNode; gap: number; cols: number; label: string; start: "first" | "last"; show?: { block: number } }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ space: number; heights: number[] }>({ space: 0, heights: [] });
  const [page, setPage] = useState(start === "last" ? Infinity : 0);
  const all = Children.toArray(children);
  const blocks = cols === 1 ? all : Array.from({ length: Math.ceil(all.length / cols) }, (_, i) => (
    <div key={i} className="grid" style={{ gap, gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>{all.slice(i * cols, i * cols + cols)}</div>
  ));

  useEffect(() => {
    const el = box.current!;
    const read = () => setSize((old) => {
      const heights = [...el.querySelectorAll<HTMLElement>(":scope > [data-rows] > * > *")].map((n) => Math.ceil(n.getBoundingClientRect().height));
      const space = Math.floor(el.clientHeight);
      return old.space === space && old.heights.join() === heights.join() ? old : { space, heights };
    });
    const watch = new ResizeObserver(read);
    watch.observe(el);
    el.querySelectorAll(":scope > [data-rows] > * > *").forEach((n) => watch.observe(n));
    read();
    return () => watch.disconnect();
  }, [blocks.length]);

  const ready = size.space > 0 && size.heights.length === blocks.length;
  const pages = ready ? packPages(size.heights, size.space, gap) : blocks.map(() => 0);
  const last = pages.at(-1) ?? 0;
  const at = Math.min(page, last);

  const wanted = useRef(show);
  useEffect(() => {
    if (!ready || !show || wanted.current === show || pages[show.block] === undefined) return;
    wanted.current = show;
    setPage(pages[show.block]);
  });

  // A required field left empty on another page: turn to it, so the message is seen.
  useEffect(() => {
    const el = box.current!;
    const show = (event: Event) => {
      const field = event.target as HTMLInputElement;
      const row = [...el.querySelectorAll(":scope > [data-rows] > *")].findIndex((n) => n.contains(field));
      if (row < 0 || pages[row] === at) return;
      event.preventDefault();
      setPage(pages[row]);
      setTimeout(() => field.reportValidity(), 60);
    };
    el.addEventListener("invalid", show, true);
    return () => el.removeEventListener("invalid", show, true);
  });

  return (
    <div ref={box} className="flex min-h-0 flex-1 flex-col">
      <div data-rows className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-clip" style={{ gap, visibility: ready ? undefined : "hidden" }}>
        {blocks.map((block, i) => (
          <div key={i} className={cn("min-w-0 shrink-0", pages[i] !== at && "pointer-events-none invisible absolute h-0 w-full overflow-hidden")}><div className="flow-root">{block}</div></div>
        ))}
      </div>
      {last > 0 && (
        <nav aria-label={`${label} pages`} style={{ color: "var(--text)" }} className="flex h-[52px] shrink-0 items-center justify-center gap-5 text-sm font-semibold">
          <button type="button" aria-label="Previous page" disabled={at === 0} onClick={() => setPage(at - 1)} style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }} className="grid h-10 w-12 place-items-center rounded-xl border text-xl leading-none disabled:opacity-35">‹</button>
          <span aria-live="polite" className="tabular-nums">{at + 1} of {last + 1}</span>
          <button type="button" aria-label="Next page" disabled={at === last} onClick={() => setPage(at + 1)} style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }} className="grid h-10 w-12 place-items-center rounded-xl border text-xl leading-none disabled:opacity-35">›</button>
        </nav>
      )}
    </div>
  );
}

