import React from 'react';
const base = (import.meta.env.VITE_API_URL?.trim() || window.location.origin).replace(/\/$/, '');
export const profileKey = (user, p) => 'sd.public.' + (user?.uid || 'visiting') + '.' + p;
export function readSaved(key) {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}
export function remember(key, value) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* Storage is optional. */
  }
}
export async function getPublic(path, signal) {
  let r;
  try {
    r = await fetch(base + '/api/' + path, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      cache: 'no-store',
    });
    if (r.ok) return await r.json();
  } catch {
    /* Give creators a short retry message. */
  }
  throw Error(
    {
      404: 'Profile not found. Check the spelling of your handle.',
      422: 'Enter a username or handle without the profile link.',
      429: 'Too many requests. Please try again in a minute.',
    }[r?.status] || 'Couldn’t update your analytics. Please try again.',
  );
}

// Decorative vector motifs. Data charts are drawn separately from measured values.
export function Art({ platform: p }) {
  const paths = {
    youtube: 'M 32 220 C 16 112 202 249 213 86 Q 216 16 317 0',
    twitch: 'M 12 198 L 92 118 H 168 L 246 40 H 320',
    bluesky: 'M 2 117 Q 85 -5 150 105 T 318 25',
    mastodon: 'M 12 240 V 120 C 12 -80 295 0 281 139 S 102 210 104 134',
    kick: 'M 36 225 V 186 H 85 V 130 H 145 V 78 H 205 V 19 H 320',
  };
  return (
    <svg className="nx-art" viewBox="0 0 320 225" fill="none" aria-hidden="true">
      {Array.from({ length: 24 }, (_, i) => (
        <path
          key={i}
          d={paths[p]}
          transform={
            'translate(' +
            (i * 3 - 33) +
            ' ' +
            (i * 4 - 54) +
            ') rotate(' +
            (p === 'bluesky' || p === 'youtube' ? i * 1.45 : 0) +
            ' 170 112)'
          }
          stroke="currentColor"
          opacity={0.98 - i / 28}
          strokeWidth={i % 5 === 0 ? 1.8 : 1}
        />
      ))}
    </svg>
  );
}
