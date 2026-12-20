// Decorative diagrams, independent of lab data.
export function Vision() {
  const rows = [-2, -1, 0, 1, 2];
  return (
    <>
      {rows.map((i) => (
        <g key={i}>
          {rows.map((j) => (
            <path key={j} d={`M102 ${62 + i * 17} L199 ${62 + j * 25} L298 ${62 + i * 17}`} opacity=".33" />
          ))}
        </g>
      ))}
      {[102, 199, 298].map((x) => (
        <g key={x}>
          {rows.map((i) => (
            <circle
              key={i}
              cx={x}
              cy={62 + i * (x === 199 ? 25 : 17)}
              r="5"
              fill="var(--tint)"
              strokeWidth="2.5"
            />
          ))}
        </g>
      ))}
      <circle cx="199" cy="62" r="10" fill="currentColor" />
      <circle cx="199" cy="62" r="16" opacity=".6" />
    </>
  );
}
export function Motion() {
  return (
    <g strokeWidth="2.5" strokeLinejoin="round">
      <path d="M70 102H330M116 98Q155 -55 302 66" strokeDasharray="4 6" opacity=".5" />
      <path
        d="M109 100L115 87H162L168 100ZM132 76L181 20L196 32L149 86ZM190 31L270 58L275 45L193 16Z"
        fill="currentColor"
        fillOpacity=".17"
      />
      <path d="M259 62L252 74L258 83M279 63L284 74L278 83M257 62H280" />
      {[
        [141, 79, 15],
        [188, 24, 14],
        [269, 52, 10],
      ].map(([x, y, r]) => (
        <g key={x}>
          <circle cx={x} cy={y} r={r} fill="var(--tint)" />
          <circle cx={x} cy={y} r={r / 2} fill="currentColor" />
        </g>
      ))}
      <path d="M260 87L268 82L276 87V96L268 101L260 96Z" fill="currentColor" />
    </g>
  );
}
export function Chip() {
  return (
    <g strokeWidth="2">
      {[0, 90, 180, 270].map((angle) => (
        <g key={angle} transform={`rotate(${angle} 200 62)`}>
          {[-2, -1, 0, 1, 2].map((i) => (
            <g key={i}>
              <path
                d={`M230 ${62 + i * 10}h14l${i === 0 ? 30 : 16} ${i * 10}h${i === 0 ? 32 : 20 - Math.abs(i) * 4}`}
              />
              <circle cx={i === 0 ? 310 : 284 - Math.abs(i) * 4} cy={62 + i * 20} r="4" fill="var(--tint)" />
            </g>
          ))}
        </g>
      ))}
      <rect x="168" y="30" width="64" height="64" rx="7" fill="var(--tint)" strokeWidth="3" />
      <rect x="179" y="41" width="42" height="42" rx="3" fill="currentColor" fillOpacity=".2" />
      <path d="M190 56H210M190 62H210M190 68H210" strokeWidth="3" />
    </g>
  );
}
