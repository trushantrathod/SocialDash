import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  ArrowUpRight,
  ArrowRight,
  ArrowLeftRight,
  ArrowLeft,
  LayoutGrid,
  LogOut,
  RefreshCw,
  Pause,
  Play,
  Activity,
  Users,
  UserPlus,
  Eye,
  Video,
  MessageSquareText,
  Radio,
  BarChart3,
  Target,
  Pencil,
  Check,
  X,
  Clock3,
  Trophy,
  ChevronDown,
  ChartNoAxesCombined,
} from 'lucide-react';
import { Art, readSaved, remember } from './studioTools';
import { useStream } from './useStream';
import { Sparkles, MessagesSquare, Wallet } from 'lucide-react';
import Coach from './ai/Coach';
import FeedbackLab from './ai/FeedbackLab';
import DealPlanner from './ai/DealPlanner';
import './ai/creator.css';

const num = (n) => (n == null ? '—' : n.toLocaleString('en-US'));
const day = (d) =>
  d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const time = (d) => new Date(d).toLocaleTimeString('en-GB');
const percent = (n, d) => Math.min(100, (100 * n) / (d || 1));
const compact = (n) => n.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 });

function Count({ value }) {
  const span = useRef(null);
  const prior = useRef(value);
  useEffect(() => {
    const from = prior.current;
    prior.current = value;
    if (
      value == null ||
      from == null ||
      from === value ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / 420);
      span.current.textContent = num(Math.round(from + (value - from) * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span ref={span}>{num(value)}</span>;
}

function Media({ src, alt = '', fallback }) {
  const [bad, fail] = useState('');
  return src && src !== bad ? (
    <img loading="lazy" referrerPolicy="no-referrer" src={src} alt={alt} onError={() => fail(src)} />
  ) : (
    fallback
  );
}

function Clock({ start }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const seconds = Math.floor((now - Date.parse(start)) / 1000);
  if (!Number.isFinite(seconds) || seconds < 0) return <>—</>;
  return (
    <>
      {[Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
        .map((n) => String(n).padStart(2, '0'))
        .join(':')}
    </>
  );
}

function Goal({ value, storageKey, label }) {
  const targetKey = storageKey + '.goal';
  const step = 10 ** Math.max(1, Math.floor(Math.log10(value || 1)) - 1);
  const [goal, setGoal] = useState(
    () => Number(readSaved(targetKey)) || (Math.floor((value || 0) / step) + 1) * step,
  );
  const [edit, setEdit] = useState(false);
  const progress = percent(value, goal);
  return (
    <section className="nx-box nx-goal">
      <div className="nx-row">
        <h2>
          <Target size={18} /> {label} goal
        </h2>
        <button
          className="nx-iconbtn"
          aria-label={edit ? 'Cancel edit' : 'Edit goal'}
          onClick={() => setEdit(!edit)}
        >
          {edit ? <X size={16} /> : <Pencil size={15} />}
        </button>
      </div>
      {edit ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(e.target.elements.goal.value);
            if (Number.isSafeInteger(n) && n > 0) {
              setGoal(n);
              remember(targetKey, String(n));
              setEdit(false);
            }
          }}
        >
          <label>
            Target {label.toLowerCase()} count
            <input
              name="goal"
              type="number"
              min="1"
              max="999999999999"
              step="1"
              autoFocus
              defaultValue={goal}
              required
            />
          </label>
          <button className="nx-primary">
            <Check size={16} />
            Save goal
          </button>
        </form>
      ) : (
        <div className="nx-ring-body">
          <div className="nx-ring">
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="52" />
              <circle
                cx="60"
                cy="60"
                r="52"
                pathLength="100"
                strokeDasharray="100"
                strokeDashoffset={100 - progress}
              />
            </svg>
            <strong>
              {value == null ? '—' : (progress >= 100 ? 100 : Math.floor(progress * 10) / 10) + '%'}
            </strong>
          </div>
          <div>
            <small>Target</small>
            <strong>{num(goal)}</strong>
            <p>
              {value == null
                ? 'Count unavailable'
                : value >= goal
                  ? 'Goal reached!'
                  : num(goal - value) + ' to go'}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

function Picker({ label, value, change, items }) {
  return (
    <label className="nx-select">
      <select aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
        {items.map(([k, title]) => (
          <option key={k} value={k}>
            {title}
          </option>
        ))}
      </select>
      <ChevronDown size={14} />
    </label>
  );
}

// Each point represents one public post or one count captured in this open session.
function Chart({ rows, label, session = false }) {
  const id = useId();
  const box = useRef(null);
  const [width, resize] = useState(520);
  const [index, hover] = useState(null);
  useEffect(() => {
    const observer = new ResizeObserver((entries) =>
      resize(Math.max(170, Math.round(entries[0].contentRect.width))),
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  const values = rows.map((r) => r.value);
  const min = Math.min(...values),
    max = Math.max(...values);
  const low = session ? Math.max(0, min - Math.max(2, Math.ceil((max - min) * 0.2))) : 0;
  const high = Math.max(low + 4, max + Math.ceil((max - low) * 0.12));
  const rawStep = (high - low) / 4;
  const precision = session ? 1 : Math.max(1, 10 ** Math.floor(Math.log10(rawStep)) / 2);
  const step = Math.ceil(rawStep / precision) * precision;
  const left = session && max > 99999 ? 75 : 48;
  const x = (i) => left + (width - left - 10) * (i / (rows.length - 1 || 1));
  const y = (v) => 155 - (135 * (v - low)) / (step * 4);
  const path = rows.map(({ value }, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(value)).join(' ');
  const current = rows[index] ? index : rows.length - 1;
  const point = rows[current];
  const selected = index != null;
  return (
    <div className="nx-plot" ref={box}>
      {rows.length < 2 ? (
        <div className="nx-empty">
          <Activity size={30} />
          {rows.length === 1 ? (
            <b>
              {num(rows[0].value)} {label.toLowerCase()}
            </b>
          ) : null}
          {session
            ? 'The chart starts after two readings.'
            : 'Two or more posts with counts are needed for a chart.'}
        </div>
      ) : (
        <>
          <svg
            width="100%"
            height="190"
            viewBox={'0 0 ' + width + ' 190'}
            role="img"
            aria-label={
              label +
              ' from ' +
              num(rows[0].value) +
              ' to ' +
              num(rows.at(-1).value) +
              '. Use arrow keys to inspect each point.'
            }
            tabIndex="0"
            onFocus={() => hover(rows.length - 1)}
            onBlur={() => hover(null)}
            onKeyDown={(e) => {
              if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
                e.preventDefault();
                hover(Math.max(0, Math.min(rows.length - 1, current + (e.key === 'ArrowLeft' ? -1 : 1))));
              }
              if (e.key === 'Escape') hover(null);
            }}
            onPointerMove={(e) => {
              const cursor = e.clientX - e.currentTarget.getBoundingClientRect().left;
              hover(
                Math.max(
                  0,
                  Math.min(
                    rows.length - 1,
                    Math.round(((cursor - left) / (width - left - 10)) * (rows.length - 1)),
                  ),
                ),
              );
            }}
            onPointerDown={(e) => {
              const cursor = e.clientX - e.currentTarget.getBoundingClientRect().left;
              hover(
                Math.max(
                  0,
                  Math.min(
                    rows.length - 1,
                    Math.round(((cursor - left) / (width - left - 10)) * (rows.length - 1)),
                  ),
                ),
              );
            }}
            onPointerLeave={() => hover(null)}
          >
            <defs>
              <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".4" />
                <stop offset="1" stopColor="currentColor" stopOpacity=".015" />
              </linearGradient>
            </defs>
            {Array.from({ length: 5 }, (_, i) => {
              const n = low + step * i;
              return (
                <g key={i}>
                  <line
                    x1={left}
                    x2={width - 8}
                    y1={y(n)}
                    y2={y(n)}
                    stroke="#ffffff1a"
                    strokeDasharray="4 5"
                  />
                  <text x={left - 10} y={y(n) + 4} textAnchor="end">
                    {session ? num(n) : compact(n)}
                  </text>
                </g>
              );
            })}
            <path
              d={path + ' L' + x(rows.length - 1) + ' 155 L' + left + ' 155Z'}
              fill={'url(#' + id + ')'}
            />
            <path
              d={path}
              stroke="currentColor"
              pathLength={1}
              className="nx-stroke"
              fill="none"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            {rows.length <= 24 &&
              rows.map((row, i) => (
                <circle
                  key={i}
                  cx={x(i)}
                  cy={y(row.value)}
                  r={3.4}
                  fill="var(--panel)"
                  stroke="currentColor"
                  strokeWidth={2}
                />
              ))}
            <line
              x1={x(current)}
              x2={x(current)}
              y1={y(point.value)}
              y2={155}
              stroke="currentColor"
              strokeDasharray="3 3"
            />
            <circle cx={x(current)} cy={y(point.value)} r="9" fill="currentColor" opacity=".22" />
            <circle cx={x(current)} cy={y(point.value)} r={4} fill="currentColor" />
            {[
              0,
              ...(width > 410 && rows.length > 2 ? [Math.floor((rows.length - 1) / 2)] : []),
              rows.length - 1,
            ].map((i) => (
              <text
                key={i}
                x={x(i)}
                y={181}
                textAnchor={i === 0 ? 'start' : i === rows.length - 1 ? 'end' : 'middle'}
              >
                {rows[i].date}
              </text>
            ))}
          </svg>
          {selected && (
            <div
              className="nx-tip"
              style={{
                left: Math.max(0, Math.min(width - 185, x(current) - 90)),
                top: y(point.value) > 82 ? 8 : 94,
              }}
            >
              <b>
                {num(point.value)} {label.toLowerCase()}
              </b>
              <small>{point.date}</small>
              {point.title && <p>{point.title}</p>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Performance({ posts, video }) {
  const options = Object.keys(posts[0]?.metrics || {});
  const [chosen, set] = useState('');
  const metric = options.includes(chosen) ? chosen : options[0];
  const rows = posts
    .filter((p) => p.metrics[metric] != null)
    .map((p) => ({ title: p.text, date: day(p.date), value: p.metrics[metric] }))
    .reverse();
  return (
    <section className="nx-box nx-chart">
      <div className="nx-row">
        <div>
          <h2>
            <ChartNoAxesCombined size={18} /> {video ? 'Video performance' : 'Post performance'}
          </h2>
          <p>
            {rows.length} {video ? 'videos' : 'posts'} · Oldest to newest
          </p>
        </div>
        {options.length > 1 ? (
          <Picker label="Chart metric" value={metric} change={set} items={options.map((k) => [k, k])} />
        ) : (
          <span className="nx-tag">{metric}</span>
        )}
      </div>
      <Chart rows={rows} label={metric} />
    </section>
  );
}

function SessionChart({ points, kick }) {
  const [key, set] = useState(kick ? 'viewers' : 'followers');
  const rows = points.filter((p) => p[key] != null).map((p) => ({ value: p[key], date: time(p.time) }));
  return (
    <section className="nx-box nx-chart">
      <div className="nx-row">
        <div>
          <h2>
            <Activity size={18} /> {kick ? 'Live viewers' : 'Live counts'}
          </h2>
          <p>
            This visit · {rows.length} {rows.length === 1 ? 'reading' : 'readings'}
          </p>
        </div>
        {!kick && (
          <Picker
            label="Live metric"
            value={key}
            change={set}
            items={[
              ['followers', 'Followers'],
              ['viewers', 'Viewers'],
            ]}
          />
        )}
      </div>
      <Chart rows={rows} label={key} session />
    </section>
  );
}

function Content({ data, video, openAll, mark }) {
  const [sort, order] = useState('');
  const [expanded, expand] = useState(null);
  const posts = data.posts;
  const metrics = Object.keys(posts[0]?.metrics || {});
  const key = sort || metrics[0];
  const highest = Math.max(0, ...posts.map((p) => p.metrics[key] ?? 0));
  const sorted = sort
    ? [...posts].sort((a, b) => (b.metrics[key] ?? -1) - (a.metrics[key] ?? -1))
    : posts;
  const noun = video ? 'videos' : 'posts';
  return (
    <section className="nx-box nx-feed">
      <div className="nx-row">
        <h2>
          {video ? <Video size={18} /> : <MessageSquareText size={18} />} Recent {noun}
        </h2>
        {!!posts.length && (
          <Picker
            label="Sort content"
            value={sort}
            change={order}
            items={[['', 'Newest first'], ...metrics.map((k) => [k, 'Most ' + k.toLowerCase()])]}
          />
        )}
      </div>
      {!posts.length ? (
        <p className="nx-note">
          {data.note?.includes('unavailable') ? data.note : 'No public ' + noun + ' to show yet.'}
        </p>
      ) : (
        <>
          <div className="nx-feed-list">
            {sorted.slice(0, openAll ? 3 : sorted.length).map((p, i) => {
              const id = p.url || p.date || i;
              return (
                <article key={id} className={'nx-item ' + (video ? 'nx-vod' : '')}>
                  <div className="nx-thumb">
                    <Media
                      src={p.image}
                      fallback={video ? <Play size={20} fill="currentColor" /> : mark}
                    />
                  </div>
                  <div className="nx-post">
                    <small>
                      {day(p.date)}
                      {highest > 0 && p.metrics[key] === highest && <b>Most {key.toLowerCase()}</b>}
                    </small>
                    <div className={expanded === id ? '' : 'nx-clamp'}>{p.text}</div>
                    <div className="nx-inline">
                      {p.text.length > 80 && (
                        <button onClick={() => expand(expanded === id ? null : id)}>
                          {expanded === id ? 'Show less' : 'Read more'}
                        </button>
                      )}
                      {p.url && (
                        <a target="_blank" rel="noreferrer" href={p.url}>
                          {video ? 'Watch video' : 'Open post'} <ArrowUpRight size={12} />
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="nx-nums">
                    <div className="nx-line">
                      {metrics.map((k) => (
                        <span className={k === key ? 'nx-hot' : ''} key={k}>
                          <b>{num(p.metrics[k])}</b>
                          {k}
                        </span>
                      ))}
                    </div>
                    <div className="nx-bar" title={key + ' compared with the highest count'}>
                      <i style={{ width: percent(p.metrics[key], highest) + '%' }} />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          {openAll && posts.length > 3 ? (
            <button className="nx-all" onClick={openAll}>
              See all {posts.length} {noun}
              <ArrowRight size={15} />
            </button>
          ) : (
            <p className="nx-note">
              Bars compare {key.toLowerCase()} across these {posts.length} {noun}. {!video && data.note}
            </p>
          )}
        </>
      )}
    </section>
  );
}

function Spotlight({ posts, video, mark }) {
  const [best] = [...posts]
    .filter((p) => Object.values(p.metrics)[0] != null)
    .sort((a, b) => Object.values(b.metrics)[0] - Object.values(a.metrics)[0]);
  if (!best) return null;
  const [label, count] = Object.entries(best.metrics)[0];
  const values = posts.map((p) => p.metrics[label]).filter((n) => n != null);
  const average = values.reduce((sum, v) => sum + v, 0) / values.length;
  return (
    <section className="nx-box nx-best">
      <h2>
        <Trophy size={18} />
        {video ? 'Top video' : 'Top post'}
      </h2>
      <div className="nx-poster">
        <Media src={best.image} fallback={mark} />
      </div>
      <strong className="nx-clamp">{best.text}</strong>
      <small>{day(best.date)}</small>
      <div className="nx-row">
        <b>
          {num(count)} {label.toLowerCase()}
        </b>
        {average > 0 && values.length > 1 && (
          <span title="Compared with the average of the recent items">
            {(count / average).toFixed(1)}× avg
          </span>
        )}
      </div>
      {best.url && (
        <a className="nx-btn" href={best.url} target="_blank" rel="noreferrer">
          Open {video ? 'video' : 'post'} <ArrowUpRight size={15} />
        </a>
      )}
    </section>
  );
}

function Broadcast({ data, name, mark }) {
  const stream = data.stream || {};
  return (
    <section className="nx-box nx-best nx-broadcast">
      <h2>
        <Radio size={18} />
        {stream.live ? 'On air' : stream.live === false ? 'Stream offline' : 'Stream status unknown'}
      </h2>
      <div className="nx-poster">
        <Media src={stream.image} fallback={mark} />
      </div>
      <strong>
        {stream.live
          ? stream.title || data.name
          : stream.live === false
            ? 'Waiting for the next stream'
            : 'Waiting for an update'}
      </strong>
      <p>
        {stream.live
          ? [stream.category, stream.language?.toUpperCase()].filter(Boolean).join(' · ')
          : 'Open the channel to check for the next broadcast.'}
      </p>
      {data.url && (
        <a className="nx-btn" target="_blank" rel="noreferrer" href={data.url}>
          Open {name} <ArrowUpRight size={15} />
        </a>
      )}
    </section>
  );
}

function Stats({ data, first, peak }) {
  const m = data.metrics;
  const delta = first != null && m.Followers != null ? m.Followers - first : null;
  const kick = data.platform === 'kick';
  const live = data.stream?.live;
  const items = kick
    ? [
        [
          Eye,
          'Live viewers',
          m['Live viewers'],
          live ? 'Watching now' : live === false ? 'Stream offline' : 'Waiting for an update',
        ],
        [Trophy, 'Peak viewers', peak, 'Since opening this page'],
        [
          Clock3,
          'Time live',
          live ? <Clock start={data.stream.start} /> : null,
          live ? data.stream.category : 'No active stream',
        ],
      ]
    : [
        [
          Users,
          'Followers',
          m.Followers,
          data.stream && delta != null
            ? delta === 0
              ? 'No change this visit'
              : (delta > 0 ? '+' : '') + num(delta) + ' this visit'
            : 'Total audience',
        ],
        ...(data.stream
          ? [
              [
                Eye,
                'Live viewers',
                m['Live viewers'],
                live
                  ? data.stream.category || 'Watching now'
                  : live === false
                    ? 'Stream offline'
                    : 'Waiting for an update',
              ],
              [Video, 'Recent videos', m['Recent videos'], 'Public videos shown'],
            ]
          : [
              [UserPlus, 'Following', m.Following, 'Accounts followed'],
              [
                MessageSquareText,
                data.platform === 'mastodon' ? 'Statuses' : 'Posts',
                m.Posts ?? m.Statuses,
                'Total published',
              ],
            ]),
      ];
  return (
    <div className="nx-stats">
      {items.map(([Icon, label, value, hint], i) => (
        <section className="nx-box nx-stat" key={label}>
          {i === 0 && <Art platform={data.platform} />}
          <span>
            <Icon size={17} />
            {label}
          </span>
          <strong>{React.isValidElement(value) ? value : <Count value={value} />}</strong>
          <small>{value == null && label !== 'Time live' ? 'Count unavailable' : hint}</small>
        </section>
      ))}
    </div>
  );
}

function BigCounter({ data, first, kick, peak, paused, pause, failed, mark }) {
  const [wide, setWide] = useState(false);
  const button = useRef(null);
  useEffect(() => {
    if (!wide) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const close = (e) => {
      if (e.key === 'Escape') {
        setWide(false);
        button.current?.focus();
      }
    };
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('keydown', close);
      document.body.style.overflow = old;
    };
  }, [wide]);
  const value = kick ? data.metrics['Live viewers'] : data.metrics.Followers;
  const change = value != null && first != null ? value - first : null;
  return (
    <section className={'nx-box nx-theater ' + (wide ? 'nx-wide' : '')}>
      <Art platform={data.platform} />
      <div className="nx-row">
        <div className="nx-line">
          {mark}
          <b>{data.handle}</b>
        </div>
        <div className="nx-line">
          <button
            className="nx-iconbtn"
            aria-label={paused ? 'Resume counter' : 'Pause counter'}
            onClick={() => pause(!paused)}
          >
            {paused ? <Play size={16} /> : <Pause size={16} />}
          </button>
          <button
            ref={button}
            className="nx-iconbtn"
            aria-label={wide ? 'Exit focus mode' : 'Focus mode'}
            onClick={() => setWide(!wide)}
          >
            {wide ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
          </button>
        </div>
      </div>
      <div className="nx-big">
        <span>{kick ? 'Live viewers' : 'Twitch followers'}</span>
        <strong>
          <Count value={value} />
        </strong>
        <p>
          {value == null
            ? 'Count unavailable'
            : kick
              ? 'Peak this visit · ' + num(peak)
              : change === 0
                ? 'No change this visit'
                : (change > 0 ? '+' : '') +
                  num(change) +
                  (Math.abs(change) === 1 ? ' follower' : ' followers') +
                  ' this visit'}
        </p>
      </div>
      <small>
        {paused ? 'Paused' : failed ? 'Update missed' : 'Checks every 10 seconds'} · Last reading{' '}
        {time(data.checked)}
      </small>
    </section>
  );
}
export function StudioReport({
  initial,
  name,
  mark,
  logo,
  user,
  logout,
  back,
  storageKey,
  switchProfile,
  refresh,
  busy,
  error,
}) {
  const { stream, data, paused, pause, failed, points, peak, first } = useStream(initial);
  const [tab, choose] = useState('Overview');
  const [feedback, saveFeedback] = useState(null);
  const kick = data.platform === 'kick',
    video = data.platform === 'twitch';
  const entry = video ? 'Videos' : 'Posts';
  const tabs = [
    ['Overview', LayoutGrid],
    ['Audience AI', Sparkles],
    ...(kick ? [] : [[entry, video ? Video : MessageSquareText]]),
    ['Comment analysis', MessagesSquare],
    ...(stream ? [['Live tracker', Radio]] : [['Audience', Users]]),
    ['Monetization', Wallet],
  ];
  const change = (t) => {
    choose(t);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const overview = tab === 'Overview';
  const live = data.stream?.live;
  const content = tab === entry;
  const goal = (
    <Goal
      value={kick ? peak : data.metrics.Followers}
      storageKey={storageKey}
      label={kick ? 'Peak viewer' : 'Follower'}
    />
  );
  const best = <Spotlight posts={data.posts} video={video} mark={mark} />;
  const chart = <SessionChart points={points} kick={kick} />;
  const display = data.name || data.handle;
  return (
    <div className="nx-layout">
      <aside className="nx-side">
        <div className="nx-brand">
          {logo}
          <button onClick={back} className="nx-btn">
            <ArrowLeft size={15} />
            All platforms
          </button>
        </div>
        <div className="nx-product">
          {mark}
          <span>
            {name}
            <small>Creator studio</small>
          </span>
        </div>
        <nav aria-label={name + ' sections'}>
          {tabs.map(([label, Icon]) => (
            <button
              key={label}
              onClick={() => change(label)}
              aria-current={tab === label ? 'page' : undefined}
            >
              <Icon size={17} />
              {label}
            </button>
          ))}
        </nav>
        <div className="nx-bottom">
          <button onClick={switchProfile}>
            <ArrowLeftRight size={16} />
            Switch account
          </button>
          <button onClick={back}>
            <LayoutGrid size={16} />
            All platforms
          </button>
          {user && (
            <button onClick={logout}>
              <LogOut size={16} />
              Sign out
            </button>
          )}
        </div>
      </aside>
      <main className="nx-work">
        <header className="nx-row nx-breadcrumb">
          <div className="nx-line">
            {mark}
            <b>{name}</b>
            <span>/</span>
            {tab}
          </div>
          <div className="nx-line">
            {stream && (
              <button
                className="nx-btn nx-auto"
                aria-label={paused ? 'Resume auto-refresh' : 'Pause auto-refresh'}
                onClick={() => pause(!paused)}
              >
                {paused ? <Play size={13} /> : <Pause size={13} />} {paused ? 'Paused' : 'Auto · 10s'}
              </button>
            )}
            <button className="nx-btn" disabled={busy} aria-label="Refresh" onClick={refresh}>
              <RefreshCw className={busy ? 'nx-spin' : ''} size={15} /> <span>Refresh</span>
            </button>
          </div>
        </header>
        <div className="nx-user nx-row">
          <div className="nx-person">
            <div className="nx-avatar">
              <Media src={data.avatar} fallback={mark} />
            </div>
            <div>
              <div className="nx-name">
                <h1>{display}</h1>
                {stream && (
                  <span className={'nx-tag ' + (live ? 'nx-live' : '')}>
                    {live ? 'Live' : live === false ? 'Offline' : 'Unknown'}
                  </span>
                )}
              </div>
              <a target="_blank" rel="noreferrer" href={data.url}>
                {data.handle} <ArrowUpRight size={14} />
              </a>
            </div>
          </div>
          <div className="nx-account">
            <button className="nx-btn" onClick={switchProfile}>
              <ArrowLeftRight size={14} />
              Switch account
            </button>
            <small>
              <i /> Updated {time(data.checked)}
            </small>
          </div>
        </div>
        {(error || failed) && (
          <p className="nx-alert" role="status">
            {error || 'Live update missed. Showing the last reading.'}
          </p>
        )}
        <div className={'nx-stage ' + (tab === 'Live tracker' ? 'nx-tracking' : '')} key={tab}>
          {tab === 'Audience AI' ? (
            <Coach data={data} points={points} feedback={feedback} open={change} />
          ) : tab === 'Comment analysis' ? (
            <FeedbackLab data={data} feedback={feedback} save={saveFeedback} open={change} />
          ) : tab === 'Monetization' ? (
            <DealPlanner data={data} name={name} />
          ) : (
            <>
              {tab === 'Live tracker' && (
                <BigCounter
                  data={data}
                  first={first}
                  kick={kick}
                  peak={peak}
                  paused={paused}
                  pause={pause}
                  failed={failed}
                  mark={mark}
                />
              )}
              {!content && tab !== 'Live tracker' && <Stats data={data} first={first} peak={peak} />}
              {kick || tab === 'Live tracker' ? (
                <>
                  <div className="nx-split">
                    {kick && overview ? <Broadcast data={data} mark={mark} name={name} /> : chart}
                    {goal}
                  </div>
                  <div className="nx-split">
                    {kick && overview ? chart : <Broadcast data={data} mark={mark} name={name} />}
                    <section className="nx-box nx-details">
                      <h2>
                        <Activity size={17} />
                        Session details
                      </h2>
                      <dl>
                        {[
                          ['Peak viewers', num(peak)],
                          ['Stream started', live && data.stream.start ? time(data.stream.start) : '—'],
                          ['Last checked', time(data.checked)],
                          ['Auto-refresh', paused ? 'Paused' : 'Every 10 seconds'],
                        ].map(([k, v]) => (
                          <div className="nx-row" key={k}>
                            <dt>{k}</dt>
                            <dd>{v}</dd>
                          </div>
                        ))}
                      </dl>
                      <p>
                        Counts update while this tab is visible. The peak is the highest viewer count seen
                        during this visit.
                      </p>
                    </section>
                  </div>
                  {kick && data.about && (
                    <div className="nx-box nx-details">
                      <h2>About {display}</h2>
                      <p>{data.about}</p>
                    </div>
                  )}
                </>
              ) : tab === 'Audience' ? (
                <div className="nx-split">
                  <section className="nx-box nx-details">
                    <h2>
                      <BarChart3 size={18} />
                      Reactions to recent posts
                    </h2>
                    <dl>
                      {Object.keys(data.posts[0]?.metrics || {}).map((key) => {
                        const numbers = data.posts
                          .map((row) => row.metrics[key])
                          .filter((v) => v != null);
                        return (
                          <div key={key} className="nx-row">
                            <dt>{key}</dt>
                            <dd>{numbers.length ? num(numbers.reduce((a, b) => a + b, 0)) : '—'}</dd>
                          </div>
                        );
                      })}
                    </dl>
                    <p>
                      {data.posts.length
                        ? 'Totals across ' +
                          data.posts.length +
                          ' recent posts with public counts. These are interactions, so the same person can count more than once.'
                        : 'No public posts available yet.'}
                    </p>
                    {!!data.topics?.length && (
                      <>
                        <h2>Recurring topics</h2>
                        <div className="nx-line">
                          {data.topics.map((t) => (
                            <span className="nx-tag" key={t.label}>
                              {t.label} · {t.count}
                            </span>
                          ))}
                        </div>
                      </>
                    )}
                  </section>
                  {goal}
                </div>
              ) : (
                <>
                  {overview && (
                    <div className="nx-split">
                      {data.posts.length ? (
                        <Performance posts={data.posts} video={video} />
                      ) : (
                        <section className="nx-box nx-details">
                          <h2>No recent {entry.toLowerCase()}</h2>
                          <p>Performance will appear here when public counts are available.</p>
                        </section>
                      )}
                      {goal}
                    </div>
                  )}
                  <div className={overview && data.posts.length ? 'nx-split nx-compare' : ''}>
                    <Content
                      data={data}
                      video={video}
                      mark={mark}
                      openAll={overview ? () => change(entry) : null}
                    />
                    {overview && (live ? <Broadcast data={data} mark={mark} name={name} /> : best)}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
