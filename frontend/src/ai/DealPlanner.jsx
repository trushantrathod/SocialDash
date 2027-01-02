import React, { useState } from 'react';
import { Calculator, FileText, Target, RotateCcw } from 'lucide-react';
import { CopyButton } from './Coach';
import { formatNumber as num } from './creatorClient';

const suggested = { USD: { rate: 20, flat: 100 }, INR: { rate: 500, flat: 2500 } };
function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return Math.round((sorted[mid] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2);
}
function Field({ title, value, change, min = 0, max = 100000000, step = 'any' }) {
  return (
    <label>
      {title}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
export default function DealPlanner({ data, name }) {
  const twitch = data.platform === 'twitch';
  const counts = twitch ? data.posts.map((p) => p.metrics.Views).filter((v) => v != null) : [];
  const typical = median(counts);
  const [currency, choose] = useState('USD');
  const [flat, fee] = useState(suggested.USD.flat);
  const [rate, setRate] = useState(suggested.USD.rate);
  const [cost, setCost] = useState(0);
  const [reach, setReach] = useState(typical || '');
  const [quantity, setQuantity] = useState(1);
  const [method, setMethod] = useState(typical ? 'Per 1,000 views' : 'Flat fee');
  const byReach = method !== 'Flat fee';
  const unit = data.stream
    ? byReach && twitch
      ? 'video integration'
      : 'stream mention'
    : 'sponsored post';
  const priced = byReach ? (+reach / 1000) * +rate : +flat;
  const valid =
    (byReach
      ? +reach > 0 && Number.isInteger(+reach) && +reach <= 1e8 && +rate > 0 && +rate <= 1e8
      : +flat > 0 && +flat <= 1e8) &&
    +quantity >= 1 &&
    +quantity <= 100 &&
    Number.isInteger(+quantity) &&
    cost !== '' &&
    +cost >= 0 &&
    +cost <= 1e8;
  const total = priced * +quantity + +cost;
  const cash = (n) =>
    new Intl.NumberFormat(currency === 'USD' ? 'en-US' : 'en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(n);
  function reset(next) {
    choose(next);
    fee(suggested[next].flat);
    setRate(suggested[next].rate);
    setCost(0);
    setQuantity(1);
    setReach(typical || '');
  }
  const product = quantity + ' ' + unit + (+quantity === 1 ? '' : 's');
  const quote =
    'I can offer ' +
    product +
    ' on ' +
    name +
    ' (' +
    data.handle +
    ') for ' +
    cash(total) +
    ' ' +
    currency +
    ' including production. ' +
    (byReach
      ? 'This quote assumes ' + num(+reach) + ' views per placement. Actual reach can vary. '
      : '') +
    'Let’s agree on timing, revisions and usage rights before booking.';
  return (
    <div className="ct">
      <header className="ct-head">
        <div>
          <h2>Monetization</h2>
          <p>Build a sponsorship quote using your own rates and costs.</p>
        </div>
        <div className="ct-tabs">
          {Object.keys(suggested).map((code) => (
            <button
              key={code}
              aria-pressed={code === currency}
              onClick={() => {
                if (currency !== code) reset(code);
              }}
            >
              {code}
            </button>
          ))}
        </div>
      </header>
      <div className="ct-two ct-money">
        <section className="nx-box ct-input">
          <div className="nx-row">
            <h2>
              <Calculator size={18} />
              Price a deal
            </h2>
            <button className="ct-link" onClick={() => reset(currency)}>
              <RotateCcw size={14} />
              Reset
            </button>
          </div>
          <div className="ct-tabs">
            {['Flat fee', 'Per 1,000 views'].map((mode) => (
              <button key={mode} aria-pressed={method === mode} onClick={() => setMethod(mode)}>
                {mode}
              </button>
            ))}
          </div>
          {byReach ? (
            <>
              <Field
                title="Expected views per placement"
                value={reach}
                change={setReach}
                min={1}
                step={1}
              />
              <p>
                {typical
                  ? 'The starting value is the median of ' +
                    counts.length +
                    ' recent Twitch video view counts. Replace it with your expected sponsored views.'
                  : 'Use an estimate from your own analytics. Followers and concurrent viewers are different from total views.'}
              </p>
              <Field
                title={'Rate per 1,000 views (' + currency + ')'}
                value={rate}
                change={setRate}
                min={0.01}
              />
            </>
          ) : (
            <Field
              title={'Fee per ' + unit + ' (' + currency + ')'}
              value={flat}
              change={fee}
              min={0.01}
            />
          )}
          <div className="ct-fieldrow">
            <Field title="Placements" value={quantity} change={setQuantity} min={1} max={100} step={1} />
            <Field title={'Total costs (' + currency + ')'} value={cost} change={setCost} />
          </div>
          {!valid && (
            <p role="status">Use a positive fee, whole views and 1–100 placements. Costs can be zero.</p>
          )}
          <small>
            Starting rates are examples. Changing currency resets the inputs and does not convert your
            quote.
          </small>
        </section>
        <section className="nx-box ct-total">
          <span className="ct-label">
            <Target size={16} />
            Suggested quote
          </span>
          <strong aria-live="polite">{valid ? cash(total) : '—'}</strong>
          <p>{valid ? product : 'Complete your assumptions'}</p>
          <dl>
            {[
              ['Each placement', cash(priced)],
              ['Campaign fee', cash(priced * quantity)],
              ['Production costs', cash(cost)],
              ['Total', cash(total)],
            ].map(([k, v]) => (
              <div className="nx-row" key={k}>
                <dt>{k}</dt>
                <dd>{valid ? v : '—'}</dd>
              </div>
            ))}
          </dl>
          <small>
            {byReach
              ? 'Expected views ÷ 1,000 × rate × placements + costs.'
              : 'Fee × placements + costs.'}{' '}
            This estimate does not reflect platform payouts or actual income.
          </small>
        </section>
      </div>
      {valid && (
        <section className="nx-box ct-proposal">
          <div className="nx-row">
            <h2>
              <FileText size={17} />
              Brand proposal
            </h2>
            <CopyButton text={quote} label="Copy quote" />
          </div>
          <p>{quote}</p>
        </section>
      )}
    </div>
  );
}
