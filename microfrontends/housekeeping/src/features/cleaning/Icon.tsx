const DRAWINGS = {
  alert: "M12 4l9 16H3zM12 10v4M12 17v.01",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2",
  drop: "M12 3.5c3.5 4.2 6 7 6 10.5a6 6 0 0 1-12 0c0-3.5 2.5-6.3 6-10.5z",
  back: "M9 7l-5 5 5 5M4 12h11a5 5 0 0 1 0 10",
  again: "M20 5v5h-5M19.4 10a8 8 0 1 0 .6 4",
} as const;

/** `className` gives the colour of the line. */
export function Icon({ name, className }: Readonly<{ name: keyof typeof DRAWINGS; className: string }>) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`size-5 shrink-0 fill-none stroke-2 ${className}`}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={DRAWINGS[name]} />
    </svg>
  );
}
