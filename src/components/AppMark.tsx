// The PortSleuth brand mark from the design handoff: a magnifier with two accent dots. Custom
// SVG, not a Lucide icon (decision CD1.3); also the future window and installer icon.
export function AppMark() {
  return (
    <svg
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden="true"
      className="size-[18px] shrink-0 text-fg"
    >
      <circle cx="8" cy="8" r="5.75" stroke="currentColor" strokeWidth="1.5" />
      <path d="M12.3 12.3 16 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="8" cy="6.2" r="1.1" className="fill-primary" />
      <circle cx="8" cy="9.8" r="1.1" className="fill-primary" />
    </svg>
  );
}
