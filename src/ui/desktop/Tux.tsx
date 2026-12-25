export function Tux() {
  return (
    <div
      aria-hidden="true"
      className="dx-tux pointer-events-none absolute right-4 bottom-4 hidden flex-col items-center gap-2 font-mono text-[#39ff14] md:flex"
    >
      <svg viewBox="0 0 120 150" className="dx-tux-art h-44 w-auto" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
        <path d="M60 6 C32 6 20 30 20 60 C20 84 14 98 16 116 C18 134 40 142 60 142 C80 142 102 134 104 116 C106 98 100 84 100 60 C100 30 88 6 60 6 Z" fill="#050a06" />
        <path d="M20 84 Q6 96 12 116 Q22 108 26 96 Z" fill="#050a06" />
        <path d="M100 84 Q114 96 108 116 Q98 108 94 96 Z" fill="#050a06" />
        <path d="M60 46 C44 46 36 64 36 92 C36 118 46 132 60 132 C74 132 84 118 84 92 C84 64 76 46 60 46 Z" fill="#0c2a12" stroke="none" />
        <rect x="28" y="38" width="28" height="16" rx="5" fill="#000" />
        <rect x="64" y="38" width="28" height="16" rx="5" fill="#000" />
        <path d="M56 44 H64" />
        <path d="M32 42 L40 42" stroke="#9dff8a" strokeWidth="1.5" />
        <path d="M54 62 Q60 68 66 62 L62 70 Q60 72 58 70 Z" fill="currentColor" stroke="none" />
        <path d="M36 140 Q32 148 42 148 L54 146 L52 141 Z" fill="currentColor" stroke="none" />
        <path d="M84 140 Q88 148 78 148 L66 146 L68 141 Z" fill="currentColor" stroke="none" />
      </svg>
      <span className="text-[11px] tracking-wide whitespace-nowrap">
        tux@devexe:~$ <span className="dx-cursor">_</span>
      </span>
    </div>
  );
}
