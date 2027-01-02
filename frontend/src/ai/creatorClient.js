const base = (import.meta.env.VITE_API_URL?.trim() || window.location.origin).replace(/\/$/, '');
export const formatNumber = (n) =>
  n == null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: 1 });
export const shortTime = (n) => new Date(n).toLocaleTimeString('en-GB');
export async function analyze(kind, input, signal) {
  let response;
  try {
    response = await fetch(base + '/api/ai/' + kind, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
      cache: 'no-store',
    });
    if (response.ok) return await response.json();
  } catch {
    /* Only show creator-facing messages. */
  }
  throw Error(
    {
      413: 'This sample is too large. Try a shorter selection.',
      422: 'Check your sample and try again.',
      404: 'This conversation is unavailable. Try another post.',
      429: 'Please wait a moment and try again.',
    }[response?.status] || 'Couldn’t analyze this sample. Please try again.',
  );
}
export function snapshot(data, points) {
  const stream = data.stream;
  const subset = [];
  // Do not join intervals from different streams, offline periods or sleeping tabs.
  for (let i = points.length - 1; i >= 0; i--) {
    const point = points[i];
    if (
      !point.live ||
      point.start !== stream?.start ||
      point.viewers == null ||
      (points[i + 1] && points[i + 1].time - point.time > 45000)
    )
      break;
    subset.unshift({ time: point.time, viewers: point.viewers });
  }
  return {
    platform: data.platform,
    posts: data.posts.slice(0, 12).map(({ text, metrics }) => ({ text, metrics })),
    title: stream?.title || '',
    category: stream?.category || '',
    live: stream?.live,
    points: subset,
  };
}
