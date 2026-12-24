import React, { useEffect, useRef, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import toast, { Toaster } from 'react-hot-toast';
import { db } from './firebase';
import { useUserAuth } from './context/AuthContext';
import './App.css';

/* -------------------------------------------------------------------------- */
/*                               ICON LIBRARY                                 */
/* -------------------------------------------------------------------------- */

import {
  Play,
  ArrowRight,
  ArrowUpRight,
  Menu,
  X,
  LayoutDashboard,
  AudioLines,
  DollarSign,
  Zap,
  Settings2,
  LogOut,
  Users,
  Eye,
  Video,
  Globe,
  Star,
  ChevronRight,
  ArrowLeftRight,
  Lock,
  Check,
  EyeOff,
  Sparkles,
  RefreshCw,
} from 'lucide-react';

import './studio.css';

const CreatorStudio = React.lazy(() => import('./StudioExtras'));

const Icon = {
  Play,
  ArrowRight,
  ArrowUpRight,
  Menu,
  X,
  Grid: LayoutDashboard,
  Brain: AudioLines,
  Dollar: DollarSign,
  Zap,
  Settings: Settings2,
  LogOut,
  Users,
  Eye,
  Video,
  Globe,
  Star,
  ChevronRight,
  Switch: ArrowLeftRight,
  Lock,
  Check,
  EyeOn: Eye,
  EyeOff,
  Spark: Sparkles,

  Youtube: ({ size = 22, fill = 'currentColor' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill}>
      <path d="M23.5 6.19a3.01 3.01 0 0 0-2.12-2.13C19.51 3.56 12 3.56 12 3.56s-7.51 0-9.38.5A3.01 3.01 0 0 0 .5 6.19C0 8.07 0 12 0 12s0 3.93.5 5.81a3.01 3.01 0 0 0 2.12 2.13c1.87.5 9.38.5 9.38.5s7.51 0 9.38-.5a3.01 3.01 0 0 0 2.12-2.13C24 15.93 24 12 24 12s0-3.93-.5-5.81Z" />
      <path d="m9.55 15.57 6.27-3.57-6.27-3.57v7.14Z" fill="#fff" />
    </svg>
  ),
  Instagram: ({ size = 22 }) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
      <circle cx="12" cy="12" r="4.3" />
      <circle cx="17.3" cy="6.8" r="1" fill="currentColor" stroke="none" />
    </svg>
  ),
  Facebook: ({ size = 22 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07c0 6.02 4.39 11 10.13 11.93v-8.44H7.08v-3.49h3.05V9.72c0-3.03 1.79-4.7 4.53-4.7 1.31 0 2.68.24 2.68.24v2.96h-1.51c-1.49 0-1.96.93-1.96 1.88v2.27h3.34l-.53 3.49h-2.81V24C19.61 23.07 24 18.09 24 12.07Z" />
    </svg>
  ),
};

/* -------------------------------------------------------------------------- */
/*                              HELPER COMPONENTS                             */
/* -------------------------------------------------------------------------- */

// Two reusable SVG layers. The pointer only translates the whole ribbon.
// No canvas redraw, per-frame path generation, or React state on mouse moves.
const StudioWaves = React.memo(function StudioWaves() {
  const ref = useRef(null);
  useEffect(() => {
    const layer = ref.current;
    const page = layer.parentElement;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0,
      visible = false,
      dx = 0,
      dy = 0;
    function apply() {
      frame = 0;
      layer.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0)';
    }
    function move(e) {
      if (!visible || preference.matches || e.pointerType !== 'mouse') return;
      dx = (e.clientX / window.innerWidth - 0.5) * 54;
      dy = (e.clientY / window.innerHeight - 0.5) * 70;
      if (!frame) frame = requestAnimationFrame(apply);
    }
    function home() {
      dx = 0;
      dy = 0;
      cancelAnimationFrame(frame);
      apply();
    }
    function update() {
      layer.classList.toggle('running', visible && !document.hidden && !preference.matches);
      if (!visible || preference.matches) home();
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer.observe(page);
    page.addEventListener('pointermove', move, { passive: true });
    page.addEventListener('pointerleave', home);
    document.addEventListener('visibilitychange', update);
    preference.addEventListener('change', update);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      page.removeEventListener('pointermove', move);
      page.removeEventListener('pointerleave', home);
      document.removeEventListener('visibilitychange', update);
      preference.removeEventListener('change', update);
    };
  }, []);
  return (
    <div aria-hidden="true" className="silk" ref={ref}>
      {[0, 1].map((layer) => (
        <svg key={layer} viewBox="0 0 1500 520" preserveAspectRatio="none" fill="none">
          <defs>
            <linearGradient id={'silk' + layer} x1="0%" x2="100%">
              <stop stopColor="#67e8f9" />
              <stop offset=".32" stopColor="#9086ff" />
              <stop offset=".6" stopColor="#da87ff" />
              <stop offset="1" stopColor="#5eead4" />
            </linearGradient>
          </defs>
          <path
            fill={'url(#silk' + layer + ')'}
            opacity={layer === 0 ? 0.085 : 0.065}
            d={
              layer === 0
                ? 'M-40 230 C325 550 514 500 802 245 S1280 50 1550 220 C1250 205 1096 102 802 336 C514 331 325 420 -40 360 Z'
                : 'M-40 240 C320 80 540 555 810 312 S1250 200 1550 64 Q1260 350 810 390 C540 451 320 262 -40 357 Z'
            }
          />
          {Array.from({ length: 14 }, (_, i) => (
            <path
              key={i}
              stroke={'url(#silk' + layer + ')'}
              strokeWidth="1.25"
              strokeOpacity={0.15 + i * 0.018}
              d={
                layer === 0
                  ? 'M-40 ' +
                    (230 + i * 10) +
                    ' C325 ' +
                    (550 - i * 10) +
                    ' 514 ' +
                    (500 - i * 13) +
                    ' 802 ' +
                    (245 + i * 7) +
                    ' S1280 ' +
                    (50 + i * 15) +
                    ' 1550 220'
                  : 'M-40 ' +
                    (240 + i * 9) +
                    ' C320 ' +
                    (80 + i * 14) +
                    ' 540 ' +
                    (555 - i * 8) +
                    ' 810 ' +
                    (312 + i * 6) +
                    ' S1250 200 1550 ' +
                    (64 + i * 16)
              }
            />
          ))}
        </svg>
      ))}
    </div>
  );
});

function AppLogo({ compact = false }) {
  return (
    <div className={`app-logo ${compact ? 'compact' : ''}`}>
      <div className="app-logo-mark" aria-hidden="true">
        <svg width="25" height="25" viewBox="0 0 32 32" fill="none">
          <path
            d="M5 13v6M10 8v16M15 5v22"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
          />

          <path d="M20 8 30 16 20 24Z" fill="currentColor" />
        </svg>
      </div>
      <span>
        Social<span>Dash</span>
      </span>
    </div>
  );
}

function BackgroundFX({ landing = false }) {
  return (
    <div className={`background-fx ${landing ? 'landing-fx' : ''}`} aria-hidden="true">
      <div className="fx-orb fx-orb-a" />
      <div className="fx-orb fx-orb-b" />
      <div className="fx-orb fx-orb-c" />
      <div className="fx-grid" />
      <div className="fx-noise" />
    </div>
  );
}

const tourItems = [
  {
    id: 'analytics',
    icon: Icon.Grid,
    title: 'Channel analytics',
    line: 'Watch your channel grow.',
    color: '#b29bff',
    heading: 'See when your audience grows.',
    detail:
      'Compare the last 7 or 15 subscriber snapshots and spot gains and losses. Your studio checks the public count every minute while the tab is active.',
  },
  {
    id: 'intelligence',
    icon: Icon.Brain,
    title: 'Audience AI',
    line: 'Find the feedback that matters.',
    color: '#79cbff',
    heading: 'Hear what viewers are saying.',
    detail:
      'Compare your latest upload with your three most watched videos. Filter its most liked comments by sentiment.',
  },
  {
    id: 'monetization',
    icon: Icon.Dollar,
    title: 'Monetization',
    line: 'Price your next sponsorship.',
    color: '#67e4c4',
    heading: 'Try a sponsorship estimate.',
    detail:
      'Move the slider to change the rate per 1,000 views. This example uses 50,000 views per video. Your studio uses your channel average.',
  },
  {
    id: 'workspace',
    icon: Icon.Zap,
    title: 'Creator Command Center',
    line: 'Keep your next goal in sight.',
    color: '#f6b987',
    heading: 'Set a goal for your channel.',
    detail:
      'Track your next subscriber milestone alongside your videos, comments and sponsorship estimates. The studio celebrates when you cross your goal.',
  },
];

function TourExample({ item }) {
  const [rate, setRate] = useState(20);
  const [limit, setLimit] = useState(7);
  const [tone, setTone] = useState(0);
  const [goal, setGoal] = useState(130000);
  const samples = [
    ['Positive', 'The lighting walkthrough helped me film my first video.', 82],
    ['Neutral', 'Which lens did you use for the opening shot?', 12],
    ['Negative', 'The music was too loud during the interview.', 6],
  ];
  const counts = [18, 29, 34, 22, 42, 48, 38, 40, 50, 63, 58, 75, 70, 83, 97].slice(-limit);
  return (
    <div className="tour-example">
      <div className="tour-example-head">
        <span>Sample data</span>
        {item === 0 ? (
          <div className="tour-options">
            {[7, 15].map((n) => (
              <button
                key={n}
                aria-label={'Last ' + n + ' snapshots'}
                aria-pressed={limit === n}
                onClick={() => setLimit(n)}
              >
                {n} snapshots
              </button>
            ))}
          </div>
        ) : item === 1 ? (
          <b>
            {samples[tone][2]}% {samples[tone][0].toLowerCase()}
          </b>
        ) : item === 2 ? (
          <b>${(50 * rate).toLocaleString('en-US')} per video</b>
        ) : (
          <b>{((128420 / goal) * 100).toFixed(1)}% of goal</b>
        )}
      </div>
      {item === 0 && (
        <div className="tour-bars" key={limit} aria-label="Example subscriber history">
          {counts.map((h, i) => (
            <i key={i} style={{ height: h + '%', animationDelay: i * 22 + 'ms' }} />
          ))}
        </div>
      )}
      {item === 1 && (
        <>
          <div className="tour-options">
            {samples.map(([label], i) => (
              <button key={label} onClick={() => setTone(i)} aria-pressed={tone === i}>
                {label}
              </button>
            ))}
          </div>
          <p key={tone} className="tour-quote">
            “{samples[tone][1]}”
          </p>
        </>
      )}
      {item === 2 && (
        <label className="tour-rate">
          Rate per 1,000 views <b>${rate}</b>
          <input
            type="range"
            min="5"
            max="60"
            value={rate}
            onChange={(e) => setRate(Number(e.target.value))}
          />
        </label>
      )}
      {item === 3 && (
        <>
          <div className="tour-progress">
            <i style={{ width: (128420 / goal) * 100 + '%' }} />
          </div>
          <div className="tour-options" aria-label="Example subscriber goal">
            {[130000, 150000, 200000].map((n) => (
              <button key={n} aria-pressed={goal === n} onClick={() => setGoal(n)}>
                {n / 1000}K
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function scrollMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
}

function StudioTour({ item, select, onGetStarted }) {
  const active = tourItems[item];
  const detail = useRef(null);
  function chooseTool(index) {
    select(index);
    // Keep the example visible when a card is near the bottom of the screen.
    requestAnimationFrame(() => {
      const panel = detail.current;
      if (panel && panel.getBoundingClientRect().bottom > window.innerHeight) {
        panel.scrollIntoView({ block: 'nearest', behavior: scrollMotion() });
      }
    });
  }
  return (
    <>
      <section id="features" aria-labelledby="tour-title" className="sd-tour">
        <div className="tour-head">
          <h2 id="tour-title">Explore your studio</h2>
          <span>Try a tool</span>
        </div>
        <div className="tour-grid">
          {tourItems.map(({ id, title, line, icon: Glyph, color }, i) => (
            <button
              type="button"
              key={id}
              aria-pressed={item === i}
              aria-controls="tour-detail"
              className="tour-tile"
              onClick={() => chooseTool(i)}
              style={{ '--accent': color }}
            >
              <span>
                <i>
                  <Glyph size={20} />
                </i>
                <Icon.ArrowUpRight size={17} />
              </span>
              <strong>{title}</strong>
              <small>{line}</small>
            </button>
          ))}
        </div>
        <div id="tour-detail" ref={detail} aria-live="polite" style={{ '--accent': active.color }}>
          <div className="tour-demo" key={active.id}>
            <div>
              <h3>{active.heading}</h3>
              <p>{active.detail}</p>
            </div>
            <TourExample item={item} />
          </div>
        </div>
      </section>
      <section id="workflow" className="tour-start" aria-label="How it works">
        <div>
          <h2>How it works</h2>
          <ol>
            {['Create an account', 'Add your YouTube channel ID', 'Explore your analytics'].map(
              (label, i) => (
                <li key={label}>
                  <b>{i + 1}</b>
                  {label}
                </li>
              ),
            )}
          </ol>
        </div>
        <button className="nav-cta" onClick={onGetStarted}>
          Get started <Icon.ArrowRight size={17} />
        </button>
      </section>
    </>
  );
}

// A fixed pool of particles moves away from the pointer and settles back.
// Stop scheduling frames when the page is idle, hidden or in reduced motion.
const PointerDrift = React.memo(function PointerDrift() {
  const ref = useRef(null);
  useEffect(() => {
    const field = ref.current;
    const media = window.matchMedia(
      '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)',
    );
    const dots = Array.from(field.children, (node, i) => ({
      node,
      x: ((i % 10) + 0.18 + (0.62 * ((i * 17) % 23)) / 23) / 10,
      y: (Math.floor(i / 10) + 0.15 + (0.7 * ((i * 13) % 19)) / 19) / 6,
      dx: 0,
      dy: 0,
    }));
    let frame = 0,
      px = -1000,
      py = -1000,
      width = 0,
      height = 0;
    const glow = field.nextElementSibling;
    let pointerChanged = false;
    function render() {
      frame = 0;
      if (!media.matches || document.hidden) return;
      if (pointerChanged) {
        pointerChanged = false;
        glow.style.opacity = '1';
        glow.style.transform = 'translate3d(' + px + 'px,' + py + 'px,0)';
      }
      let moving = false;
      for (const d of dots) {
        const x = d.x * width - px,
          y = d.y * height - py;
        const r = Math.max(1, Math.hypot(x, y));
        const force = (76 * Math.max(0, 1 - r / 178) ** 2) / r;
        const dx = x * force - d.dx,
          dy = y * force - d.dy;
        if (Math.abs(dx) + Math.abs(dy) < 0.12) continue;
        moving = true;
        d.dx += dx * 0.17;
        d.dy += dy * 0.17;
        d.node.style.transform = 'translate3d(' + d.dx + 'px,' + d.dy + 'px,0)';
      }
      if (moving) frame = requestAnimationFrame(render);
    }
    function wake() {
      if (!frame && media.matches && !document.hidden) frame = requestAnimationFrame(render);
    }
    function move(e) {
      if (!media.matches || e.pointerType !== 'mouse') return;
      px = e.clientX;
      py = e.clientY;
      pointerChanged = true;
      wake();
    }
    function leave() {
      px = py = -1000;
      pointerChanged = false;
      glow.style.opacity = '0';
      wake();
    }
    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      width = window.innerWidth;
      height = window.innerHeight;
      dots.forEach((d) => {
        d.dx = 0;
        d.dy = 0;
        d.node.style.transform = 'none';
        d.node.style.left = d.x * 100 + '%';
        d.node.style.top = d.y * 100 + '%';
      });
      leave();
    }
    reset();
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    window.addEventListener('blur', leave);
    window.addEventListener('resize', reset);
    document.addEventListener('visibilitychange', reset);
    media.addEventListener('change', reset);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
      window.removeEventListener('blur', leave);
      window.removeEventListener('resize', reset);
      document.removeEventListener('visibilitychange', reset);
      media.removeEventListener('change', reset);
    };
  }, []);
  return (
    <div className="sd-drift" aria-hidden="true">
      <div ref={ref}>
        {Array.from({ length: 60 }, (_, i) => (
          <i key={i} />
        ))}
      </div>
      <span />
    </div>
  );
});

function MiniDashboardPreview() {
  const bars = [52, 68, 44, 79, 62, 91, 73, 97, 84, 100];
  return (
    <div className="hero-dashboard-shell">
      <div className="preview-glow" />
      <div className="preview-window">
        <div className="preview-topbar">
          <div className="preview-brand">
            <div className="tiny-dot red" />
            <div className="tiny-dot amber" />
            <div className="tiny-dot green" />
            <span>Creator HQ</span>
          </div>
          <div className="preview-live">
            <span /> STUDIO PREVIEW
          </div>
        </div>

        <div className="preview-body">
          <div className="preview-sidebar">
            <div className="preview-sidebar-logo">
              <Icon.Play size={11} />
            </div>
            <div className="preview-side-line active" />
            <div className="preview-side-line" />
            <div className="preview-side-line" />
            <div className="preview-side-line" />
            <div className="preview-side-line short" />
          </div>

          <div className="preview-main">
            <div className="preview-heading-row">
              <div>
                <div className="preview-kicker">YOUTUBE ANALYTICS</div>
                <div className="preview-title">Creator Performance</div>
              </div>
              <div className="preview-sync">Sample data</div>
            </div>

            <div className="preview-stats">
              {[
                ['Subscribers', '128,420', '+3.2%'],
                ['Views', '4.82M', '+8.7%'],
                ['Published', '214', '+1.4%'],
                ['Reach', '6.12M', '+5.1%'],
              ].map(([label, value, delta]) => (
                <div className="preview-stat" key={label}>
                  <div className="preview-stat-label">{label}</div>
                  <div className="preview-stat-value">{value}</div>
                  <div className="preview-stat-delta">{delta}</div>
                </div>
              ))}
            </div>

            <div className="preview-grid">
              <div className="preview-panel preview-chart-panel">
                <div className="preview-panel-header">
                  <div>
                    <strong>Subscriber history</strong>
                    <small>Subscriber trajectory</small>
                  </div>
                  <span className="preview-chip">PREVIEW</span>
                </div>
                <div className="preview-chart">
                  <svg viewBox="0 0 700 220" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="previewFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#a78bfa" stopOpacity="0.34" />
                        <stop offset="1" stopColor="#a78bfa" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M0 196 C70 184 98 164 142 170 S220 152 268 142 S346 120 390 132 S462 92 505 102 S588 58 700 28 V220 H0Z"
                      fill="url(#previewFill)"
                    />
                    <path
                      d="M0 196 C70 184 98 164 142 170 S220 152 268 142 S346 120 390 132 S462 92 505 102 S588 58 700 28"
                      fill="none"
                      stroke="#a78bfa"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="preview-chart-bars">
                    {bars.map((height, i) => (
                      <span key={i} style={{ height: `${height}%` }} />
                    ))}
                  </div>
                </div>
              </div>

              <div className="preview-panel">
                <div className="preview-panel-header">
                  <div>
                    <strong>Audience AI</strong>
                    <small>Comment intelligence</small>
                  </div>
                  <Icon.Brain size={15} />
                </div>
                <div className="ai-score">
                  <div className="ai-score-ring">
                    <span>82%</span>
                  </div>
                  <div>
                    <div className="ai-score-title">Positive feedback</div>
                    <div className="ai-score-copy">Latest video sample</div>
                  </div>
                </div>
                <div className="sentiment-mini">
                  <div>
                    <span>Positive</span>
                    <b>82%</b>
                  </div>
                  <div className="sentiment-track">
                    <i style={{ width: '82%' }} />
                  </div>
                  <div>
                    <span>Neutral</span>
                    <b>12%</b>
                  </div>
                  <div className="sentiment-track">
                    <i style={{ width: '12%' }} />
                  </div>
                  <div>
                    <span>Negative</span>
                    <b>6%</b>
                  </div>
                  <div className="sentiment-track">
                    <i style={{ width: '6%' }} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function LandingPage({ onLogin, onGetStarted }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const [item, setItem] = useState(0);
  const scrollTo = (id) => {
    const option = tourItems.findIndex((entry) => entry.id === id);
    if (option !== -1) setItem(option);
    setMobileOpen(false);
    const target = option === -1 ? id : 'features';
    document.getElementById(target)?.scrollIntoView({ behavior: scrollMotion(), block: 'start' });
  };
  return (
    <div className="public-page">
      <BackgroundFX landing />
      <StudioWaves />
      <PointerDrift />

      <header className="public-nav">
        <div className="public-nav-inner">
          <button
            className="nav-logo-button"
            onClick={() => window.scrollTo({ top: 0, behavior: scrollMotion() })}
          >
            <AppLogo />
          </button>

          <nav className={`public-links ${mobileOpen ? 'open' : ''}`}>
            <button onClick={() => scrollTo('features')}>Features</button>
            <button onClick={() => scrollTo('intelligence')}>Audience AI</button>
            <button onClick={() => scrollTo('monetization')}>Monetization</button>
            <button onClick={() => scrollTo('workflow')}>How it works</button>
            <div className="mobile-nav-actions">
              <button className="nav-login" onClick={onLogin}>
                Login
              </button>
              <button className="nav-cta" onClick={onGetStarted}>
                Get started <Icon.ArrowRight size={16} />
              </button>
            </div>
          </nav>

          <div className="desktop-nav-actions">
            <button className="nav-login" onClick={onLogin}>
              Login
            </button>
            <button className="nav-cta" onClick={onGetStarted}>
              Get started <Icon.ArrowRight size={16} />
            </button>
          </div>

          <button
            className="mobile-menu"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label="Toggle menu"
            type="button"
          >
            <span className="mobile-menu-icon">
              {mobileOpen ? <Icon.X size={22} /> : <Icon.Menu size={22} />}
            </span>
          </button>
        </div>
      </header>

      <main>
        <section className="hero-section">
          <div className="hero-copy">
            <div className="hero-badge">
              <span className="badge-pulse" />
              YOUTUBE / CREATOR STUDIO
            </div>

            <h1 aria-label="Know what clicks.">
              Know what
              <span>clicks.</span>
            </h1>

            <p className="hero-description">
              Track your channel, see what viewers are saying and price your next sponsorship in one
              studio.
            </p>

            <div className="hero-actions">
              <button className="hero-primary" onClick={onGetStarted}>
                Open my studio
                <Icon.ArrowRight size={18} />
              </button>
              <button className="hero-secondary" onClick={() => scrollTo('features')}>
                <span className="play-circle">
                  <Icon.Play size={12} />
                </span>
                Take a tour
              </button>
            </div>

            <div className="hero-proof-row">
              <div className="proof-item">
                <span className="proof-check">
                  <Icon.Check size={12} />
                </span>
                Channel stats
              </div>
              <div className="proof-item">
                <span className="proof-check">
                  <Icon.Check size={12} />
                </span>
                Audience AI
              </div>
              <div className="proof-item">
                <span className="proof-check">
                  <Icon.Check size={12} />
                </span>
                Monetization
              </div>
            </div>
          </div>

          <div className="hero-visual">
            <div className="floating-metric floating-left">
              <span className="metric-orb">
                <Icon.Users size={15} />
              </span>
              <div>
                <small>Subscribers</small>
                <strong>128.4K</strong>
                <b>+3.2%</b>
              </div>
            </div>

            <div className="floating-metric floating-right">
              <span className="metric-orb purple">
                <Icon.Brain size={15} />
              </span>
              <div>
                <small>Audience AI</small>
                <strong>82%</strong>
                <b>Positive</b>
              </div>
            </div>

            <MiniDashboardPreview />
          </div>
        </section>

        <StudioTour item={item} select={setItem} onGetStarted={onGetStarted} />
      </main>

      <footer className="public-footer">
        <div className="public-footer-inner">
          <AppLogo compact />
          <span>Your YouTube creator studio.</span>
          <span className="studio-copyright">© 2026 SocialDash. All rights reserved.</span>
        </div>
      </footer>
    </div>
  );
}

function friendlyAuthError(error, mode = 'login') {
  const code = error?.code || '';
  const raw = String(error?.message || '').toLowerCase();

  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    raw.includes('invalid-credential') ||
    raw.includes('wrong-password') ||
    raw.includes('user-not-found')
  ) {
    return 'Incorrect email or password. Please check your details and try again.';
  }

  if (code === 'auth/invalid-email') return 'Please enter a valid email address.';
  if (code === 'auth/email-already-in-use')
    return 'An account with this email already exists. Try logging in instead.';
  if (code === 'auth/weak-password') return 'Your password is too weak. Use at least 6 characters.';
  if (code === 'auth/too-many-requests')
    return 'Too many attempts. Please wait a moment and try again.';
  if (code === 'auth/network-request-failed')
    return 'Network error. Check your internet connection and try again.';

  return mode === 'signup'
    ? 'We could not create your account. Please try again.'
    : 'We could not sign you in. Please check your details and try again.';
}

function AuthPage({ isRegistering, setIsRegistering, onSuccess, onBack }) {
  const { login, signup, resetPassword } = useUserAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);

  const submit = async (event) => {
    event.preventDefault();

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      toast.error('Please enter your email and password.');
      return;
    }

    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      toast.error('Enter a valid email address.');
      return;
    }

    try {
      setBusy(true);
      if (isRegistering) {
        if (password.length < 6) {
          toast.error('Password must contain at least 6 characters.');
          return;
        }
        await signup(cleanEmail, password);
        toast.success('Workspace created successfully.');
      } else {
        await login(cleanEmail, password);
        toast.success('Welcome back.');
      }
      onSuccess?.();
    } catch (error) {
      toast.error(friendlyAuthError(error, isRegistering ? 'signup' : 'login'));
    } finally {
      setBusy(false);
    }
  };

  const sendReset = async () => {
    if (!email.trim()) {
      toast.error('Enter your email address first.');
      return;
    }
    try {
      setBusy(true);
      await resetPassword(email.trim());
      toast.success('Password reset email sent.');
      setForgotMode(false);
    } catch (error) {
      const message =
        error?.code === 'auth/user-not-found'
          ? 'No account was found with this email address.'
          : friendlyAuthError(error, 'login');
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <BackgroundFX />
      <StudioWaves />
      <div className="signin-wrap">
        <div className="auth-card signin-panel">
          <div className="signin-brand">
            <button
              type="button"
              className="auth-logo-button"
              onClick={onBack}
              aria-label="SocialDash home"
            >
              <AppLogo />
            </button>
            <div aria-hidden="true" className="signin-wave">
              {[6, 11, 17, 9, 14, 23, 29, 21, 13, 18, 24, 10, 15, 8, 4].map((n, i) => (
                <i key={i} style={{ height: n, animationDelay: -i * 0.115 + 's' }} />
              ))}
            </div>
          </div>
          <div
            className="signin-stage"
            key={forgotMode ? 'reset' : isRegistering ? 'register' : 'login'}
          >
            {!forgotMode ? (
              <>
                <h2>{isRegistering ? 'Create your account' : 'Welcome back'}</h2>
                <p className="auth-card-copy">
                  {isRegistering
                    ? 'Use your email to set up your studio.'
                    : 'Sign in to your creator studio.'}
                </p>

                <form onSubmit={submit} className="auth-form">
                  <label>
                    <span>Email address</span>
                    <input
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      type="email"
                      autoComplete="email"
                      placeholder="you@creator.com"
                    />
                  </label>

                  <label>
                    <span>Password</span>
                    <div className="auth-password">
                      <input
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={isRegistering ? 'new-password' : 'current-password'}
                        placeholder={isRegistering ? 'At least 6 characters' : 'Enter your password'}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <Icon.EyeOff /> : <Icon.EyeOn />}
                      </button>
                    </div>
                  </label>

                  {!isRegistering && (
                    <div className="auth-row-end">
                      <button
                        type="button"
                        className="auth-link"
                        disabled={busy}
                        onClick={() => {
                          setPassword('');
                          setShowPassword(false);
                          setForgotMode(true);
                        }}
                      >
                        Forgot password?
                      </button>
                    </div>
                  )}

                  <button className="auth-submit" type="submit" disabled={busy}>
                    {busy ? <span className="button-spinner" /> : null}
                    {busy ? 'Please wait…' : isRegistering ? 'Create account' : 'Sign in'}
                    {!busy && <Icon.ArrowRight size={17} />}
                  </button>
                </form>

                <button
                  className="auth-back-button"
                  disabled={busy}
                  onClick={() => {
                    setShowPassword(false);
                    setPassword('');
                    setIsRegistering((v) => !v);
                  }}
                >
                  {isRegistering ? 'Already have an account? ' : 'New to SocialDash? '}
                  <strong>{isRegistering ? 'Login' : 'Create an account'}</strong>
                </button>
              </>
            ) : (
              <>
                <h2>Reset your password</h2>
                <p className="auth-card-copy">Enter your email to get a reset link.</p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendReset();
                  }}
                  className="auth-form"
                >
                  <label>
                    <span>Email address</span>
                    <input
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      type="email"
                      autoComplete="email"
                      placeholder="you@creator.com"
                    />
                  </label>

                  <button className="auth-submit" type="submit" disabled={busy}>
                    {busy ? <span className="button-spinner" /> : null}
                    {busy ? 'Sending…' : 'Send Reset Link'}
                    {!busy && <Icon.ArrowRight size={17} />}
                  </button>
                </form>

                <button
                  className="auth-back-button"
                  disabled={busy}
                  onClick={() => setForgotMode(false)}
                >
                  Back to <strong>Login</strong>
                </button>
              </>
            )}
          </div>
        </div>
        <button className="signin-home" type="button" onClick={onBack}>
          <Icon.ArrowRight size={15} /> Back to website
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                              DASHBOARD UTILS                               */
/* -------------------------------------------------------------------------- */

function NavItem({ icon, label, active, onClick, collapsed }) {
  return (
    <button
      className={`dash-nav-item ${active ? 'active' : ''}`}
      onClick={onClick}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      title={label}
    >
      <span className="dash-nav-icon">{icon}</span>
      {!collapsed && <span>{label}</span>}
      {active && <span className="dash-nav-indicator" />}
    </button>
  );
}

const TABS = [
  { id: 'dashboard', label: 'Overview', icon: <Icon.Grid /> },
  { id: 'nlp', label: 'Audience AI', icon: <Icon.Brain /> },
  { id: 'revenue', label: 'Monetization', icon: <Icon.Dollar /> },
];

/* -------------------------------------------------------------------------- */
/*                                 APP ROOT                                   */
/* -------------------------------------------------------------------------- */

const API_URL = import.meta.env.VITE_API_URL?.trim();

async function request(route, id, signal) {
  if (!API_URL) {
    throw Error('Missing API URL');
  }

  const url = API_URL.replace(/\/$/, '') + '/api/' + route + '/' + encodeURIComponent(id);

  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
  });

  if (!response.ok) {
    throw Error('HTTP ' + response.status);
  }

  const data = await response.json();

  if (data?.error) {
    throw Error(data.error);
  }

  return data;
}

export default function App() {
  const { user, logout } = useUserAuth();

  const [showLanding, setShowLanding] = useState(true);
  const [isRegistering, setIsRegistering] = useState(false);

  const [workspace, setWorkspace] = useState(null);
  const [tab, setTab] = useState('dashboard');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState('');

  const [channelId, setChannelId] = useState('');
  const [tempId, setTempId] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const [stats, setStats] = useState(null);
  const [history, setHistory] = useState([]);
  const [nlp, setNlp] = useState(null);
  const authWasReady = useRef(false);
  const [paused, setPaused] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [problem, setProblem] = useState('');

  const [analysisAttempt, retryAnalysis] = React.useReducer((n) => n + 1, 0);
  const [analysisError, setAnalysisError] = useState('');

  const [revision, refresh] = React.useReducer((n) => n + 1, 0);

  const uid = user?.uid;

  useEffect(() => {
    let active = true;

    setWorkspace(null);
    setPaused(false);
    setSyncing(false);
    setAnalysisError('');
    setProblem('');
    setChannelId('');
    setStats(null);
    setHistory([]);
    setNlp(null);
    setTab('dashboard');
    setTempId('');
    setIsSettingsOpen(false);
    setIsLoading(false);

    if (!uid) {
      if (authWasReady.current) {
        setShowLanding(false);
      }

      return;
    }

    authWasReady.current = true;

    setShowLanding(false);
    setLoadingMsg('Opening your studio…');
    setIsLoading(true);

    getDoc(doc(db, 'users', uid, 'profile', 'youtube'))
      .then((snap) => {
        if (!active) return;

        const id = snap.data()?.accountId;

        if (id) {
          setChannelId(id);
          setWorkspace('youtube');
        }
      })
      .catch(() => {
        if (active) {
          toast.error('Could not read your saved channel. Select YouTube to retry.');
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [uid]);

  const openAuth = (register = false) => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    setIsRegistering(register);
    setShowLanding(false);
  };

  const returnToLanding = () => {
    if (user) return;
    setShowLanding(true);
  };

  // Only one polling cycle may run at a time. Keep the previous cards visible during checks.
  const manualCheck = useRef(null);
  const pauseRef = useRef(false);
  const scheduleRef = useRef(null);
  useEffect(() => {
    pauseRef.current = paused;
    scheduleRef.current?.();
  }, [paused]);
  useEffect(() => {
    if (!uid || !workspace || !channelId) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer,
      busy = false,
      lastCheck = 0,
      previousCount,
      historyLoaded = false;
    const interval = 60000;

    function schedule() {
      clearTimeout(timer);
      if (signal.aborted || pauseRef.current || document.hidden || busy) return;
      timer = setTimeout(() => sync(false), Math.max(0, interval - (Date.now() - lastCheck)));
    }

    async function sync(manual) {
      if (busy || signal.aborted || (!manual && (pauseRef.current || document.hidden))) return;
      clearTimeout(timer);
      busy = true;
      lastCheck = Date.now();
      setSyncing(true);
      try {
        const data = await request('youtube', channelId, signal);
        if (signal.aborted) return;
        setStats({ ...data, checked_at: data.checked_at || new Date().toISOString() });
        setProblem('');
        if (manual || !historyLoaded || previousCount !== data.subscribers) {
          try {
            const rows = await request('history', channelId, signal);
            if (signal.aborted) return;
            if (Array.isArray(rows)) {
              setHistory(rows);
              historyLoaded = rows.length > 0;
            }
          } catch {
            historyLoaded = false;
            if (!signal.aborted) setProblem('Could not update subscriber history.');
          }
        }
        previousCount = data.subscribers;
      } catch (error) {
        if (!signal.aborted)
          setProblem(
            !API_URL
              ? 'Set VITE_API_URL in your frontend environment.'
              : error.message === 'Channel not found'
                ? 'Check the channel ID in Configuration.'
                : 'Channel sync failed. Check your connection or the API configuration.',
          );
      } finally {
        busy = false;
        if (!signal.aborted) {
          setSyncing(false);
          lastCheck = Date.now();
          schedule();
        }
      }
    }
    manualCheck.current = () => sync(true);
    scheduleRef.current = schedule;
    // Defer a tick so React development StrictMode can cancel the first mount.
    timer = setTimeout(() => sync(true), 0);
    document.addEventListener('visibilitychange', schedule);
    return () => {
      clearTimeout(timer);
      controller.abort();
      manualCheck.current = null;
      scheduleRef.current = null;
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [uid, workspace, channelId, revision]);

  const uploads = stats?.uploads_id;
  const [analysisBusy, setAnalysisBusy] = useState(false);
  useEffect(() => {
    if (!uid || !workspace || !uploads || tab !== 'nlp') {
      setAnalysisBusy(false);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    let timer,
      busy = false,
      due = 0;
    function check() {
      clearTimeout(timer);
      if (!signal.aborted && !document.hidden && !busy)
        timer = setTimeout(load, Math.max(0, due - Date.now()));
    }
    async function load() {
      if (document.hidden || signal.aborted || busy) return;
      busy = true;
      setAnalysisError('');
      setAnalysisBusy(true);
      try {
        const data = await request('nlp', uploads, signal);
        if (signal.aborted) return;
        if (!data || !('latest' in data) || !Array.isArray(data.top)) throw new Error('outdated');
        setNlp({ ...data, top: data.top.slice(0, 3), uploads });
      } catch (err) {
        if (!signal.aborted)
          setAnalysisError(
            err.message === 'outdated'
              ? 'Update the Audience AI endpoint on the server.'
              : 'Could not fetch audience data.',
          );
      } finally {
        if (!signal.aborted) {
          setAnalysisBusy(false);
          busy = false;
          due = Date.now() + 600000;
          check();
        }
      }
    }
    check();
    document.addEventListener('visibilitychange', check);
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [uid, workspace, tab, uploads, analysisAttempt]);

  function checkNow() {
    manualCheck.current?.();
    if (tab === 'nlp') retryAnalysis();
  }

  const selectWorkspace = async (platform) => {
    if (platform !== 'youtube') {
      toast('Meta integrations are coming soon.', { icon: '🔒' });
      return;
    }

    try {
      setIsLoading(true);
      setLoadingMsg('Checking integration status…');
      const snap = await getDoc(doc(db, 'users', user.uid, 'profile', 'youtube'));

      if (snap.exists() && snap.data().accountId) {
        const id = snap.data().accountId;
        setStats(null);
        setHistory([]);
        setNlp(null);
        setTab('dashboard');
        setChannelId(id);
        setWorkspace('youtube');

        setIsLoading(false);
      } else {
        setIsLoading(false);
        setIsSettingsOpen(true);
      }
    } catch {
      setIsLoading(false);
      setIsSettingsOpen(true);
    }
  };

  const connectChannel = async () => {
    const id = tempId.trim();

    if (!/^UC[\w-]{22}$/.test(id)) {
      toast.error('Enter the 24-character channel ID starting with UC.');
      return;
    }

    if (!user?.uid) {
      toast.error('Please log in again.');
      return;
    }

    try {
      setIsLoading(true);
      setLoadingMsg('Saving creator source…');

      // Save the channel ID to Firebase
      await setDoc(
        doc(db, 'users', user.uid, 'profile', 'youtube'),
        { accountId: id },
        { merge: true },
      );

      // Update UI immediately
      setChannelId(id);
      setIsSettingsOpen(false);
      setWorkspace('youtube');

      setStats(null);
      setHistory([]);
      setNlp(null);
      setTab('dashboard');
      setIsLoading(false);
      refresh();
    } catch (error) {
      console.error('Connect channel error:', error);

      toast.error(error?.message || 'Unable to connect your YouTube channel.');

      setIsLoading(false);
    }
  };
  /* Public entry point */
  if (!user && showLanding) {
    return (
      <>
        <LandingPage onLogin={() => openAuth(false)} onGetStarted={() => openAuth(true)} />
        <Toaster position="top-center" />
      </>
    );
  }

  /* Authentication */
  if (!user && !showLanding) {
    return (
      <>
        <AuthPage
          isRegistering={isRegistering}
          setIsRegistering={setIsRegistering}
          onSuccess={() => setShowLanding(false)}
          onBack={returnToLanding}
        />
        <Toaster position="top-center" />
      </>
    );
  }

  /* Loading */
  if (isLoading) {
    return (
      <div className="dashboard-loading fullscreen-loading">
        <BackgroundFX />
        <div className="loading-card glass-card">
          <div className="loading-logo">
            <AppLogo />
          </div>
          <div className="loading-spinner" />
          <h2>{loadingMsg || 'Preparing your creator workspace…'}</h2>
          <p>Checking your channel connection.</p>
        </div>
        <Toaster position="top-center" />
      </div>
    );
  }

 /* Workspace hub */
  if (!workspace) {
    return (
      <div className="workspace-page sd-workspace">
        <BackgroundFX />
        <StudioWaves />
        <PointerDrift />

        <header className="workspace-topbar">
          <div className="workspace-topbar-inner">
            <AppLogo />
            <div className="sd-ws-user-actions">
              {user?.email && (
                <span className="sd-ws-user-pill" title={user.email}>
                  <i />
                  <span>{user.email}</span>
                </span>
              )}
              <button type="button" className="dashboard-logout" onClick={logout}>
                <Icon.LogOut size={15} /> Logout
              </button>
            </div>
          </div>
        </header>

        <main className="workspace-center">
          <div className="sd-ws-badge">
            <span className="badge-pulse" />
            STEP 1 · CREATOR WORKSPACE
          </div>

          <h1>
            Connect your <span>creator studio.</span>
          </h1>
          <p>
            Link your YouTube channel to unlock live analytics, Audience AI, and sponsorship
            estimates. Instagram and Meta integrations are on the way.
          </p>

          <div className="workspace-grid">
            <button
              type="button"
              className="workspace-card active sd-ws-card-yt"
              onClick={() => selectWorkspace('youtube')}
            >
              <div className="sd-ws-card-head">
                <div className="workspace-card-icon youtube">
                  <Icon.Youtube size={26} />
                </div>
                <span className="workspace-pill active">
                  <i /> Ready to connect
                </span>
              </div>
              <h3>YouTube Studio</h3>
              <p>Real-time subscriber tracking, AI comment sentiment, and brand deal pricing.</p>
              <div className="sd-ws-tags">
                <span>Live Stats</span>
                <span>Audience AI</span>
                <span>Brand Deals</span>
              </div>
              <div className="sd-ws-cta">
                <span>Connect YouTube</span>
                <Icon.ArrowRight size={16} />
              </div>
            </button>

            <button
              type="button"
              className="workspace-card locked sd-ws-card-ig"
              onClick={() => selectWorkspace('instagram')}
            >
              <div className="sd-ws-card-head">
                <div className="workspace-card-icon instagram">
                  <Icon.Instagram size={25} />
                </div>
                <span className="workspace-pill">
                  <Icon.Lock size={11} /> Coming Soon
                </span>
              </div>
              <h3>Instagram</h3>
              <p>Creator account reach, Reels performance, and audience engagement velocity.</p>
              <div className="sd-ws-tags muted">
                <span>Reels</span>
                <span>Reach</span>
                <span>Insights</span>
              </div>
              <div className="sd-ws-cta locked">
                <span>In development</span>
              </div>
            </button>

            <button
              type="button"
              className="workspace-card locked sd-ws-card-fb"
              onClick={() => selectWorkspace('facebook')}
            >
              <div className="sd-ws-card-head">
                <div className="workspace-card-icon facebook">
                  <Icon.Facebook size={25} />
                </div>
                <span className="workspace-pill">
                  <Icon.Lock size={11} /> Coming Soon
                </span>
              </div>
              <h3>Meta Business</h3>
              <p>Pages, cross-channel audience metrics, and campaign performance tracking.</p>
              <div className="sd-ws-tags muted">
                <span>Pages</span>
                <span>Audience</span>
                <span>Ads</span>
              </div>
              <div className="sd-ws-cta locked">
                <span>In development</span>
              </div>
            </button>
          </div>

          <div className="sd-ws-trust">
            <span>
              <Icon.Check size={13} /> Public Channel ID only — no YouTube password needed
            </span>
            <span>
              <Icon.Check size={13} /> Saved securely to your studio
            </span>
            <span>
              <Icon.Check size={13} /> Switch channels anytime
            </span>
          </div>
        </main>

        {isSettingsOpen && (
          <div className="modal-veil" onClick={() => setIsSettingsOpen(false)}>
            <form
              className="modal-panel sd-modal"
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                connectChannel();
              }}
            >
              <div className="sd-modal-top">
                <div className="sd-modal-id">
                  <span className="workspace-card-icon youtube small">
                    <Icon.Youtube size={18} />
                  </span>
                  <span className="modal-kicker">YOUTUBE CONNECTION</span>
                </div>
                <button
                  type="button"
                  className="sd-modal-close"
                  aria-label="Close modal"
                  onClick={() => setIsSettingsOpen(false)}
                >
                  <Icon.X size={16} />
                </button>
              </div>

              <h2>Connect your channel</h2>
              <p>Paste your 24-character YouTube Channel ID to start syncing live analytics.</p>

              <label className="sd-modal-field">
                <span>Channel ID</span>
                <input
                  className="modal-input"
                  value={tempId}
                  onChange={(e) => setTempId(e.target.value)}
                  placeholder="UCxxxxxxxxxxxxxxxxxxxxxx"
                  autoFocus
                />
              </label>

              <p className="sd-modal-hint">
                Find it in YouTube → Settings → Advanced settings → Channel ID (starts with{' '}
                <code>UC</code>).
              </p>

              <div className="modal-actions">
                <button
                  type="button"
                  className="modal-cancel"
                  onClick={() => setIsSettingsOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="modal-confirm">
                  Connect channel <Icon.ArrowRight size={15} />
                </button>
              </div>
            </form>
          </div>
        )}

        <footer className="workspace-footer">
          <div className="workspace-footer-inner">
            <AppLogo compact />
            <span>Your YouTube creator studio.</span>
            <span className="studio-copyright">© 2026 SocialDash. All rights reserved.</span>
          </div>
        </footer>
        <Toaster position="top-center" />
      </div>
    );
  }
  
  /* Dashboard */
  return (
    <div className="dashboard-app">
      <aside className={`dashboard-sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-brand-row">
          <AppLogo compact={sidebarCollapsed} />
          <button
            className="sidebar-collapse"
            onClick={() => setSidebarCollapsed((v) => !v)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <Icon.ChevronRight size={15} />
          </button>
        </div>

        {!sidebarCollapsed && stats && (
          <div className="connected-profile glass-card">
            {stats.avatar ? <img src={stats.avatar} alt="" /> : <Icon.Youtube size={28} />}
            <div>
              <strong>{stats.title}</strong>
              <span>
                <i /> YouTube
              </span>
            </div>
          </div>
        )}

        <div className="dashboard-nav-section">
          {!sidebarCollapsed && <span>ANALYTICS</span>}
          {TABS.map((item) => (
            <NavItem
              key={item.id}
              icon={item.icon}
              label={item.label}
              active={tab === item.id}
              collapsed={sidebarCollapsed}
              onClick={() => {
                setTab(item.id);
                if (window.innerWidth <= 900) window.scrollTo({ top: 0, behavior: 'instant' });
              }}
            />
          ))}
        </div>

        <div className="dashboard-nav-section bottom">
          {!sidebarCollapsed && <span>SYSTEM</span>}
          <NavItem
            icon={<Icon.Switch />}
            label="Switch workspace"
            collapsed={sidebarCollapsed}
            onClick={() => {
              setWorkspace(null);
              setTempId('');
            }}
          />
          <NavItem
            icon={<Icon.Settings />}
            label="Configuration"
            collapsed={sidebarCollapsed}
            onClick={() => {
              setTempId(channelId);
              setIsSettingsOpen(true);
            }}
          />
          <NavItem
            icon={<Icon.LogOut />}
            label="Disconnect"
            collapsed={sidebarCollapsed}
            onClick={logout}
          />
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div className="dashboard-header-title">
            <div className="dashboard-breadcrumb">
              CREATOR HQ <Icon.ChevronRight /> {TABS.find((item) => item.id === tab)?.label}
            </div>
            <h1>{stats?.title || 'Creator Workspace'}</h1>
          </div>

          <button
            className="force-sync"
            aria-label="Refresh channel"
            disabled={syncing || (tab === 'nlp' && analysisBusy)}
            onClick={checkNow}
          >
            <RefreshCw size={16} />

            {syncing || (tab === 'nlp' && analysisBusy) ? 'Syncing…' : 'Refresh'}
          </button>
        </header>

        <React.Suspense
          fallback={
            <div className="dashboard-content" role="status">
              Opening studio…
            </div>
          }
        >
          <CreatorStudio
            key={uid + ':' + channelId}
            scope={uid + ':' + channelId}
            stats={stats}
            history={history}
            tab={tab}
            open={setTab}
            paused={paused}
            setPaused={setPaused}
            data={nlp?.uploads === uploads && !analysisError ? nlp : null}
            syncing={syncing}
            problem={problem}
            refresh={checkNow}
            analysisError={analysisError}
            retry={retryAnalysis}
          />
        </React.Suspense>
      </main>

      {isSettingsOpen && (
        <div className="modal-veil" onClick={() => setIsSettingsOpen(false)}>
          <div className="modal-panel glass-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-kicker">CONFIGURATION</div>
            <h2>Update connected channel.</h2>
            <p>Change the YouTube channel ID used by this workspace.</p>
            <input
              className="modal-input"
              value={tempId}
              onChange={(e) => setTempId(e.target.value)}
              placeholder="UCxxxxxxxxxxxxxxxxxxxx"
            />
            <div className="modal-actions">
              <button className="modal-cancel" onClick={() => setIsSettingsOpen(false)}>
                Cancel
              </button> 
              <button className="modal-confirm" onClick={connectChannel}>
                Update connection <Icon.ArrowRight size={15} />
              </button>
            </div>
          </div>
        </div>
      )}

      <Toaster position="bottom-right" />
    </div>
  );
}
