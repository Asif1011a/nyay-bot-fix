/** An open C standing on a line. The line is the highlighter. */
export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5" lang="en">
      <svg viewBox="0 0 24 24" className="size-7" aria-hidden="true" fill="none">
        <path d="M18.2 5.4a7.6 7.6 0 1 0 0 9.8" stroke="currentColor" strokeWidth="3.4" />
        <path d="M2 21.6h20" stroke="var(--mark)" strokeWidth="3.4" />
      </svg>
      <span className="pt-0.5 max-[22rem]:hidden text-[1.5rem] leading-none font-[680] tracking-[-0.03em]">Clearstand</span>
    </span>
  );
}
