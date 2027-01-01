const star = (x: number, y: number, r: number) =>
  `M${x} ${y - r}Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y}Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r}Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y}Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}Z`;

export default function Confetti({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 190 130" className={className} aria-hidden="true" focusable="false">
      <path d={`${star(34, 36, 15)}${star(138, 62, 9)}${star(66, 104, 7)}`} fill="var(--sun-400)" />
      <path d={star(92, 24, 7)} fill="var(--paper-50)" />
      <g fill="none" strokeWidth="5" strokeLinecap="round">
        <path d="M66 58q7-9 14 0t14 0" stroke="var(--orange-500)" />
        <path d="m122 20 9 9" stroke="var(--blue-500)" />
        <path d="m20 78 5 11" stroke="var(--blue-500)" />
        <path d="m168 26-4 10" stroke="var(--orange-500)" />
      </g>
      <circle cx="104" cy="88" r="4" fill="var(--sage-500)" />
      <circle cx="12" cy="14" r="4" fill="var(--orange-500)" />
      <circle cx="160" cy="90" r="3" fill="var(--paper-50)" />
    </svg>
  );
}
