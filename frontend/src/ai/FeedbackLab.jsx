import React, { useState, useEffect, useRef } from 'react';
import { MessageSquareText, ArrowRight, Sparkles, Trash2, Quote } from 'lucide-react';
import { analyze } from './creatorClient';

const tones = ['positive', 'neutral', 'negative'];
const example = [
  'I loved the lighting walkthrough!',
  'Can you explain the lighting setup?',
  'The audio sounded terrible today.',
  'Which camera did you use?',
  'The lighting setup was really helpful.',
].join('\n');
export default function FeedbackLab({ data, feedback, save, open }) {
  const posts = data.posts.filter((p) => p.reference);
  const canLoad = !data.stream && posts.length > 0;
  const [source, change] = useState(feedback?.source || (canLoad ? 'Public replies' : 'Paste messages'));
  const [choice, pick] = useState(feedback?.choice || posts[0]?.reference || '');
  const target = posts.find((p) => p.reference === choice) || posts[0];
  const [text, write] = useState('');
  const [busy, wait] = useState(false);
  const [error, fail] = useState('');
  const [filter, setFilter] = useState(() =>
    feedback?.report?.questions?.length
      ? 'questions'
      : tones.find((t) => feedback?.report?.examples[t]?.length) || 'questions',
  );
  const request = useRef(null);
  const remote = source === 'Public replies' && canLoad;
  useEffect(() => () => request.current?.abort(), []);
  function reset() {
    request.current?.abort();
    wait(false);
    save(null);
    fail('');
    write('');
    setFilter('questions');
  }
  const lines = text.trim() ? text.trim().split(/\r?\n/).length : 0;
  async function run() {
    if (busy) return;
    const c = new AbortController();
    request.current = c;
    wait(true);
    fail('');
    save(null);
    try {
      const report = await analyze(
        'feedback',
        {
          platform: data.platform,
          ...(remote ? { reference: target.reference } : { text: text.trim() }),
        },
        c.signal,
      );
      if (c.signal.aborted) return;
      save({
        report,
        choice: target?.reference,
        source,
        origin: remote ? target.text : text.trim() === example ? 'Example messages' : 'Pasted messages',
        example: !remote && text.trim() === example,
      });
      if (!remote) write('');
      setFilter(
        report.questions.length
          ? 'questions'
          : tones.find((t) => report.examples[t]?.length) || 'questions',
      );
    } catch (e) {
      if (!c.signal.aborted) fail(e.message);
    } finally {
      if (!c.signal.aborted) wait(false);
    }
  }
  const report = feedback?.report;
  const examples = filter === 'questions' ? report?.questions : report?.examples[filter];
  return (
    <div className="ct">
      <header className="ct-head">
        <div>
          <h2>Comment analysis</h2>
          <p>
            {data.stream
              ? 'Paste a selection of chat messages to see what viewers liked, questioned or disliked.'
              : 'Find repeated topics and questions in the replies to one post.'}
          </p>
        </div>
        {canLoad && (
          <div className="ct-tabs">
            {['Public replies', 'Paste messages'].map((s) => (
              <button
                key={s}
                aria-pressed={s === source}
                onClick={() => {
                  if (s !== source) {
                    reset();
                    change(s);
                  }
                }}
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </header>
      <section className="nx-box ct-input">
        {remote ? (
          <>
            <label>
              Choose a post
              <select
                value={target.reference}
                onChange={(e) => {
                  reset();
                  pick(e.target.value);
                }}
              >
                {posts.map((p) => (
                  <option key={p.reference} value={p.reference}>
                    {p.text.slice(0, 96)}
                  </option>
                ))}
              </select>
            </label>
            <p>
              We check up to 100 accessible direct replies. Some replies may be hidden or unavailable.
            </p>
          </>
        ) : (
          <>
            <label>
              One message per line
              <textarea
                placeholder={'What would you like to see next?\nCan you show your setup?'}
                rows={5}
                maxLength={16000}
                value={text}
                onChange={(e) => {
                  write(e.target.value);
                  save(null);
                  fail('');
                }}
              />
            </label>
            <div className="nx-row">
              <p>
                {lines} / 100 lines · Remove names and private details. Text is sent to SocialDash for
                analysis and is processed in memory. Clear the results when you’re done.
              </p>
              {!text && !feedback && (
                <button
                  className="ct-link"
                  onClick={() => {
                    write(example);
                    save(null);
                    fail('');
                  }}
                >
                  Try an example
                </button>
              )}
            </div>
          </>
        )}
        <div className="ct-actions">
          <button
            className="nx-primary"
            onClick={run}
            disabled={busy || (!remote && (!lines || lines > 100))}
          >
            <Sparkles size={16} />
            {busy ? 'Analyzing…' : remote ? 'Analyze replies' : 'Analyze messages'}
          </button>
          {(text || feedback || busy) && (
            <button className="nx-btn" onClick={reset}>
              <Trash2 size={14} />
              Clear
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="nx-alert">
            {error} {remote ? 'You can also paste a sample.' : ''}
          </p>
        )}
      </section>
      {report &&
        (report.count === 0 ? (
          <p className="nx-box">
            No public text replies were available. Select a different post or paste a sample.
          </p>
        ) : (
          <>
            <div className="ct-caption">
              <b>{report.count} messages analyzed</b>
              <span>{feedback.origin}</span>
            </div>
            <div className="ct-two">
              <section className="nx-box ct-tone">
                <h2>
                  <MessageSquareText size={18} />
                  Audience sentiment
                </h2>
                {report.sentiment ? (
                  <>
                    <div className="ct-spectrum">
                      {tones.map((k) => (
                        <i
                          key={k}
                          className={k}
                          style={{ width: report.sentiment.distribution[k] + '%' }}
                        />
                      ))}
                    </div>
                    <div className="ct-tonegrid">
                      {tones.map((k) => (
                        <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>
                          <span>
                            <i className={k} />
                            {k}
                          </span>
                          <strong>{report.sentiment.distribution[k]}%</strong>
                          <small>{report.sentiment.counts[k]} messages</small>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <p>Tone estimates aren’t available for this sample.</p>
                )}
                <button
                  className="ct-link"
                  aria-pressed={filter === 'questions'}
                  onClick={() => setFilter('questions')}
                >
                  Questions and requests · {report.requests}
                </button>
                <h4>
                  {filter === 'questions'
                    ? 'Possible questions and requests'
                    : filter[0].toUpperCase() + filter.slice(1) + ' messages'}
                </h4>
                {examples?.length ? (
                  examples.map((s, i) => (
                    <blockquote key={i}>
                      <Quote size={15} />
                      {s}
                    </blockquote>
                  ))
                ) : (
                  <p>No matching messages in this sample.</p>
                )}
                <small>
                  Showing up to five examples. Tone estimates work best in English and can miss sarcasm.
                </small>
              </section>
              <section className="nx-box ct-evidence">
                <h2>
                  <Sparkles size={18} />
                  Recurring topics
                </h2>
                <p>Based on {report.unique} distinct messages.</p>
                {report.topics.length ? (
                  report.topics.map((t) => (
                    <div key={t.label} className="ct-bar">
                      <div className="nx-row">
                        <strong>{t.label}</strong>
                        <b>{t.count}</b>
                      </div>
                      <div className="nx-bar">
                        <i style={{ width: (100 * t.count) / report.unique + '%' }} />
                      </div>
                    </div>
                  ))
                ) : (
                  <p>
                    No shared topics yet. Collect more messages on the same subject to get a clearer
                    picture.
                  </p>
                )}
                {(report.topics.length > 0 || report.questions.length > 0) && (
                  <button className="nx-btn" onClick={() => open('Audience AI')}>
                    Turn feedback into an idea <ArrowRight size={15} />
                  </button>
                )}
              </section>
            </div>
          </>
        ))}
    </div>
  );
}
