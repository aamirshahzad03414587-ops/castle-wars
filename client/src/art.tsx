export function CastleArt({ level = 1 }: { level?: number }) {
  const towers = Math.min(5, 1 + Math.floor(level / 2));
  return (
    <svg className="castle-hero" viewBox="0 0 640 280" role="img" aria-label="Your castle">
      <defs>
        <linearGradient id="sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#2a2040" />
          <stop offset="1" stopColor="#6a3a2c" />
        </linearGradient>
        <linearGradient id="stone" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#6d6258" />
          <stop offset="1" stopColor="#3c342e" />
        </linearGradient>
      </defs>
      <rect width="640" height="280" fill="url(#sky)" rx="18" />
      <circle cx="520" cy="58" r="22" fill="#f3e2c2" opacity="0.85" />
      <path d="M0 210 C120 180 180 230 320 200 C460 170 520 220 640 190 V280 H0 Z" fill="#1c3a32" />
      <path d="M0 230 C140 210 240 250 640 214 V280 H0 Z" fill="#14241e" />
      {Array.from({ length: towers }, (_, index) => {
        const x = 150 + index * 78;
        const h = 90 + (index % 2) * 28 + level * 2;
        return (
          <g key={index}>
            <rect x={x} y={200 - h} width="58" height={h} fill="url(#stone)" />
            <path d={`M${x - 4} ${200 - h} h66 v12 h-10 v-8 h-10 v8 h-10 v-8 h-10 v8 h-10 v-8 h-16 z`} fill="#d7c4a4" />
            <rect x={x + 22} y={200 - h + 28} width="12" height="18" fill="#f0c36a" opacity="0.8" />
          </g>
        );
      })}
      <rect x="300" y="150" width="70" height="80" fill="#4a4038" />
      <path d="M292 150 h86 v14 h-12 v-8 h-14 v8 h-14 v-8 h-14 v8 h-14 v-8 h-18 z" fill="#e6c27a" />
      <rect x="324" y="188" width="22" height="42" fill="#1a120e" />
      <path d="M70 214 h500" stroke="#e6c27a" strokeOpacity="0.3" />
    </svg>
  );
}
