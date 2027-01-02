import React, { useEffect, useState } from 'react';
import {
  ChartNoAxesCombined,
  ArrowLeft,
  ArrowUpRight,
  ArrowRight,
  LogOut,
  Search,
  LockKeyhole,
  Sparkles,
  AlertCircle,
  X,
  LoaderCircle,
} from 'lucide-react';

import { getPublic, remember, readSaved, profileKey, Art } from './studioTools';
import './social.css';
import './networks.css';
import { AnalyticsSky, CardGraph } from './AnalyticsSky';
import './hub.css';
import AIExplainer from './ai/AIExplainer';

const StudioReport = React.lazy(() =>
  import('./StudioReport').then((module) => ({ default: module.StudioReport })),
);
const cards = {
  youtube: ['YouTube', 'Turn comments into video ideas and track subscriber growth.'],
  twitch: ['Twitch', 'Follow your live audience and find highlights worth clipping.', 'twitchdev'],
  bluesky: ['Bluesky', 'See which posts spark conversations.', 'bsky.app'],
  mastodon: ['Mastodon', 'Find what gets boosted and shared.', '@Mastodon@mastodon.social'],
  kick: ['Kick', 'Find the busiest moments of a stream.', 'xqc'],
  instagram: ['Instagram'],
  facebook: ['Facebook'],
};
const names = ['youtube', 'twitch', 'bluesky', 'mastodon', 'kick'];
function Mark({ p, icons }) {
  const Brand = icons[{ youtube: 'Youtube', instagram: 'Instagram', facebook: 'Facebook' }[p]];
  return (
    <span className={'net-icon ' + p}>
      {Brand ? (
        <Brand size={28} />
      ) : (
        <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">
          {p === 'kick' ? (
            <path d="M2 2h7v7h3V6h3V2h7v8h-4v4h4v8h-7v-4h-3v-3H9v7H2z" />
          ) : p === 'bluesky' ? (
            <path d="M12 11C9 5 2 0 1 4c-.3 2 0 6 1.5 7 1 .7 3 .8 4 .6-5 1-5.5 4.3-2 7.7 3.4 3.2 6-1.1 7.5-5 1.5 3.9 4.1 8.2 7.5 5 3.5-3.4 3-6.7-2-7.7 1 .2 3 .1 4-.6C23 10 23.3 6 23 4c-1-4-8 1-11 7Z" />
          ) : p === 'twitch' ? (
            <path
              fillRule="evenodd"
              d="M4 1h19v13l-6 6h-5l-4 4v-4H2V6zm2 2v13h5v3l3-3h4l3-3V3zm5 3h2v6h-2zm5 0h2v6h-2z"
            />
          ) : (
            <path
              fillRule="evenodd"
              d="M2 8q0-6 6-6h8q6 0 6 6v5q0 5-6 5h-6l-4-.6q1 3 8 2v2.3Q2 24 2 13Zm4 6h2V9a1.5 1.5 0 0 1 3 0v4h2V9a1.5 1.5 0 0 1 3 0v5h2V9q0-3.7-3.4-3.7Q13 5.3 12 7q-1-1.7-2.6-1.7Q6 5.3 6 9Z"
            />
          )}
        </svg>
      )}
    </span>
  );
}

export function SocialHome({ icons, logo, user, logout, select, youtubeId }) {
  const [available, setAvailable] = useState(null);
  const [showAI, setShowAI] = useState(false);
  const [attempt, retry] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    getPublic('platforms', ctrl.signal)
      .then((d) => {
        if (!ctrl.signal.aborted) setAvailable(d);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true);
      });
    return () => ctrl.abort();
  }, [attempt]);
  const sorted = [...names].sort((a, b) => Number(!!available?.[b]) - Number(!!available?.[a]));
  return (
    <div className="nx nx-hub">
      <AnalyticsSky />
      <header>
        <div className="nx-wrap nx-row">
          {logo}
          <div className="nx-line">
            {user ? (
              <>
                <span className="nx-email">{user.email}</span>
                <button className="nx-btn" onClick={logout}>
                  <LogOut size={15} /> Sign out
                </button>
              </>
            ) : (
              <button
                className="nx-btn ax-toggle"
                type="button"
                aria-expanded={showAI}
                aria-controls="public-ai"
                onClick={() => setShowAI((open) => !open)}
              >
                {showAI ? <X size={15} /> : <Sparkles size={15} />} {showAI ? 'Close' : 'How AI works'}
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="nx-wrap">
        {!user && (
          <div id="public-ai" hidden={!showAI}>
            {showAI && <AIExplainer />}
          </div>
        )}
        <div className="nx-intro">
          <span className="hub-kicker">
            <ChartNoAxesCombined size={16} /> Creator analytics
          </span>
          <h1>
            Choose a <span>platform</span>
          </h1>
          <p>Track your growth, find your next idea and plan brand deals.</p>
        </div>
        {failed && (
          <div role="alert" className="nx-alert">
            Couldn’t load your platforms.{' '}
            <button
              className="nx-btn"
              onClick={() => {
                setFailed(false);
                retry((n) => n + 1);
              }}
            >
              Try again
            </button>
          </div>
        )}
        <div className="hub-title">
          <h2>Platforms</h2>
          {available && <span>{names.filter((k) => available[k]).length} available</span>}
          <i />
        </div>
        <div className="nx-grid">
          {sorted.map((p, i) => {
            const [name, desc] = cards[p];
            const ready = available?.[p];
            const saved = p === 'youtube' ? youtubeId : readSaved(profileKey(user, p));
            return (
              <button
                key={p}
                className={'nx-card nx-' + p}
                style={{ '--order': i }}
                disabled={!ready}
                aria-label={name}
                onClick={() => select(p)}
              >
                <CardGraph platform={p} />
                <div className="nx-row">
                  <Mark p={p} icons={icons} />
                  <span className="nx-arrow">
                    <ArrowUpRight size={19} />
                  </span>
                </div>
                <strong>{name}</strong>
                <p>{desc}</p>
                <span className="nx-link">
                  {!available && !failed
                    ? 'Checking…'
                    : !ready
                      ? 'Currently unavailable'
                      : saved
                        ? p !== 'youtube'
                          ? 'Open @' + saved.replace(/^@/, '')
                          : 'Open dashboard'
                        : 'Add handle'}{' '}
                  {ready && <ArrowRight size={15} />}
                </span>
              </button>
            );
          })}
        </div>
        <h2 className="nx-soon">Coming soon</h2>
        <div className="nx-later">
          {['facebook', 'instagram'].map((p) => (
            <button disabled key={p} aria-label={cards[p][0] + ' coming soon'}>
              <Mark p={p} icons={icons} />
              <span>
                <strong>{cards[p][0]}</strong>
                <small>Coming soon</small>
              </span>
              <LockKeyhole size={17} />
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}

export function SocialDashboard({ platform: p, icons, user, back, logo, logout }) {
  const key = profileKey(user, p);
  const [name, , example] = cards[p];
  const [handle, select] = useState(() => readSaved(key));
  const [input, setInput] = useState(handle);
  const [data, setData] = useState(null);
  const [error, report] = useState('');
  const [busy, wait] = useState(!!handle);
  const [attempt, retry] = useState(0);
  const [change, edit] = useState(false);
  const refresh = () => retry((n) => n + 1);
  useEffect(() => {
    if (!handle) return;
    const ctrl = new AbortController();
    wait(true);
    report('');
    getPublic('social/' + p + '?handle=' + encodeURIComponent(handle), ctrl.signal)
      .then((d) => {
        if (ctrl.signal.aborted) return;
        setData(d);
        remember(key, handle);
        edit(false);
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) report(e.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) wait(false);
      });
    return () => ctrl.abort();
  }, [handle, key, p, attempt]);
  const submit = (value) => {
    if (!value.trim()) return;
    setInput(value.trim());
    report('');
    wait(true);
    if (value.trim() !== handle) {
      setData(null);
      select(value.trim());
    } else refresh();
  };
  const mark = <Mark p={p} icons={icons} />;
  const forget = () => {
    remember(key, '');
    select('');
    setInput('');
    setData(null);
    edit(false);
    wait(false);
    report('');
  };
  return (
    <div className={'nx nx-' + p}>
      {data && !change ? (
        <React.Suspense
          fallback={
            <div className="nx-entry">
              <main role="status">
                <div className="nx-line">
                  <LoaderCircle className="nx-spin" size={18} />
                  Opening {name}…
                </div>
              </main>
            </div>
          }
        >
          <StudioReport
            initial={data}
            key={data.handle}
            back={back}
            logo={logo}
            mark={mark}
            name={name}
            user={user}
            logout={logout}
            busy={busy}
            refresh={refresh}
            error={error}
            switchProfile={() => {
              edit(true);
              setInput('');
              window.scrollTo(0, 0);
            }}
            storageKey={key + '.' + data.handle.toLowerCase()}
          />
        </React.Suspense>
      ) : (
        <div className="nx-entry">
          <header className="nx-wrap nx-row">
            {logo}
            <button className="nx-btn" onClick={back}>
              <ArrowLeft size={16} />
              All platforms
            </button>
          </header>
          <main>
            <form
              className="nx-box nx-search"
              onSubmit={(e) => {
                e.preventDefault();
                submit(input);
              }}
            >
              <Art platform={p} />
              {mark}
              {data && (
                <button
                  type="button"
                  className="nx-btn nx-close"
                  aria-label="Cancel"
                  onClick={() => {
                    edit(false);
                    setInput(handle);
                  }}
                >
                  <X size={18} />
                </button>
              )}
              <h1>{name} analytics</h1>
              <p>
                {p === 'mastodon'
                  ? 'Enter your username, including your server if you use a different one from mastodon.social.'
                  : p === 'bluesky'
                    ? 'Enter your username or full Bluesky handle.'
                    : 'Enter your public ' + name + ' username to open your dashboard.'}
              </p>
              <label>
                <Search size={18} />
                <input
                  aria-label={name + ' handle'}
                  autoFocus
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={240}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={example}
                  required
                />
              </label>
              <button className="nx-primary" disabled={busy || !input.trim()}>
                {busy ? (
                  <>
                    <LoaderCircle className="nx-spin" size={18} />
                    Finding profile…
                  </>
                ) : (
                  <>
                    View analytics <ArrowRight size={17} />
                  </>
                )}
              </button>
              {error && (
                <div className="nx-alert" role="alert">
                  <AlertCircle size={18} />
                  {error}
                </div>
              )}
              <div className="nx-try">
                Explore an example{' '}
                <button type="button" disabled={busy} onClick={() => submit(example)}>
                  Try {example}
                </button>
              </div>
              {readSaved(key) && (
                <button type="button" className="nx-forget" onClick={forget}>
                  Forget saved handle
                </button>
              )}
            </form>
          </main>
        </div>
      )}
    </div>
  );
}
const sampleMetrics = {
  youtube: ['Subscribers', 'Views', 'Videos', 'Likes'],
  kick: ['Live viewers', 'Peak viewers', 'Minutes live', 'Viewers'],
  twitch: ['Followers', 'Live viewers', 'Videos', 'Views'],
  bluesky: ['Followers', 'Following', 'Posts', 'Reposts'],
  mastodon: ['Followers', 'Following', 'Statuses', 'Boosts'],
};
export function PlatformPicker({ active, change, icons }) {
  return (
    <div className="net-picker">
      <small>Preview a platform</small>
      <div>
        {names.map((p) => (
          <button
            key={p}
            aria-pressed={active === p}
            aria-label={'Preview ' + cards[p][0]}
            title={cards[p][0]}
            onClick={() => change(p)}
          >
            <Mark icons={icons} p={p} />
          </button>
        ))}
      </div>
      <strong>{cards[active][0]}</strong>
    </div>
  );
}
export function PlatformPreview({ platform, icons }) {
  const [name] = cards[platform];
  const unit = sampleMetrics[platform][3];
  return (
    <div className="hero-dashboard-shell">
      <div className="preview-window soc-example">
        <div className="preview-topbar">
          <span className="preview-brand">Creator HQ</span>
          <span className="preview-live">SAMPLE DATA</span>
        </div>
        <div className="soc-preview-content">
          <div className="net-title">
            <Mark p={platform} icons={icons} />
            <strong>{name} analytics</strong>
          </div>
          <div className="preview-stats">
            {sampleMetrics[platform].slice(0, platform === 'kick' ? 3 : 4).map((label, i) => (
              <div className="preview-stat" key={label}>
                <div className="preview-stat-label">{label}</div>
                <div className="preview-stat-value">
                  {
                    (platform === 'kick'
                      ? ['2,100', '2,100', '38', '2,100']
                      : ['128.4K', '642', platform === 'twitch' ? '12' : '214', '5.1K'])[i]
                  }
                </div>
              </div>
            ))}
          </div>
          <div className="soc-example-posts">
            <strong>
              {platform === 'kick'
                ? 'Viewers during this session'
                : unit + ' on recent ' + (platform === 'twitch' ? 'videos' : 'posts')}
            </strong>
            {(platform === 'kick'
              ? ['Now', '10 seconds ago', '20 seconds ago', '30 seconds ago']
              : ['Behind the scenes', 'Studio tour', 'Editing workflow', 'Community Q&A']
            ).map((title, i) => (
              <div key={title}>
                <div className="net-row">
                  <span>{title}</span>
                  <b>{[2100, 1500, 900, 600][i].toLocaleString()}</b>
                </div>
                <div className="net-track">
                  <i style={{ width: [100, 71, 43, 29][i] + '%' }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
