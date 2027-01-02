import { useEffect, useState } from 'react';
import { getPublic } from './studioTools';

const interval = 10000;
function record(old, snapshot) {
  const viewers = snapshot.metrics['Live viewers'];
  const followers = snapshot.metrics.Followers;
  const timestamp = Date.parse(snapshot.checked);
  if (!Number.isFinite(timestamp) || timestamp <= old.time) return old;
  const point = { time: timestamp, viewers, followers, live: snapshot.stream?.live, start: snapshot.stream?.start };
  return {
    ...old,
    time: timestamp,
    latest: snapshot,
    first: old.first ?? followers,
    peak: viewers == null ? old.peak : Math.max(old.peak ?? 0, viewers),
    points: [...old.points.slice(-179), point],
  };
}

export function useStream(initial) {
  const { platform, handle, broadcaster } = initial;
  const stream = platform === 'twitch' || platform === 'kick';
  const [paused, pause] = useState(false);
  const [failed, fail] = useState(false);
  const [state, setState] = useState(() =>
    record({ time: 0, first: null, peak: null, points: [] }, initial),
  );
  useEffect(() => {
    setState((s) => record(s, initial));
  }, [initial]);
  useEffect(() => {
    if (!stream || paused) return;
    const path =
      platform === 'twitch'
        ? 'social/twitch/pulse?broadcaster=' + encodeURIComponent(broadcaster)
        : 'social/kick?handle=' + encodeURIComponent(handle);
    let timer, controller;
    function stop() {
      clearTimeout(timer);
      controller?.abort();
    }
    async function tick() {
      if (document.hidden) return;
      controller = new AbortController();
      const { signal } = controller;
      try {
        const fresh = await getPublic(path, signal);
        if (signal.aborted) return;
        setState((old) => record(old, fresh));
        fail(false);
      } catch {
        if (!signal.aborted) fail(true);
      } finally {
        if (!signal.aborted) timer = setTimeout(tick, interval);
      }
    }
    function visibility() {
      stop();
      if (!document.hidden) tick();
    }
    const age = Date.now() - Date.parse(initial.checked);
    if (!document.hidden) timer = setTimeout(tick, age < 0 || age >= interval ? 0 : interval - age);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [stream, paused, platform, handle, broadcaster, initial.checked]);
  const fresh = state.latest || initial;
  const data = stream
    ? { ...initial, ...fresh, metrics: { ...initial.metrics, ...fresh.metrics } }
    : initial;
  return {
    stream,
    data,
    paused,
    pause,
    failed,
    points: state.points,
    peak: state.peak,
    first: state.first,
  };
}
