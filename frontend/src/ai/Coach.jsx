import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  ArrowRight,
  ArrowUpRight,
  ArrowUp,
  Target,
  Check,
  Copy,
  MessageCircle,
  RefreshCw,
  Lightbulb,
  ChartNoAxesCombined,
  Quote,
  FileText,
} from 'lucide-react';
import { analyze, formatNumber as num, shortTime, snapshot } from './creatorClient';

export function CopyButton({ text, label = 'Copy plan' }) {
  const [status, set] = useState('');
  useEffect(() => set(''), [text]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      set('Copied');
    } catch {
      set('manual');
    }
  }
  return (
    <>
      <button className="nx-btn" onClick={copy}>
        {status === 'Copied' ? <Check size={15} /> : <Copy size={15} />}
        {status === 'Copied' ? 'Copied' : label}
      </button>
      {status === 'manual' && (
        <textarea
          aria-label="Copy text manually"
          onFocus={(e) => e.target.select()}
          value={text}
          readOnly
        />
      )}
    </>
  );
}

function Source({ item, label }) {
  if (!item) return null;
  return (
    <div className="ct-source">
      <span className="ct-label">
        <FileText size={14} />
        {label}
      </span>
      <p>{item.text}</p>
      {item.url && (
        <a target="_blank" rel="noreferrer" href={item.url}>
          Open original <ArrowUpRight size={13} />
        </a>
      )}
    </div>
  );
}

function Ask({ input, posts, plans }) {
  const [draft, write] = useState('');
  const [question, ask] = useState('');
  const [response, save] = useState(null);
  const [busy, wait] = useState(false);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  const metric = plans[0].goal.toLowerCase();
  const suggestions = [
    'What should I try next?',
    metric === 'live viewers' ? 'What was my peak?' : 'Which had the most ' + metric + '?',
    'What is the median for ' + metric + '?',
  ];
  async function submit(q) {
    if (!q.trim()) return;
    request.current?.abort();
    const c = new AbortController();
    request.current = c;
    wait(true);
    ask(q);
    write('');
    save(null);
    try {
      const result = await analyze('coach', { ...input, question: q.trim() }, c.signal);
      if (!c.signal.aborted) save(result.answer);
    } catch (e) {
      if (!c.signal.aborted) save({ text: e.message });
    } finally {
      if (!c.signal.aborted) wait(false);
    }
  }
  return (
    <section className="nx-box ct-ask">
      <h2>
        <MessageCircle size={18} />
        Ask about your results
      </h2>
      <p>
        Ask about the numbers in this snapshot
        {posts.length ? ' or search your recent content by keyword' : ''}.
      </p>
      <div className="ct-pills">
        {suggestions.map((q) => (
          <button key={q} onClick={() => submit(q)}>
            {q}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(draft);
        }}
      >
        <input
          aria-label="Question"
          maxLength={200}
          placeholder="Ask a question…"
          value={draft}
          onChange={(e) => write(e.target.value)}
        />
        <button className="nx-primary" disabled={busy || !draft.trim()} aria-label="Send question">
          <ArrowUp size={18} />
        </button>
      </form>
      {question && (
        <div className="ct-answer" aria-live="polite">
          <strong>{question}</strong>
          <p>{busy ? 'Checking your data…' : response?.text}</p>
          <Source item={posts[response?.source]} label="Matching content" />
        </div>
      )}
    </section>
  );
}

function feedbackPlan(report, stream, example) {
  const topic = report?.topics?.[0],
    question = report?.questions?.[0];
  if (!report?.count || (!question && !topic)) return null;
  const topicName = topic?.label;
  const text = topic?.examples?.[0]?.text || question;
  return {
    goal: 'Feedback',
    title: topicName
      ? (topic.requests ? 'Answer a question about ' : 'Explore ') + topicName
      : 'Answer a viewer’s question',
    why:
      (example ? 'Example data. ' : '') +
      (topicName
        ? num(topic.count) + ' distinct messages discuss ' + topicName + '.'
        : 'This message looks like a direct question or request.'),
    quote: text,
    steps: [
      stream
        ? 'Open your next stream with this message, leaving out names.'
        : 'Summarize the message at the top of your next post.',
      'Answer it with one real example or a short demonstration.',
      stream
        ? 'Ask chat which step they want to see again.'
        : 'End with a question inviting another perspective.',
    ],
    measure: stream
      ? 'Watch for new questions from chat during the segment.'
      : 'Compare replies with your previous posts after one day.',
  };
}

function Plan({ plan, posts, open, stream }) {
  const comparison = plan.value != null && plan.typical != null && plan.size > 1;
  const copy = [
    plan.title,
    plan.why,
    ...plan.steps.map((s, i) => i + 1 + '. ' + s),
    plan.measure,
    posts[plan.source]?.url,
  ]
    .filter(Boolean)
    .join('\n');
  return (
    <div className="ct-two">
      <section className="nx-box ct-plan">
        <div className="nx-row">
          <span className="ct-label">
            <Sparkles size={16} />
            Next experiment
          </span>
          <CopyButton text={copy} />
        </div>
        <h3>{plan.title}</h3>
        <p>{plan.why}</p>
        {plan.segment && (
          <div className="ct-highlight">
            {shortTime(plan.segment.start)} – {shortTime(plan.segment.end)} · {num(plan.segment.average)}{' '}
            viewers on average
          </div>
        )}
        {plan.quote && (
          <blockquote>
            <Quote size={17} />
            {plan.quote}
          </blockquote>
        )}
        <ol>
          {plan.steps.map((step, i) => (
            <li key={step}>
              <b>{i + 1}</b>
              {step}
            </li>
          ))}
        </ol>
        <div className="ct-measure">
          <Target size={17} />
          <div>
            <strong>How to check if it worked</strong>
            <p>{plan.measure}</p>
          </div>
        </div>
      </section>
      <div className="ct-stack">
        <section className="nx-box ct-evidence">
          <h2>
            <ChartNoAxesCombined size={18} />
            What stands out
          </h2>
          {comparison ? (
            <>
              <p>
                {plan.goal} · {plan.size}{' '}
                {plan.goal === 'Live viewers'
                  ? 'live readings'
                  : stream
                    ? 'recent videos'
                    : 'recent posts'}
              </p>
              {[
                [plan.goal === 'Live viewers' ? 'Peak' : 'Highest', plan.value],
                ['Median', plan.typical],
              ].map(([label, value]) => (
                <div className="ct-bar" key={label}>
                  <div className="nx-row">
                    <span>{label}</span>
                    <b>{num(value)}</b>
                  </div>
                  <div className="nx-bar">
                    <i style={{ width: (100 * value) / Math.max(1, plan.value) + '%' }} />
                  </div>
                </div>
              ))}
              <small>The median is the middle count when the results are sorted.</small>
            </>
          ) : (
            <p>
              {plan.quote
                ? 'This idea comes from the feedback you analyzed in this visit.'
                : plan.goal === 'Live viewers'
                  ? 'Stay on the dashboard during a stream to collect viewer readings. Update the analysis as more come in.'
                  : 'There isn’t enough activity for a comparison yet.'}
            </p>
          )}
          <Source item={posts[plan.source]} label={stream ? 'Top video' : 'Top post'} />
          {posts[plan.similar] && (
            <details>
              <summary>Related {stream ? 'video' : 'post'}</summary>
              <Source item={posts[plan.similar]} label="Similar wording" />
            </details>
          )}
        </section>
        <button className="nx-box ct-shortcut" onClick={() => open('Comment analysis')}>
          <MessageCircle size={18} />
          <span>{stream ? 'Analyze chat messages' : 'Analyze post replies'}</span>
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}

export default function Coach({ data, points, open, feedback }) {
  const [mode, choose] = useState('Ideas');
  const [selected, select] = useState(feedbackPlan(feedback?.report, !!data.stream) ? 'Feedback' : '');
  const create = () => ({ input: snapshot(data, points), posts: data.posts, checked: data.checked });
  const [sample, setSample] = useState(create);
  const [result, set] = useState(null);
  const [error, fail] = useState('');
  useEffect(() => {
    const c = new AbortController();
    fail('');
    set(null);
    analyze('coach', sample.input, c.signal)
      .then((r) => {
        if (!c.signal.aborted) set(r);
      })
      .catch((e) => {
        if (!c.signal.aborted) fail(e.message);
      });
    return () => c.abort();
  }, [sample]);
  const stream = !!data.stream;
  const plans = [
    ...(result?.plans || []),
    feedbackPlan(feedback?.report, stream, feedback?.example),
  ].filter(Boolean);
  const current = plans.find((p) => p.goal === selected) || plans[0];
  return (
    <div className="ct">
      <header className="ct-head">
        <div>
          <h2>Audience AI</h2>
          <p>
            Pick a goal to get a plan you can try {stream ? 'on your next stream' : 'in your next post'}.
          </p>
        </div>
        <div className="ct-tabs">
          {[
            ['Ideas', Lightbulb],
            ['Ask', MessageCircle],
          ].map(([tab, Icon]) => (
            <button key={tab} aria-pressed={tab === mode} onClick={() => choose(tab)}>
              <Icon size={15} />
              {tab}
            </button>
          ))}
        </div>
      </header>
      <div className="ct-toolbar">
        <div className="ct-pills">
          {result &&
            mode === 'Ideas' &&
            plans.map((p) => (
              <button key={p.goal} onClick={() => select(p.goal)} aria-pressed={current === p}>
                {p.goal}
              </button>
            ))}
        </div>
        <button onClick={() => setSample(create())} className="ct-refresh" disabled={!result && !error}>
          <RefreshCw size={13} />
          Update analysis · {shortTime(sample.checked)}
        </button>
      </div>
      {error ? (
        <div role="alert" className="nx-alert">
          {error}
        </div>
      ) : !result ? (
        <div className="nx-box ct-pending" role="status">
          <Sparkles size={22} />
          Looking at your recent activity…
        </div>
      ) : mode === 'Ask' ? (
        <Ask input={sample.input} posts={sample.posts} plans={result.plans} />
      ) : (
        <Plan key={current.goal} plan={current} posts={sample.posts} open={open} stream={stream} />
      )}
      <details className="ct-method">
        <summary>How do these suggestions work?</summary>
        <p>
          We compare public counts and match related phrases in your content.{' '}
          {stream
            ? 'With at least nine consecutive live readings, a decision tree looks for stretches with more viewers. Each stretch needs at least three readings. '
            : ''}
          Suggestions use templates. Public counts depend on content age and many other factors. To
          include actual audience messages, open Comment analysis.
        </p>
      </details>
    </div>
  );
}
