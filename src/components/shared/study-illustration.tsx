export function StudyIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 360 240" className={className} aria-hidden>
      <defs>
        <linearGradient id="bk1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6d7dff" /><stop offset="1" stopColor="#8b5cf6" /></linearGradient>
        <linearGradient id="bk2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#38bdf8" /><stop offset="1" stopColor="#3d5afe" /></linearGradient>
        <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fde68a" /><stop offset="1" stopColor="#f59e0b" /></linearGradient>
      </defs>
      <ellipse cx="190" cy="214" rx="140" ry="16" fill="#000" opacity=".18" />
      <rect x="70" y="160" width="230" height="40" rx="8" fill="url(#bk2)" />
      <rect x="82" y="168" width="206" height="8" rx="4" fill="#fff" opacity=".35" />
      <rect x="90" y="122" width="200" height="38" rx="8" fill="url(#bk1)" />
      <rect x="102" y="130" width="176" height="7" rx="3.5" fill="#fff" opacity=".35" />
      <rect x="104" y="88" width="170" height="34" rx="8" fill="#1e2a78" />
      <rect x="116" y="96" width="146" height="7" rx="3.5" fill="#fff" opacity=".25" />
      <path d="M190 28 L300 66 L190 102 L80 66 Z" fill="#141c52" />
      <path d="M190 28 L300 66 L190 102 L80 66 Z" fill="none" stroke="#6d7dff" strokeWidth="2" opacity=".6" />
      <path d="M132 86 V118 Q190 142 248 118 V86 L190 106 Z" fill="#0d1340" />
      <line x1="300" y1="66" x2="300" y2="112" stroke="url(#gold)" strokeWidth="3" />
      <circle cx="300" cy="116" r="7" fill="url(#gold)" />
      {[[40, 50, 5], [330, 36, 4], [52, 140, 3], [336, 150, 5]].map(([x, y, r], i) => (
        <path key={i} d={`M${x} ${y - r * 2} L${x + r * 0.6} ${y - r * 0.6} L${x + r * 2} ${y} L${x + r * 0.6} ${y + r * 0.6} L${x} ${y + r * 2} L${x - r * 0.6} ${y + r * 0.6} L${x - r * 2} ${y} L${x - r * 0.6} ${y - r * 0.6} Z`} fill={i % 2 ? "#fbbf24" : "#a5b4fc"} opacity=".9" />
      ))}
    </svg>
  );
}
