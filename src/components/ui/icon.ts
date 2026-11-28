// Shared Lucide settings (decision CD1.3): 14 px, a true 1.5 px stroke at any size, colour from
// currentColor, hidden from screen readers. Spread onto every Lucide icon: <X {...iconProps} />.
export const iconProps = {
  size: 14,
  strokeWidth: 1.5,
  absoluteStrokeWidth: true,
  'aria-hidden': true,
} as const;
