import React from 'react';

// Decorative chart illustration. No provider metrics are shown before selecting a profile.
export function AnalyticsSky() {
  const rise =
    'M-30 226 C65 229 76 158 155 175 S236 208 310 157 S386 99 452 122 S547 170 618 104 S693 59 750 64 S841 10 957 0';
  const lower =
    'M-20 195 C70 216 125 217 181 191 S256 106 353 159 S461 201 533 159 S615 104 701 119 S817 76 951 89';
  return (
    <div className="sky" aria-hidden="true">
      <svg viewBox="0 0 960 290" preserveAspectRatio="none" fill="none">
        <defs>
          <linearGradient id="h-line">
            <stop stopColor="#746bff" />
            <stop offset=".55" stopColor="#bc98ff" />
            <stop offset="1" stopColor="#816cff" />
          </linearGradient>
          <linearGradient id="h-floor" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#9264ff" stopOpacity=".42" />
            <stop offset="1" stopColor="#7e56ff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="h-bar" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#9597ff" stopOpacity=".48" />
            <stop offset="1" stopColor="#776dff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={rise + ' V300 H-30Z'} fill="url(#h-floor)" />
        {Array.from({ length: 41 }, (_, i) => {
          const h = 16 + i * 3 + Math.sin(i * 0.55) * 23 + Math.sin(i * 1.57) * 16;
          return (
            <rect
              key={i}
              x={i * 24}
              y={264 - h}
              rx={3}
              width={11}
              height={h}
              fill="url(#h-bar)"
              opacity={0.45}
            />
          );
        })}
        <path d={lower} stroke="#679dff" strokeWidth="1.5" opacity=".62" />
        <path d={rise} stroke="url(#h-line)" strokeWidth="2.4" className="sky-curve" pathLength={1} />
        {[
          [155, 175],
          [310, 157],
          [452, 122],
          [618, 104],
          [750, 64],
        ].map(([x, y], i) => (
          <g key={x}>
            <path d={'M' + x + ' ' + y + ' V268'} stroke="#cbb4ff" strokeDasharray="3 6" opacity=".35" />
            <circle
              cx={x}
              cy={y}
              r={11}
              fill="#b399ff"
              opacity=".16"
              className="sky-glow"
              style={{ animationDelay: i * 0.55 + 's' }}
            />
            <circle cx={x} cy={y} r={4} fill="#241755" stroke="#decfff" strokeWidth={2} />
          </g>
        ))}
      </svg>
    </div>
  );
}

export function CardGraph({ platform }) {
  const bars = [10, 14, 11, 18, 27, 21, 28, 39, 32, 27, 38, 36, 47, 57, 45, 51];
  const line = {
    youtube: 'M0 68 Q21 61 34 62 T65 49 T98 49 Q123 41 134 26 T168 28 Q177 34 198 18 T234 7',
    twitch: 'M0 65 L25 57 L39 61 L72 37 L93 49 L113 32 L129 41 L160 15 L191 30 L229 9',
    bluesky: 'M0 65 C27 65 29 39 53 43 S83 63 110 38 S157 52 177 27 S210 35 231 4',
    mastodon: 'M0 70 C30 73 47 60 60 45 S91 23 112 42 S148 53 173 34 S210 18 230 6',
    kick: 'M0 69 H22 V51 H52 V42 H89 V54 H118 V26 H157 V33 H197 V9 H230',
  }[platform];
  return (
    <svg className="card-graph" viewBox="0 0 230 87" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={'p-' + platform} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".36" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      {platform === 'twitch' || platform === 'kick' ? (
        bars.map((n, i) => (
          <rect
            key={i}
            x={i * 15}
            y={83 - n}
            width={8}
            height={n}
            rx={2}
            fill={'url(#p-' + platform + ')'}
          />
        ))
      ) : (
        <path d={line + ' V87 H0 Z'} fill={'url(#p-' + platform + ')'} />
      )}
      <path
        d={line}
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
