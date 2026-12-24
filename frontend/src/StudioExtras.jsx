import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Line, Bar, Doughnut } from 'react-chartjs-2';
import 'chart.js/auto';
import {
  ArrowUpRight,
  Trophy,
  ThumbsUp,
  Eye,
  Play,
  MessageCircle,
  Users,
  Video,
  Pencil,
  X,
  Check,
  ArrowRight,
  TrendingUp,
  CircleDollarSign,
  Calculator,
  BarChart3,
  Pause,
  MessagesSquare,
  RotateCcw,
} from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL?.trim();
const motionOff = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const num = (n) => (n == null ? '—' : Number(n).toLocaleString('en-US'));
const compact = (n) =>
  n == null
    ? '—'
    : Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
const money = (n) => '$' + num(Math.round(n));
const date = (d) =>
  d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const clock = (d) =>
  d
    ? new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '';
const signed = (n) => (n > 0 ? '+' : '') + num(n);

function Count({ value, format = num }) {
  const ref = useRef(null);
  const current = useRef(value);
  useEffect(() => {
    const start = current.current;
    const node = ref.current;
    if (start === value || start == null || value == null || motionOff()) {
      current.current = value;
      node.textContent = format(value);
      return;
    }
    const at = performance.now();
    let id;
    function animate(t) {
      const p = Math.min(1, Math.max(0, (t - at) / 620));
      current.current = Math.round(start + (value - start) * (1 - (1 - p) ** 4));
      node.textContent = format(current.current);
      if (p < 1) id = requestAnimationFrame(animate);
    }
    node.textContent = format(start);
    id = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(id);
  }, [value, format]);
  return (
    <span ref={ref} aria-label={format(value)}>
      {format(value)}
    </span>
  );
}

function Odometer({ value }) {
  if (value == null) return <span>—</span>;
  const formatted = num(value);
  if (motionOff()) return <span>{formatted}</span>;
  const chars = formatted.split('');
  return (
    <span className="sd-odo" aria-label={formatted}>
      {chars.map((ch, idx) =>
        /\d/.test(ch) ? (
          <span className="sd-odo-col" key={chars.length - idx} aria-hidden="true">
            <span
              className="sd-odo-strip"
              style={{ transform: `translateY(-${Number(ch) * 10}%)` }}
            >
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                <span className="sd-odo-digit" key={d}>
                  {d}
                </span>
              ))}
            </span>
          </span>
        ) : (
          <span className="sd-odo-sep" key={'sep-' + (chars.length - idx)} aria-hidden="true">
            {ch}
          </span>
        ),
      )}
    </span>
  );
}

function toValidCount(val) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

async function fetchLiveProvider(provider, channelId, signal) {
  const id = encodeURIComponent(channelId);
  if (provider === 'socialcounts') {
    const res = await fetch(`https://api.socialcounts.org/youtube-live-subscriber-count/${id}`, {
      signal,
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const count = toValidCount(data?.est_sub ?? data?.API_sub);
    if (!count) throw new Error('empty');
    return { count, estimated: Boolean(toValidCount(data?.est_sub)), source: 'socialcounts' };
  }
  if (provider === 'mixerno') {
    const res = await fetch(`https://mixerno.space/api/youtube-channel-counter/user/${id}`, {
      signal,
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const counts = Array.isArray(data?.counts) ? data.counts : [];
    const subItem = counts.find((c) => c?.value === 'subscribers') || counts[0];
    const count = toValidCount(subItem?.count);
    if (!count) throw new Error('empty');
    return { count, estimated: true, source: 'mixerno' };
  }
  if (provider === 'backend' && API_URL) {
    const res = await fetch(`${API_URL.replace(/\/$/, '')}/api/live/${id}`, { signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const count = toValidCount(data?.subscribers);
    if (!count) throw new Error('empty');
    return { count, estimated: Boolean(data?.estimated), source: data?.source || 'backend' };
  }
  throw new Error('unavailable');
}

function useLiveSubscribers(channelId, fallbackCount, disabled) {
  const [live, setLive] = useState({
    count: fallbackCount,
    estimated: false,
    delta: 0,
    sessionGain: 0,
    updatedAt: null,
  });
  const prevRef = useRef(null);
  const startRef = useRef(null);
  const preferredRef = useRef('socialcounts');

  useEffect(() => {
    prevRef.current = null;
    startRef.current = null;
    setLive({
      count: fallbackCount,
      estimated: false,
      delta: 0,
      sessionGain: 0,
      updatedAt: null,
    });
  }, [channelId]);

  useEffect(() => {
    if (!channelId || disabled) return;
    let active = true;
    let timer;
    let controller;

    async function poll() {
      if (!active || document.hidden) return;
      controller = new AbortController();
      const order = [
        preferredRef.current,
        ...['socialcounts', 'mixerno', 'backend'].filter((p) => p !== preferredRef.current),
      ];

      let result = null;
      for (const provider of order) {
        if (!active) return;
        try {
          const timeout = AbortSignal.timeout(5000);
          result = await fetchLiveProvider(
            provider,
            channelId,
            AbortSignal.any([controller.signal, timeout]),
          );
          preferredRef.current = provider;
          break;
        } catch {
          // Try next provider
        }
      }

      if (!active) return;

      if (result?.count != null) {
        const next = result.count;
        if (prevRef.current == null) {
          prevRef.current = next;
          startRef.current = next;
          setLive({
            count: next,
            estimated: result.estimated,
            delta: 0,
            sessionGain: 0,
            updatedAt: new Date().toISOString(),
          });
        } else {
          const diff = next - prevRef.current;
          prevRef.current = next;
          setLive({
            count: next,
            estimated: result.estimated,
            delta: diff,
            sessionGain: next - startRef.current,
            updatedAt: new Date().toISOString(),
          });
        }
      }

      if (active) timer = setTimeout(poll, 2500);
    }

    poll();

    function onVisibility() {
      if (!document.hidden && active) {
        clearTimeout(timer);
        poll();
      }
    }
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      active = false;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [channelId, disabled]);

  return {
    ...live,
    count: live.count ?? fallbackCount,
  };
}

function nextGoal(n) {
  const step = n < 100 ? 10 : n < 1000 ? 100 : 10 ** (Math.floor(Math.log10(n)) - 1);
  return (Math.floor(n / step) + 1) * step;
}
function savedGoal(key, count) {
  try {
    const n = Number(localStorage.getItem(key));
    if (Number.isSafeInteger(n) && n > 0) return n;
  } catch {
    /* storage may be disabled */
  }
  return nextGoal(count);
}

function useGoal(key, count) {
  const [goal, setGoal] = useState(null);
  const [hit, setHit] = useState(null);
  const previous = useRef(null);
  useEffect(() => {
    if (count == null) return;
    if (goal == null) {
      previous.current = count;
      setGoal(savedGoal(key, count));
      return;
    }
    try {
      localStorage.setItem(key, String(goal));
    } catch {
      /* keep goal in memory */
    }
    if (previous.current != null && previous.current < goal && count >= goal) setHit(goal);
    previous.current = count;
  }, [key, goal, count]);
  useEffect(() => {
    if (hit == null) return;
    const timer = setTimeout(() => setHit(null), 5800);
    return () => clearTimeout(timer);
  }, [hit]);
  return {
    goal: goal ?? nextGoal(count || 0),
    hit,
    hide: () => setHit(null),
    save: (g) => {
      previous.current = count;
      setGoal(g);
      setHit(null);
    },
  };
}

function Celebration({ hit, hide }) {
  if (!hit) return null;
  return (
    <div className="sd-hit" role="status">
      <Trophy size={26} />
      <div>
        <b>{num(hit)} subscribers!</b>
        <p>You reached your channel goal.</p>
      </div>
      <button onClick={hide} aria-label="Dismiss milestone">
        <X size={17} />
      </button>
      {Array.from({ length: 28 }, (_, i) => (
        <i
          aria-hidden="true"
          key={i}
          style={{
            '--i': i,
            '--dx': Math.sin(i * 29) * 195 + 'px',
            '--dy': -35 - (i % 7) * 16 + 'px',
            background: ['#9b8aff', '#5ae6bf', '#ffcb70', '#f98cb6'][i % 4],
          }}
        />
      ))}
    </div>
  );
}

function Goal({ count, goal, save }) {
  const [edit, setEdit] = useState(false);
  const pct = Math.min(100, (count / goal) * 100);
  const reached = count >= goal;
  if (count == null)
    return <div className="sd-card sd-empty">This channel hides its subscriber count.</div>;
  return (
    <section className={'sd-card sd-goal' + (reached ? ' reached' : '')}>
      <div className="sd-medal">
        <Trophy size={22} />
      </div>
      <div className="sd-goal-text">
        <div className="sd-row">
          <strong>
            {reached ? 'Goal reached' : 'Next milestone'} · {num(goal)}
          </strong>
          <span>{reached ? '100' : Math.min(99.9, pct).toFixed(1)}%</span>
        </div>
        <div
          className="sd-track"
          role="progressbar"
          aria-label="Subscriber goal"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <i style={{ width: pct + '%' }} />
        </div>
        <p>{reached ? 'Ready for a new goal?' : num(goal - count) + ' more subscribers to go'}</p>
      </div>
      {edit ? (
        <form
          className="sd-edit"
          onSubmit={(e) => {
            e.preventDefault();
            const value = Number(e.currentTarget.elements.targetCount.value);
            if (Number.isSafeInteger(value) && value > count) {
              save(value);
              setEdit(false);
            }
          }}
        >
          <input
            type="number"
            name="targetCount"
            aria-label="New subscriber goal"
            min={count + 1}
            max="999999999999"
            step="1"
            required
            autoFocus
            defaultValue={reached ? nextGoal(count) : goal}
          />
          <button aria-label="Save goal">
            <Check size={18} />
          </button>
          <button type="button" aria-label="Cancel goal edit" onClick={() => setEdit(false)}>
            <X size={18} />
          </button>
        </form>
      ) : (
        <button className="sd-action" onClick={() => setEdit(true)}>
          <Pencil size={14} />
          {reached ? 'New goal' : 'Edit goal'}
        </button>
      )}
    </section>
  );
}

const chartStyle = {
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: 'index', intersect: false },
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: '#171829',
      borderColor: '#434457',
      borderWidth: 1,
      padding: 12,
      cornerRadius: 10,
      titleColor: '#f5f3ff',
      bodyColor: '#e5e6f3',
      displayColors: false,
    },
  },
};

function Trend({ history }) {
  const [limit, setLimit] = useState(15);
  const rows = useMemo(() => history.slice(-limit), [history, limit]);
  const chart = useMemo(() => {
    const t = rows.map((row) => new Date(row.timestamp));
    const values = rows.map((row) => Number(row.subscribers));
    const delta = values.slice(1).map((n, i) => n - values[i]);
    const sameDay = t.every((d) => d.toDateString() === t[0]?.toDateString());
    const labels = t.map((d) =>
      d.toLocaleString(
        'en-US',
        sameDay ? { hour: 'numeric', minute: '2-digit' } : { month: 'short', day: 'numeric' },
      ),
    );
    const settings = (bar) => ({
      ...chartStyle,
      animation: motionOff()
        ? false
        : {
            duration: 650,
            easing: 'easeOutQuart',
            delay: (ctx) => (ctx.type === 'data' && ctx.mode === 'default' ? ctx.dataIndex * 32 : 0),
          },
      plugins: {
        ...chartStyle.plugins,
        tooltip: {
          ...chartStyle.plugins.tooltip,
          callbacks: {
            title: (items) => t[items[0].dataIndex + (bar ? 1 : 0)].toLocaleString(),
            label: (item) =>
              bar ? signed(item.parsed.y) + ' subscribers' : num(item.parsed.y) + ' subscribers',
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: {
            color: '#a4aac3',
            maxRotation: 0,
            autoSkip: true,
            maxTicksLimit: 5,
            font: { size: 11 },
            padding: 8,
          },
        },
        y: {
          beginAtZero: bar,
          grace: '10%',
          border: { display: false },
          ticks: {
            precision: 0,
            maxTicksLimit: 5,
            color: '#a4aac3',
            padding: 7,
            callback: (v) => (Math.abs(v) >= 10000000 ? compact(v) : num(v)),
          },
          grid: { color: (ctx) => (bar && ctx.tick.value === 0 ? '#575b75' : '#ffffff10') },
        },
      },
    });
    return {
      line: {
        labels,
        datasets: [
          {
            label: 'Subscribers',
            data: values,
            tension: 0.32,
            cubicInterpolationMode: 'monotone',
            fill: true,
            pointRadius: values.length > 8 ? 2 : 3,
            pointHoverRadius: 5,
            pointBackgroundColor: '#c7b9ff',
            borderWidth: 2.5,
            borderColor: '#ab94ff',
            backgroundColor: ({ chart }) => {
              if (!chart.chartArea) return 'transparent';
              const g = chart.ctx.createLinearGradient(
                0,
                chart.chartArea.top,
                0,
                chart.chartArea.bottom,
              );
              g.addColorStop(0, '#936aff60');
              g.addColorStop(1, '#936aff00');
              return g;
            },
          },
        ],
      },
      bar: {
        labels: labels.slice(1),
        datasets: [
          {
            label: 'Change',
            data: delta,
            borderRadius: 6,
            maxBarThickness: 32,
            barPercentage: 0.81,
            backgroundColor: (ctx) => {
              const { chart, parsed } = ctx;
              if (!chart.chartArea || !parsed) return '#5eead4';
              const g = chart.ctx.createLinearGradient(
                0,
                chart.scales.y.getPixelForValue(0),
                0,
                chart.scales.y.getPixelForValue(parsed.y) || 1,
              );
              g.addColorStop(0, parsed.y < 0 ? '#bc4769' : '#287b87');
              g.addColorStop(1, parsed.y < 0 ? '#ff96ae' : '#6bf1ca');
              return g;
            },
            hoverBackgroundColor: (ctx) => (ctx.parsed?.y < 0 ? '#ffadbf' : '#a1ffe7'),
          },
        ],
      },
      lineOptions: settings(false),
      barOptions: settings(true),
      net: values.at(-1) - values[0],
    };
  }, [rows]);
  return (
    <>
      <div className="sd-row sd-section">
        <h2>Subscriber growth</h2>
        <div className="sd-switch">
          {[7, 15].map((n) => (
            <button key={n} aria-pressed={limit === n} onClick={() => setLimit(n)}>
              Last {n}
            </button>
          ))}
        </div>
      </div>
      {rows.length < 2 ? (
        <section className="sd-card sd-empty">
          <BarChart3 size={25} />
          <b>{rows.length ? 'First snapshot recorded' : 'No subscriber history yet'}</b>
          <p>
            {rows.length
              ? 'The charts will appear when the public subscriber count changes.'
              : 'History needs Firestore and a visible subscriber count.'}
          </p>
        </section>
      ) : (
        <div className="sd-two sd-charts">
          <section className="sd-card">
            <div className="sd-row">
              <h3>Total subscribers</h3>
              <small>{rows.length} snapshots</small>
            </div>
            <div className="sd-plot">
              <Line
                data={chart.line}
                options={chart.lineOptions}
                aria-label="Total subscribers by snapshot"
              />
            </div>
          </section>
          <section className="sd-card">
            <div className="sd-row">
              <h3>Change per snapshot</h3>
              <b className={chart.net < 0 ? 'rose' : 'mint'}>{signed(chart.net)} net</b>
            </div>
            <div className="sd-plot">
              <Bar
                data={chart.bar}
                options={chart.barOptions}
                aria-label="Subscriber gains and losses per snapshot"
              />
            </div>
          </section>
        </div>
      )}
      {rows.length > 1 && (
        <details className="sd-table">
          <summary>View recorded changes</summary>
          <table>
            <thead>
              <tr>
                <th>Recorded</th>
                <th>Subscribers</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i}>
                  <td>{new Date(row.timestamp).toLocaleString()}</td>
                  <td>{num(row.subscribers)}</td>
                  <td>{i ? signed(row.subscribers - rows[i - 1].subscribers) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </>
  );
}

function Overview({ stats, history, goal, open, liveSubs, isEstimated }) {
  const subsValue = stats.subscribers == null ? null : (liveSubs ?? stats.subscribers);
  const metrics = [
    [
      Users,
      'Subscribers',
      subsValue,
      isEstimated ? 'Live estimate' : 'Public count',
      '#b8a3ff',
      true,
    ],
    [Eye, 'Channel views', stats.views, 'All uploads', '#7fcaff', false],
    [Video, 'Videos', stats.videos, 'Published uploads', '#ffacd8', false],
    [
      TrendingUp,
      'Views per video',
      stats.videos ? Math.round(stats.views / stats.videos) : null,
      'Channel average',
      '#64e8c7',
      false,
    ],
  ];
  return (
    <>
      <div className="sd-metrics">
        {metrics.map(([I, label, value, note, tint, useOdo], i) => (
          <section
            className="sd-card sd-stat"
            key={label}
            style={{ '--tint': tint, '--delay': i * 45 + 'ms' }}
          >
            <div className="sd-row">
              <h3>{label}</h3>
              <I size={19} />
            </div>
            <strong title={num(value)}>
              {useOdo && isEstimated && value != null ? (
                <Odometer value={value} />
              ) : (
                <Count value={value} format={value >= 1e8 ? compact : num} />
              )}
            </strong>
            <small>{value == null ? 'Unavailable' : note}</small>
          </section>
        ))}
      </div>
      <Goal count={subsValue} {...goal} />
      <Trend history={history} />
      {stats.true_reach != null && (
        <details className="sd-table">
          <summary>Estimated reach · {num(stats.true_reach)}</summary>
          <p className="sd-foot">
            This projection uses subscribers plus 35%. It does not measure unique viewers.
          </p>
        </details>
      )}
      <div className="sd-row sd-links">
        <button onClick={() => open('nlp')}>
          <MessagesSquare size={17} />
          Explore audience feedback <ArrowRight size={16} />
        </button>
        <button onClick={() => open('revenue')}>
          <Calculator size={17} />
          Estimate a brand deal <ArrowRight size={16} />
        </button>
      </div>
    </>
  );
}

const link = (id) => 'https://www.youtube.com/watch?v=' + encodeURIComponent(id);
function VideoImage({ video, large = false }) {
  return (
    <div className={'sd-image' + (large ? ' large' : '')}>
      <img src={video.image} alt="" decoding="async" referrerPolicy="no-referrer" />
      <span>
        <Play size={large ? 17 : 12} fill="currentColor" />
      </span>
    </div>
  );
}
const external = { target: '_blank', rel: 'noopener noreferrer' };
function Videos({ data }) {
  const [view, setView] = useState('latest');
  const v = data.latest;
  const top = data.top || [];
  return (
    <>
      <div className="sd-switch sd-video-picker">
        {['latest', 'ranked'].map((key, i) => (
          <button key={key} onClick={() => setView(key)} aria-pressed={view === key}>
            {i ? 'Most watched' : 'Latest upload'}
          </button>
        ))}
      </div>
      <div className={'sd-two sd-videos show-' + view}>
        <section className="sd-card sd-latest">
          <div className="sd-row">
            <h2>Latest upload</h2>
            <small>{date(v?.date)}</small>
          </div>
          {v ? (
            <>
              <a className="sd-lead" href={link(v.id)} {...external}>
                <VideoImage video={v} large />
                <div>
                  <h3 title={v.title}>{v.title}</h3>
                  <span>
                    Open on YouTube <ArrowUpRight size={15} />
                  </span>
                </div>
              </a>
              <div className="sd-video-info">
                {[
                  [Eye, 'Views', v.views],
                  [ThumbsUp, 'Likes', v.likes],
                  [MessageCircle, 'Comments', v.comments],
                ].map(([I, l, n]) => (
                  <div key={l} title={num(n)}>
                    <small>
                      <I size={14} />
                      {l}
                    </small>
                    <b>{n >= 1e6 ? compact(n) : num(n)}</b>
                  </div>
                ))}
              </div>
              {v.views > 0 && (v.likes != null || v.comments != null) && (
                <div className="sd-rates">
                  {v.likes != null && (
                    <small>
                      Likes per 100 views <b>{((v.likes * 100) / v.views).toFixed(1)}</b>
                    </small>
                  )}
                  {v.comments != null && (
                    <small>
                      Comments per 1K <b>{((v.comments * 1000) / v.views).toFixed(1)}</b>
                    </small>
                  )}
                </div>
              )}
            </>
          ) : (
            <p className="sd-empty">No public upload available.</p>
          )}
        </section>
        <section className="sd-card sd-ranked">
          <div className="sd-row">
            <h2>Most watched</h2>
            <small>By total views</small>
          </div>
          {top.length ? (
            top.map((item, i) => (
              <a
                key={item.id}
                className="sd-rank"
                href={link(item.id)}
                {...external}
                style={{ '--delay': i * 70 + 'ms' }}
              >
                <b>{'0' + (i + 1)}</b>
                <VideoImage video={item} />
                <div className="sd-rank-info">
                  <strong title={item.title}>{item.title}</strong>
                  <div>
                    <small title={num(item.views)}>{compact(item.views)} views</small>
                    <div className="sd-track">
                      <i style={{ width: (item.views / Math.max(1, top[0].views)) * 100 + '%' }} />
                    </div>
                  </div>
                </div>
                <ArrowUpRight size={16} />
              </a>
            ))
          ) : (
            <p className="sd-empty">No ranking available from YouTube.</p>
          )}
        </section>
      </div>
    </>
  );
}

const colors = { positive: '#55e2be', neutral: '#a79aff', negative: '#ff8ca5' };
const moods = ['positive', 'neutral', 'negative'];
const title = (s) => s[0].toUpperCase() + s.slice(1);

function Comment({ item, video }) {
  const [expanded, setExpanded] = useState(false);
  const long = item.text.length > 165;
  const url = link(video) + (item.id ? '&lc=' + encodeURIComponent(item.id) : '');
  return (
    <article className="sd-comment">
      <div className="sd-row">
        <b title={item.author}>{item.author}</b>
        <span>
          <ThumbsUp size={14} />
          {num(item.likes)}
          <MessageCircle size={14} />
          {num(item.replies)}
        </span>
      </div>
      <p>
        {long && !expanded ? item.text.slice(0, 165) + '…' : item.text}
        {long && (
          <button onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
            {expanded ? 'Less' : 'More'}
          </button>
        )}
      </p>
      <div className="sd-row">
        <small>
          {item.tone && <i style={{ background: colors[item.tone] }} />}
          {item.tone && title(item.tone)} {date(item.publishedAt)}
        </small>
        <a {...external} href={url}>
          View on YouTube <ArrowUpRight size={13} />
        </a>
      </div>
    </article>
  );
}

function Feedback({ data }) {
  const [selected, choose] = useState('all');
  const filter = data.sentiment ? selected : 'all';
  const sentiment = data.sentiment;
  const values = moods.map((key) => Number(sentiment?.distribution?.[key]) || 0);
  const chart = useMemo(
    () => ({
      labels: moods.map(title),
      datasets: [
        {
          data: moods.map((k) => sentiment?.counts?.[k] ?? sentiment?.distribution?.[k] ?? 0),
          borderColor: '#151627',
          borderWidth: 3,
          backgroundColor: moods.map((k) => colors[k]),
          hoverOffset: 5,
          borderRadius: 4,
        },
      ],
    }),
    [sentiment],
  );
  const list = data.topComments?.[filter] || [];
  const empty =
    data.commentsStatus === 'unavailable'
      ? 'Comments are disabled or unavailable.'
      : !data.latest
        ? 'No latest upload to analyze.'
        : 'No public comments on this upload yet.';
  return (
    <div className="sd-two sd-feedback">
      <section className="sd-card sd-sentiment">
        <h2>Audience sentiment</h2>
        <p>Latest upload · {num(data.total_analyzed)} comments sampled</p>
        {sentiment && data.total_analyzed > 0 ? (
          <>
            <div className="sd-ring">
              <Doughnut
                data={chart}
                options={{
                  ...chartStyle,
                  animation: motionOff() ? false : { duration: 700, easing: 'easeOutQuart' },
                  cutout: '78%',
                  interaction: { mode: 'nearest', intersect: true },
                  onClick: (_, els) => {
                    if (els.length) choose(moods[els[0].index]);
                  },
                  plugins: {
                    ...chartStyle.plugins,
                    tooltip: {
                      ...chartStyle.plugins.tooltip,
                      callbacks: { label: (item) => item.label + ' ' + values[item.dataIndex] + '%' },
                    },
                  },
                }}
              />
              <div>
                <b>{filter === 'all' ? data.total_analyzed : values[moods.indexOf(filter)] + '%'}</b>
                <small>{filter === 'all' ? 'Comments' : title(filter)}</small>
              </div>
            </div>
            {moods.map((key, i) => (
              <button
                className="sd-mood"
                key={key}
                aria-pressed={filter === key}
                onClick={() => choose(filter === key ? 'all' : key)}
                style={{ '--tone': colors[key] }}
              >
                <i />
                {title(key)}
                <span className="sd-track">
                  <i style={{ width: values[i] + '%' }} />
                </span>
                <strong>{values[i]}%</strong>
              </button>
            ))}
            <p className="sd-caption">
              Estimated from the text. Sarcasm and non-English comments can be misclassified.
            </p>
          </>
        ) : (
          <p className="sd-empty">{data.total_analyzed ? 'Sentiment analysis unavailable.' : empty}</p>
        )}
        {!!data.topKeywords?.length && (
          <div className="sd-keywords">
            <h3>Frequent words</h3>
            {data.topKeywords.slice(0, 6).map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
        )}
      </section>
      <section className="sd-card sd-comments">
        <div className="sd-row">
          <h2>Top comments</h2>
          <small>
            <ThumbsUp size={14} />
            Most liked
          </small>
        </div>
        <div className="sd-switch">
          {['all', ...moods].map((k) => (
            <button
              key={k}
              aria-pressed={filter === k}
              onClick={() => choose(k)}
              disabled={k !== 'all' && !sentiment}
            >
              {k === 'all' ? 'Top 3' : title(k)}
            </button>
          ))}
        </div>
        <div key={filter} className="sd-comment-list" aria-live="polite">
          {list.length ? (
            list.slice(0, 3).map((c, i) => <Comment key={c.id || i} item={c} video={data.latest?.id} />)
          ) : (
            <p className="sd-empty">
              {!data.total_analyzed
                ? empty
                : !data.topComments
                  ? 'Update the backend to see comment rankings.'
                  : 'No ' + filter + ' comments in this sample.'}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

function Audience({ data }) {
  return (
    <>
      <Videos data={data} />
      <Feedback key={data.latest?.id} data={data} />
      <p className="sd-foot">
        Ranked by likes within up to 100 relevant top-level comments on the latest upload. Ties use
        replies, then recency. {data.checked_at && 'Checked ' + clock(data.checked_at) + '. '}Cached for
        up to 10 minutes.
      </p>
    </>
  );
}

function Pricing({ stats, cpm, setCpm }) {
  const average = stats.videos ? stats.views / stats.videos : 0;
  const estimate = Math.round((average / 1000) * cpm);
  return (
    <div className="sd-pricing">
      <section className="sd-card sd-quote">
        <div className="sd-eyebrow">
          <CircleDollarSign size={19} />
          Sponsorship estimate
        </div>
        <h2>What could you charge?</h2>
        <div className="sd-price">
          <Count value={estimate} format={money} />
        </div>
        <p>Estimated USD per sponsored integration</p>
        <div className="sd-rate">
          <label htmlFor="sd-cpm">Rate per 1,000 views</label>
          <output htmlFor="sd-cpm">{money(cpm)} CPM</output>
          <input
            id="sd-cpm"
            type="range"
            min="1"
            max="100"
            value={cpm}
            onChange={(e) => setCpm(Number(e.target.value))}
          />
          <small>$1</small>
          <button onClick={() => setCpm(20)}>
            <RotateCcw size={14} />
            Reset to $20
          </button>
        </div>
      </section>
      <section className="sd-card sd-math">
        <h2>How it’s calculated</h2>
        {[
          ['Channel views', num(stats.views)],
          ['Published videos', num(stats.videos)],
          ['Average views per video', num(Math.round(average))],
          ['Assumed CPM', money(cpm)],
          ['Estimated value', money(estimate)],
        ].map(([l, v]) => (
          <div key={l}>
            <span>{l}</span>
            <b>{v}</b>
          </div>
        ))}
        <p>
          {stats.videos
            ? 'Average views ÷ 1,000 × CPM. Adjust the assumed rate for your niche, audience and usage rights.'
            : 'Publish a video to calculate an estimate.'}
        </p>
      </section>
      <div className="sd-packages">
        {[
          ['Short mention', 0.2],
          ['Dedicated video', 1],
          ['Three-video series', 3],
        ].map(([label, m]) => (
          <div className="sd-card" key={label}>
            <h3>{label}</h3>
            <strong>{money(estimate * m)}</strong>
            <small>{m}× base estimate</small>
          </div>
        ))}
      </div>
      <p className="sd-foot">
        Illustrative negotiation scenarios. SocialDash has no access to your actual YouTube earnings or
        brand contracts.
      </p>
    </div>
  );
}

export default function CreatorStudio({
  stats,
  history,
  tab,
  open,
  data,
  scope,
  paused,
  setPaused,
  problem,
  syncing,
  refresh,
  analysisError,
  retry,
}) {
  const channelId = scope.split(':')[1] || '';
  const hidden = Boolean(stats && stats.subscribers == null);
  const live = useLiveSubscribers(channelId, stats?.subscribers, paused || hidden);
  const displaySubs = hidden ? null : live.count;

  const goal = useGoal('socialdash.goal.' + scope, displaySubs);
  const [cpm, setCpm] = useState(20);

  return (
    <>
      <div className="sd-status">
        <div className="sd-counter">
          <i className={paused || problem ? 'idle' : 'live'} />
          <b title={live.estimated ? 'Live estimated subscriber count' : 'Public YouTube count'}>
            {hidden ? 'Hidden' : <Odometer value={displaySubs} />}
          </b>
          <span>subscribers</span>
          {live.estimated && <em className="sd-est-tag">Live</em>}
          {live.delta !== 0 && (
            <span
              key={displaySubs + ':' + live.updatedAt}
              className={'sd-delta ' + (live.delta > 0 ? 'up' : 'down')}
            >
              {signed(live.delta)}
            </span>
          )}
        </div>
        <small>
          {paused
            ? 'Live monitor paused'
            : problem
              ? 'Sync interrupted'
              : live.estimated
                ? `Official API: ${num(stats?.subscribers)} · Live 2.5s`
                : 'Every 60s'}{' '}
          {live.updatedAt
            ? '· ' + clock(live.updatedAt)
            : stats?.checked_at
              ? '· ' + clock(stats.checked_at)
              : ''}
        </small>
        <button
          className="sd-pause"
          onClick={() => setPaused(!paused)}
          aria-label={paused ? 'Resume live monitor' : 'Pause live monitor'}
          title={paused ? 'Resume live monitor' : 'Pause live monitor'}
        >
          {paused ? <Play size={14} /> : <Pause size={14} />}
        </button>
      </div>
      <div className="dashboard-content" key={tab}>
        <div className="sd-stage">
          {problem && (
            <div role="alert" className="studio-note">
              {problem}{' '}
              <button onClick={refresh} disabled={syncing}>
                Retry
              </button>
            </div>
          )}
          {!stats && !problem && (
            <div role="status" className="sd-skeletons">
              <span>Opening channel…</span>
              <i />
              <i />
              <i />
            </div>
          )}
          {stats && tab === 'dashboard' && (
            <Overview
              stats={stats}
              history={history}
              goal={goal}
              open={open}
              liveSubs={displaySubs}
              isEstimated={live.estimated}
            />
          )}
          {stats &&
            tab === 'nlp' &&
            (data ? (
              <Audience data={data} />
            ) : analysisError ? (
              <div className="studio-note" role="alert">
                {analysisError} <button onClick={retry}>Retry</button>
              </div>
            ) : !stats.uploads_id ? (
              <p className="studio-note">No public uploads found.</p>
            ) : (
              <div role="status" className="sd-skeletons">
                <span>Loading videos and comments…</span>
                <i />
                <i />
              </div>
            ))}
          {stats && tab === 'revenue' && <Pricing stats={stats} cpm={cpm} setCpm={setCpm} />}
          {stats && tab === 'dashboard' && (
            <p className="sd-foot">
              YouTube rounds official public counts to three significant figures. Live ticks use
              real-time third-party estimates anchored to YouTube’s public count. Goals are saved on
              this device.
            </p>
          )}
        </div>
      </div>
      <Celebration {...goal} />
    </>
  );
}