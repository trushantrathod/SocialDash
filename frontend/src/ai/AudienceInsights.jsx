import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  FileUp,
  Layers,
  MessagesSquare,
  Sparkles,
  TrendingUp,
} from 'lucide-react';

import sampleCsv from './sample.csv?raw';

import './insights.css';

const format = (n) => n.toLocaleString('en-US');
const tabs = [
  ['Video ideas', Layers],
  ['Ask', MessagesSquare],
  ['Estimate views', TrendingUp],
];
const hues = ['#b49afe', '#63debf', '#ffb887', '#85b9ff', '#f28bbb', '#efcf6a'];

function Evidence({ comments, video }) {
  return comments.map((c, i) => (
    <blockquote key={i}>
      <span>“{c.text}”</span>
      {video && c.id && (
        <a
          href={
            'https://www.youtube.com/watch?v=' +
            encodeURIComponent(video) +
            '&lc=' +
            encodeURIComponent(c.id)
          }
          target="_blank"
          rel="noreferrer"
          aria-label="Open source comment"
        >
          <ArrowUpRight size={16} />
        </a>
      )}
    </blockquote>
  ));
}

function Brief({ topic, video, prepare }) {
  const [copy, setCopy] = useState('');
  const text = [
    topic.idea,
    ...topic.steps.map((s, i) => i + 1 + '. ' + s),
    'Viewer comment — ' + topic.examples[0].text,
  ].join('\n');
  async function copyBrief() {
    try {
      await navigator.clipboard.writeText(text);
      setCopy('Copied');
    } catch {
      setCopy('manual');
    }
  }
  return (
    <div className="ai-brief">
      <div className="ai-row">
        <span className="ai-label">Suggested title</span>
        <button className="ai-quiet" onClick={copyBrief}>
          {copy === 'Copied' ? <Check size={15} /> : <Copy size={15} />}
          {copy === 'Copied' ? copy : 'Copy plan'}
        </button>
      </div>
      <h3>{topic.idea}</h3>
      {copy === 'manual' && (
        <textarea
          aria-label="Copy plan manually"
          readOnly
          onFocus={(e) => e.target.select()}
          value={text}
        />
      )}
      <h4>Why this idea?</h4>
      <p>
        {topic.count} comments mention <strong>{topic.label}</strong>.{' '}
        {topic.requests
          ? topic.requests === 1
            ? 'One looks like a question or request.'
            : topic.requests + ' look like questions or requests.'
          : 'People are discussing it, though nobody clearly asked for a video.'}
      </p>
      <Evidence comments={topic.examples.slice(0, 1)} video={video} />
      <h4>What to film</h4>
      <ol>
        {topic.steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
      <div className="ai-row ai-actions">
        {topic.examples.length > 1 && (
          <details>
            <summary>More comments ({topic.examples.length - 1})</summary>
            <Evidence comments={topic.examples.slice(1)} video={video} />
          </details>
        )}
        <button className="ai-quiet" onClick={() => prepare(topic.idea)}>
          Estimate views <ChevronRight size={15} />
        </button>
      </div>
      <p className="ai-help ai-hint">
        The optional view estimate needs first-week results from at least 20 of your videos.
      </p>
    </div>
  );
}

function Topics({ data, selected, select, prepare, open }) {
  const stats = data.insights;
  if (!stats?.topics.length) {
    const message = !data.total_analyzed
      ? 'There are no public comments to work from yet. Try ending your next video by asking “What should I explain next?”'
      : !stats
        ? 'We couldn’t group these comments. You can still look for questions in Comment analysis.'
        : 'No topic came up twice. Choose one question in Comment analysis and answer it in a short follow-up video.';
    return (
      <div className="ai-empty">
        <p>{message}</p>
        {data.total_analyzed > 0 && open && (
          <button className="ai-quiet" onClick={() => open('feedback')}>
            Open comment analysis <ChevronRight size={16} />
          </button>
        )}
      </div>
    );
  }
  const index = stats.topics[selected] ? selected : 0;
  return (
    <div className="ai-columns">
      <div className="ai-themes">
        <div className="ai-row">
          <h3>Pick a topic</h3>
          <span>{stats.unique} distinct comments</span>
        </div>
        {stats.topics.map((t, i) => (
          <button
            key={i}
            className="ai-topic"
            aria-pressed={i === index}
            onClick={() => select(i)}
            style={{ '--hue': hues[i] }}
          >
            <span className="ai-row">
              <strong>{t.label}</strong>
              <b>{t.count} comments</b>
            </span>
            <span className="ai-meter">
              <i style={{ width: (100 * t.count) / stats.unique + '%' }} />
            </span>
            <span className="ai-row">
              <span>
                {t.requests
                  ? t.requests +
                    ' possible question' +
                    (t.requests === 1 ? '' : 's') +
                    ' or request' +
                    (t.requests === 1 ? '' : 's')
                  : 'Discussion'}
              </span>
              <span>{Math.round((t.count * 100) / stats.unique)}%</span>
            </span>
          </button>
        ))}
        <p className="ai-help">
          The bars show how often each topic came up in the comments we read. We count duplicate comments
          once.
        </p>
      </div>
      <Brief
        key={stats.topics[index].label + index + data.checked_at}
        topic={stats.topics[index]}
        video={data.latest?.id}
        prepare={prepare}
      />
    </div>
  );
}

function Ask({ data, api }) {
  const [query, setQuery] = useState('');
  const [question, setQuestion] = useState('What should I cover next?');
  const [result, update] = useState({ text: 'Checking feedback…', source: '', quotes: [] });
  useEffect(() => {
    const control = new AbortController();
    update({ text: 'Checking feedback…', source: '', quotes: [] });
    fetch(api.replace(/\/$/, '') + '/api/ai/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, uploads: data.uploads }),
      signal: AbortSignal.any([control.signal, AbortSignal.timeout(60000)]),
    })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((r) => {
        if (!control.signal.aborted) update(r);
      })
      .catch(() => {
        if (!control.signal.aborted)
          update({
            text: 'The analysis service could not answer. Please refresh the upload.',
            source: '',
            quotes: [],
          });
      });
    return () => control.abort();
  }, [api, question, data.uploads, data.checked_at]);
  const prompts = [
    'What should I cover next?',
    'Show negative comments',
    'Top topics',
    ...(data.latest ? ['How many views?'] : []),
  ];
  function submit(q) {
    if (q.trim()) {
      setQuestion(q.trim());
      setQuery('');
    }
  }
  return (
    <div className="ai-ask">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(query);
        }}
      >
        <input
          maxLength={240}
          value={query}
          aria-label="Ask about your sample"
          placeholder="Ask about feedback or search a phrase…"
          onChange={(e) => setQuery(e.target.value)}
        />
        <button className="ai-primary" disabled={!query.trim()} aria-label="Ask question">
          <ArrowUp size={19} />
        </button>
      </form>
      <div className="ai-prompts">
        {prompts.map((q) => (
          <button key={q} onClick={() => submit(q)} aria-pressed={q === question}>
            {q}
          </button>
        ))}
      </div>
      <div aria-live="polite" className="ai-reply">
        <h3>{question}</h3>
        <p>{result.text}</p>
        <Evidence comments={result.quotes} video={data.latest?.id} />
        <span className="ai-help">{result.source}</span>
      </div>
      <p className="ai-help">
        Quick answers use question patterns and keyword matches. They can’t explain causes or access
        private analytics.
      </p>
    </div>
  );
}

function Forecast({ api, title, setTitle, sample }) {
  const [history, setHistory] = useState(sample ? sampleCsv : '');
  const [source, setSource] = useState(sample ? 'Synthetic example' : '');
  const [prediction, setPrediction] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const file = useRef(null);
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);
  function clear() {
    setPrediction(null);
    setError('');
  }
  async function readFile(e) {
    const input = e.target.files?.[0];
    if (!input) return;
    clear();
    setHistory('');
    setSource('');
    setBusy(true);
    try {
      if (input.size > 120 * 1024) throw Error('Choose a CSV smaller than 120 KiB.');
      const text = await input.text();
      if (!text.trim()) throw Error('This file is empty.');
      setHistory(text);
      setSource(input.name);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  }
  async function run(e) {
    e.preventDefault();
    clear();
    setBusy(true);
    const controller = new AbortController();
    pending.current = controller;
    try {
      const res = await fetch(api.replace(/\/$/, '') + '/api/ai/forecast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]),
        body: JSON.stringify({ title, history }),
      });
      const payload = await res.json();
      if (!res.ok)
        throw Error(typeof payload.detail === 'string' ? payload.detail : 'Check the CSV and try again.');
      setPrediction(payload);
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ai-columns">
      <form className="ai-estimate" onSubmit={run}>
        <h3>First 7 days</h3>
        <p>
          Use 20–500 previous uploads from one channel. Each row needs a date, title and views in the
          first seven days.
        </p>
        <a
          className="ai-quiet"
          href={'data:text/csv;charset=utf-8,' + encodeURIComponent(sampleCsv)}
          download="sample.csv"
        >
          Download example CSV
        </a>
        <label>
          Proposed video title
          <input
            value={title}
            maxLength={120}
            disabled={busy}
            onChange={(e) => {
              clear();
              setTitle(e.target.value);
            }}
          />
        </label>
        <input hidden type="file" ref={file} accept=".csv,text/csv" onChange={readFile} />
        <button className="ai-file" type="button" disabled={busy} onClick={() => file.current.click()}>
          <FileUp size={16} />
          {source ? 'Replace CSV' : 'Choose CSV'}
        </button>
        {source && <small>{source}</small>}
        <button className="ai-primary" disabled={busy || !title.trim() || !history}>
          {busy ? 'Working…' : 'Estimate views'}
        </button>
        <small>Your file is sent to SocialDash for this estimate and processed in memory.</small>
        {error && <p role="alert">{error}</p>}
      </form>
      <div className="ai-brief ai-result" aria-live="polite">
        <span className="ai-label">7-day estimate</span>
        {prediction ? (
          <>
            <strong>{format(prediction.estimate)} views</strong>
            <h3>{prediction.method}</h3>
            <p>{prediction.reason}</p>
            <div className="ai-row">
              <span>Average error using titles</span>
              <b>{format(prediction.model_mae)}</b>
            </div>
            <div className="ai-row">
              <span>Average error using typical views</span>
              <b>{format(prediction.baseline_mae)}</b>
            </div>
            <p>
              We used {prediction.train} older videos to predict the newest {prediction.test}. These
              numbers show how many views each prediction missed by on average. Lower is better.
            </p>
            <p>
              The selected method uses all {prediction.total} uploads for the final estimate. Actual views
              can vary widely.
            </p>
          </>
        ) : (
          <>
            <h3>How the estimate works</h3>
            <p>
              We check whether the titles of your past videos help predict first-week views. If your usual
              view count is more accurate, we use that instead.
            </p>
          </>
        )}
        {history === sampleCsv && <p className="ai-demo-note">Example data for practice only.</p>}
      </div>
    </div>
  );
}

export default function AudienceInsights({ data, api, sample = false, open }) {
  const [tab, setTab] = useState(0);
  const [selected, select] = useState(0);
  const [title, setTitle] = useState(data.insights?.topics[0]?.idea ?? '');
  const prepare = (idea) => {
    setTitle(idea);
    setTab(2);
  };
  return (
    <section className="ai-panel" aria-label="Creator insights">
      <header className="ai-row">
        <div className="ai-heading">
          <span>
            <Sparkles size={21} />
          </span>
          <div>
            <h2>What should I make next?</h2>
            <p>Based on {data.total_analyzed} comments from your latest video</p>
          </div>
        </div>
        <div className="ai-tabs">
          {tabs.map(([name, Icon], i) => (
            <button key={name} aria-pressed={i === tab} onClick={() => setTab(i)}>
              <Icon size={16} />
              {name}
            </button>
          ))}
        </div>
      </header>
      {tab === 0 && (
        <>
          {!!data.insights?.topics?.length && (
            <p className="ai-intention">
              Choose a topic viewers keep mentioning. You’ll get a title, the comment that inspired it and
              three steps for filming your next video.
            </p>
          )}
          <Topics open={open} data={data} selected={selected} select={select} prepare={prepare} />
        </>
      )}
      {tab === 1 && <Ask api={api} data={data} />}
      {tab === 2 && <Forecast api={api} title={title} setTitle={setTitle} sample={sample} />}
      <details className="ai-notes">
        <summary>How are these ideas chosen?</summary>
        <p>
          We group similar wording in up to 100 public comments on your latest upload. We show up to six
          topics mentioned more than once, with possible questions and requests first. Each plan uses a
          template. Check the original comment for context, especially for jokes and sarcasm.
        </p>
      </details>
    </section>
  );
}
