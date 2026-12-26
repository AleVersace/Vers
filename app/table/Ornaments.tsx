const strokes = {
  down: "M5 8.5 12 15l7-6.5",
  up: "M5 15.5 12 9l7 6.5",
  plus: "M12 4v16M4 12h16",
  people:
    "M13.8 7.3a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 1 1 7.5 0M2.6 20v-1.6c0-3.1 3.3-5.3 7.5-5.3s7.3 2.2 7.3 5.3V20m-.8-16a3.64 3.64 0 0 1 0 7.1m2 2.9c2.2.9 3.3 2.6 3.3 4.5V20",
  book: "M12 6V21C9.4 18.1 5.9 18 2 18.7V3.9c4.37-.8 7.4-.35 10 2.1Zm0 0q3.87-3.3 10-2.1v14.8C18 18 14.6 18.1 12 21M5 8h3m8 0h3m-3 3h3",
  map: "M2 5 8 2.7l8 3.7L22 4v15l-6 2.5-8-3.7L2 20.1ZM8 2.7v15.1m8-11.4v15.1",
  scroll:
    "M17 3H6Q3 3 3 6v3h3m0-3v11a4 4 0 0 0 4 4h9q3 0 3-3v-2H10v2m8-2V6a3 3 0 0 0-3-3M9 8h6m-6 4h4",
  dice: "M12 1.6 21.3 7v10L12 22.4 2.7 17V7ZM12 5.6 5.6 16h12.8ZM12 1.6v4L2.7 7l2.9 9-2.9 1M12 22.4 5.6 16M12 22.4l6.4-6.4 2.9 1m-2.9-1 2.9-9-9.3-1.4",
  heart:
    "M12 21C9 18.5 2 13.4 2 8.4a5.4 5.4 0 0 1 10-2.75 5.4 5.4 0 0 1 10 2.75c0 5-7 10.1-10 12.6Z",
  chest: "M2 6.5h8l2 2H22V19H2zM2 10h20",
  helm: "M3 20.5h18M5.2 18l2-2v-5l-2-2L12 2l6.8 7-2 2v5l2 2M8 16h8M9 10l3-3 3 3v3l-3 2-3-2z",
  panel: "M2 3h20v18H2zM14 3v18M6 8h4M6 12h4",
  token: "M12 2 22 12 12 22 2 12ZM12 6l6 6-6 6-6-6Z",
  right: "M8.5 5 15 12 8.5 19",
};

export function TableIcon({
  name,
  size = 18,
}: {
  name: keyof typeof strokes;
  size?: number;
}) {
  return (
    <svg
      className="v-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={strokes[name]} />
    </svg>
  );
}

export function CloseMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="21"
      height="21"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3.5 3.5 7 5l4.6 5-1.6 1.6L5 7zm17 17L17 19l-4.6-5 1.6-1.6 5 4.6zm0-17L19 7l-5 4.6-1.6-1.6L17 5zm-17 17L5 17l5-4.6 1.6 1.6L7 19z" />
      <path d="m12 10.1 1.9 1.9-1.9 1.9-1.9-1.9z" />
    </svg>
  );
}

export function Portrait({
  src,
  initials,
  large = false,
  active = false,
}: {
  src?: string | null;
  initials: string;
  large?: boolean;
  active?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={`v-frame ${large ? "large" : ""} ${active ? "gold" : ""}`}
    >
      {src ? (
        // Signed campaign URLs rotate. Keep the same direct image path as the token.
        // eslint-disable-next-line @next/next/no-img-element
        <img alt="" src={src} draggable={false} />
      ) : (
        <span>{initials}</span>
      )}
    </span>
  );
}
