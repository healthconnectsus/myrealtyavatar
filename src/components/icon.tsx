const paths = {
  mic: "M9 5a3 3 0 1 1 6 0v6a3 3 0 1 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1m-7 8v3m-3 0h6",
  play: "M7 4.5v15l12-7.5z",
  pause: "M8 5v14M16 5v14",
  stop: "M7 7h10v10H7z",
  photo: "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm-1 12 5-5 4 4 4-5 5 5M9 9.2a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 0 1 2.4 0",
  team: "M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 20c0-7 14-7 14 0M16 4.4a4 4 0 0 1 0 7.2M18.5 14.6c2 .7 3.5 2.5 3.5 5.4",
  chart: "M4 20V10m5.5 10V4M15 20v-8m5 8V7",
  trend: "M3 17l6-6 4 4 8-8m-6 0h6v6",
  hammer: "M13.5 7.5 4 17l3 3 9.5-9.5M11 5l3-2 7 7-3 3-7-7z",
  deck: "M3 4h18M4.5 4v11h15V4M12 15v3m-4 3 4-3 4 3",
  talk: "M20.5 12c0 4.4-3.8 7.5-8.5 7.5-1.3 0-2.5-.2-3.6-.7L4 20.5l1.2-3.8A7 7 0 0 1 3.500 12c0-4.400 3.800-7.500 8.500-7.500s8.500 3.100 8.500 7.500Z",
  send: "M5 12h13m-6-6 6 6-6 6",
  close: "M6 6l12 12M18 6 6 18",
  check: "m5 12.500 4.500 4.500L19 7",
  plus: "M12 5v14M5 12h14",
  lock: "M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3",
  link: "M10 14a4 4 0 0 0 5.700 0l3.500-3.500a4 4 0 0 0-5.700-5.700L12.300 6M14 10a4 4 0 0 0-5.700 0l-3.500 3.500a4 4 0 0 0 5.700 5.700l1.200-1.200",
  bell: "M18 9a6 6 0 0 0-12 0c0 5-2.500 6-2.500 8h17c0-2-2.500-3-2.500-8M10 20.500c1 1 3 1 4 0",
  trash: "M4.500 7h15M9 7V4h6v3M6.500 7l1 13h9l1-13",
  pencil: "m4 20 1-4.500L16 4.500l3.500 3.500L8.500 19z",
  down: "m6 9 6 6 6-6",
  prev: "m14.500 6-6 6 6 6",
  next: "m9.500 6 6 6-6 6",
  sound: "M11 5 6.500 9H3v6h3.500l4.500 4zM15 9a4 4 0 0 1 0 6M17.500 6a8 8 0 0 1 0 12",
  mute: "M11 5 6.500 9H3v6h3.500l4.500 4zM16 9.500l5 5m0-5-5 5",
  print: "M7 9V3.500h10V9M7 17H4V9h16v8h-3M7 14h10v6.500H7z",
} as const;
export type IconName = keyof typeof paths;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[name]} fill={name === "play" ? "currentColor" : "none"} />
    </svg>
  );
}
