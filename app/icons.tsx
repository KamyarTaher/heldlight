const paths = {
  sun: "M12 1V5M12 19v4M1 12h4M19 12h4M4.2 4.2 7 7M17 17l2.8 2.8M4.2 19.8 7 17M17 7l2.8-2.8M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8Z",
  scissors: "M8 7a3 3 0 1 0-6 0 3 3 0 1 0 6 0M8 17a3 3 0 1 0-6 0 3 3 0 1 0 6 0M7.3 9 21 20M7.3 15 21 4",
  link: "M10 13a5 5 0 0 0 7.6.5l3-3a5 5 0 0 0-7.1-7.1L12 5M14 11a5 5 0 0 0-7.6-.5l-3 3a5 5 0 0 0 7.1 7.1L12 19",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  print: "M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1",
  ridge: "M1 19 7 10l2.5 3.4L15 5l8 14H1ZM12 10l3 2 2.8-2M4 4v4M2 6h4",
  coast: "M5 14a7 7 0 0 1 14 0M2 14h20M5 18h14M9 21h6M12 2v2M3 5l2 2M21 5l-2 2",
  twins:
    "M8 3 9.8 9.8 15 12l-5.2 2.2L8 21l-1.8-6.8L1 12l5.2-2.2ZM18 3l1.3 4L23 8.5 19.3 10 18 14l-1.3-4L13 8.5 16.7 7Z",
  bloom:
    "M12 12V22M12 19q-7 0-8-5 6 0 8 5ZM12 21q7 0 8-5-6 0-8 5ZM12 12Q6 12 6 4l4 2 2-4 2 4 4-2q0 8-6 8Z",
  check: "m5 12 4 4L20 5",
  move: "M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3",
  undo: "M4 10h11a5 5 0 1 1 0 10H9M9 5l-5 5 5 5",
  arrow: "M3 12h18m-7-7 7 7-7 7",
  drop: "M3 5h18v5H3zM12 12v10m-4-4 4 4 4-4",
  tear: "M4 4h16v16H4zM4 12l4-2 4 4 4-3 4 1",
  layers: "M12 3 2 8l10 5 10-5-10-5ZM2 13l10 5 10-5M2 18l10 5 10-5",
};

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
