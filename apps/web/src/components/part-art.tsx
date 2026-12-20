import { useId } from "react";

// Original illustrations for demo items. No remote image host or photo upload required.
const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const colors: Record<string, string> = {
  uno: "#1589a0",
  esp: "#242d35",
  mini: "#292e43",
  pi: "#287552",
  imu: "#224a99",
  driver: "#b52b23",
  nucleo: "#eef3eb",
  nxp: "#1c3872",
  d1: "#217eb7",
  sonar: "#1463a7",
};

export default function PartArt({ art }: { art: string | null }) {
  const id = useId().replace(/[^a-z0-9]/gi, "");
  const part = art?.split("/").pop() ?? "";
  const steel = `url(#s${id})`;
  const gold = `url(#g${id})`;
  const black = "#20292e";
  const chip = (x: number, y: number, w: number, h: number) => (
    <g transform={`translate(${x} ${y})`}>
      {range(8).map((n) => (
        <rect key={n} x={(w * n) / 8} y="-3" width={w / 14} height={h + 6} fill={steel} />
      ))}
      <rect width={w} height={h} rx="1" fill={black} stroke="#151e20" />
      <circle cx="3" cy="3" r="1" fill="#818991" />
    </g>
  );

  function board() {
    const wide = ["pi", "uno", "nxp", "nucleo", "driver"].includes(part);
    const tall = ["esp", "mini", "d1"].includes(part);
    const h = tall ? 42 : wide ? 65 : 52;
    return (
      <g
        transform={`translate(50 50) rotate(${tall ? -35 : -19}) scale(${tall ? 0.98 : 0.91} .91) translate(-42 ${-h / 2})`}
      >
        <rect y="2" width="84" height={h} rx="4" fill="#112f38" />
        <rect width="84" height={h} rx="4" fill={colors[part] ?? "#007563"} />
        <g fill="none" stroke="#def4e5" strokeWidth=".6" opacity=".56">
          {range(6).map((n) => (
            <path key={n} d={`M${9 + n * 9} 5v9l9 10v7l-5 5v${h - 38}`} />
          ))}
          <path d="M5 22h40l8-9h21M12 29h30l8 9h16M9 15h33l11 11h24" />
        </g>
        {[4, h - 4].map((y) => (
          <g key={y}>
            {wide && <rect x="11" y={y - 3} width="62" height="6" fill="#1b272a" />}
            {range(15).map((n) => (
              <circle
                key={n}
                cx={7 + n * 5}
                cy={y}
                r={wide ? 1 : 1.68}
                fill={wide ? "#f0b65b" : "#3b3722"}
                stroke={gold}
                strokeWidth="1.1"
              />
            ))}
          </g>
        ))}
        {range(5).map((n) => (
          <rect key={n} x={19 + 5 * n} y="10" height="4" width="3" fill={n % 2 ? steel : "#c9ac78"} />
        ))}
        {part === "sonar" ? (
          <>
            {[21, 63].map((x) => (
              <g key={x}>
                <circle cx={x} cy="26" r="19" fill="#24363e" />
                <circle cx={x} cy="22" r="18.6" fill={steel} />
                <circle cx={x} cy="22" r="14" fill="#17272e" stroke="#737a7c" strokeWidth="2" />
                {range(7).map((n) => (
                  <path key={n} d={`M${x - 10} ${13 + n * 3}h20`} stroke="#566167" strokeWidth=".9" />
                ))}
              </g>
            ))}
            {range(4).map((n) => (
              <rect key={n} x={33 + n * 6} y="48" width="3" height="14" fill={steel} />
            ))}
          </>
        ) : part === "pi" ? (
          <>
            <rect x="21" y="15" width="26" height="25" rx="2" fill={steel} />
            {chip(15, 44, 21, 12)}
            {[6, 26, 44].map((y) => (
              <rect key={y} x="63" y={y} width="24" height="16" rx="2" fill={steel} stroke="#677d87" />
            ))}
            <rect x="50" y="21" width="8" height="24" fill="#16292c" />
            <rect x="2" y="32" width="10" height="20" fill={steel} />
          </>
        ) : part === "driver" ? (
          <>
            <rect x="22" y="6" width="40" height="39" fill="#1b242b" />
            {range(7).map((n) => (
              <rect key={n} x={25 + 5 * n} y="6" width="2" height="39" fill="#556371" />
            ))}
            {[3, 67].map((x) => (
              <rect key={x} x={x} y="19" width="14" height="27" fill="#3282bc" />
            ))}
            <rect x="24" y="49" width="34" height="14" fill="#3282bc" />
          </>
        ) : tall ? (
          <>
            <rect x="38" y="8" width="42" height="26" rx="1" fill="#141b21" />
            <rect x="39" y="9" width="29" height="24" rx="1" fill={steel} />
            <path d="M43 15h16m-16 4h11m-10 9h18" stroke="#61737a" strokeWidth="1.2" />
            <path d="M70 11v18h3V12h3v17h3V12" stroke={gold} strokeWidth="2" fill="none" />
            {chip(19, 15, 12, 11)}
            <rect x="-3" y="13" width="16" height="15" rx="2" fill={steel} />
            <rect x="5" y="7" width="6" height="4" fill={steel} />
            <rect x="5" y="31" width="6" height="4" fill={steel} />
          </>
        ) : (
          <>
            {part === "uno" ? (
              <>
                {chip(25, 37, 48, 11)}
                <path
                  d="M32 22c0-11 17-11 25 0s24 10 24 0-15-11-24 0-25 11-25 0"
                  fill="none"
                  stroke="white"
                  strokeWidth="3"
                  transform="translate(14 4) scale(.73)"
                />
                <rect x="-3" y="44" width="22" height="14" fill={black} />
              </>
            ) : (
              chip(31, 15, 26, 23)
            )}
            <rect x="-2" y="10" width="21" height="17" rx="2" fill={steel} />
            <circle cx="10" cy="34" r="4" fill="#e54e54" stroke={steel} strokeWidth="2" />
            <path d="M63 14h12m-12 4h12m-12 4h9m-8 6h10" stroke="#dfdfc3" strokeWidth="1.7" />
          </>
        )}
      </g>
    );
  }

  function picture() {
    if (part === "meter")
      return (
        <g transform="rotate(14 50 50)">
          <rect x="23" y="7" width="54" height="86" rx="7" fill="#f3a519" />
          <rect x="29" y="12" width="42" height="76" rx="4" fill={black} />
          <rect x="33" y="16" width="34" height="17" rx="1" fill="#c5d3bb" />
          <circle
            cx="50"
            cy="55"
            r="16"
            fill="#30383d"
            stroke="white"
            strokeDasharray="1 3"
            strokeWidth="3"
          />
          <path d="M44 45l13 20" stroke="#79818a" strokeWidth="7" />
          <circle cx="40" cy="80" r="4" fill="#ef4937" />
          <circle cx="59" cy="80" r="4" fill="#768989" />
        </g>
      );
    if (part === "resistor")
      return (
        <g transform="rotate(-35 50 50)">
          {[32, 50, 68].map((y) => (
            <g key={y}>
              <path d={`M4 ${y}h92`} stroke="#8e9aab" strokeWidth="2.5" />
              <rect x="27" y={y - 7} width="45" height="14" rx="6" fill="#e5bc84" stroke="#b4875c" />
              {["#874322", black, "#dd682c", gold].map((fill, i) => (
                <rect key={i} x={34 + i * 9} y={y - 7} width="4" height="14" fill={fill} />
              ))}
            </g>
          ))}
        </g>
      );
    if (part === "bread")
      return (
        <g transform="rotate(-29 50 50)">
          <rect x="4" y="25" width="92" height="50" rx="3" fill="white" stroke="#aab3bc" strokeWidth="2" />
          {[30, 69].map((y) => (
            <path key={y} d={`M8 ${y}h84`} stroke={y === 30 ? "#cc4946" : "#2e6cac"} strokeWidth="2" />
          ))}
          {[36, 41, 46, 53, 58, 63].map((y) => (
            <path key={y} d={`M8 ${y}h84`} stroke="#76828d" strokeWidth="2" strokeDasharray="2 3" />
          ))}
        </g>
      );
    if (part === "servo")
      return (
        <g transform="rotate(-20 50 50)">
          <path d="M50 57q60 20 5 33" fill="none" stroke="#db672b" strokeWidth="5" />
          <rect x="20" y="34" width="56" height="43" rx="4" fill="#285ea5" />
          <rect x="11" y="41" width="74" height="8" fill="#1e4b8c" />
          <rect x="29" y="52" width="37" height="18" fill={black} />
          <rect x="34" y="20" width="14" height="17" fill={steel} />
          <path d="M15 19h58" stroke="#c7ccd0" strokeWidth="7" strokeLinecap="round" />
        </g>
      );
    if (part === "robot")
      return (
        <g transform="rotate(23 50 50)">
          <rect x="24" y="12" width="52" height="77" rx="14" fill="#e4ad48" />
          {[8, 72].map((x) => (
            <rect key={x} x={x} y="21" width="20" height="37" rx="5" fill={black} />
          ))}
          <rect x="32" y="24" width="36" height="40" fill="#1a8a78" />
          {chip(37, 31, 20, 12)}
          <circle cx="50" cy="76" r="10" fill={steel} />
        </g>
      );
    return board();
  }
  return (
    <svg viewBox="0 0 100 100" className="part-art" aria-hidden="true">
      <defs>
        <linearGradient id={`s${id}`} x2=".65" y2="1">
          <stop stopColor="#94a7ad" />
          <stop offset=".45" stopColor="#f7f8f6" />
          <stop offset="1" stopColor="#75868c" />
        </linearGradient>
        <linearGradient id={`g${id}`}>
          <stop stopColor="#b47c23" />
          <stop offset=".6" stopColor="#ffe6a0" />
          <stop offset="1" stopColor="#ce9a38" />
        </linearGradient>
      </defs>
      {picture()}
    </svg>
  );
}
