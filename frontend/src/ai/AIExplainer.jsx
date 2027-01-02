import React, { useId, useState } from 'react';
import {
  Lightbulb,
  MessageCircle,
  Radio,
  TrendingUp,
  ChevronRight,
  Sparkles,
  ArrowDownRight,
} from 'lucide-react';
import './explainer.css';

// Static examples from the same analysis used in the studio. The public tour
// never needs account data, a model download or a request to a provider.
const tools = [
  {
    title: 'Content ideas',
    method: 'TF-IDF + clustering',
    icon: Lightbulb,
    color: '#bfa6ff',
    question: 'What should I make next?',
    explanation:
      'TF-IDF picks out key phrases in comments. Clustering groups similar questions so you can see what viewers want you to cover.',
    example: IdeaExample,
  },
  {
    title: 'Comment tone',
    method: 'TextBlob',
    icon: MessageCircle,
    color: '#64dfc2',
    question: 'How did people react?',
    explanation:
      'TextBlob estimates whether English comments sound positive, neutral or negative. It can miss sarcasm.',
    example: ToneExample,
  },
  {
    title: 'Stream highlights',
    method: 'Decision tree',
    icon: Radio,
    color: '#82caff',
    question: 'Which part should I clip?',
    explanation:
      'A decision tree finds stretches of higher viewership on Twitch or Kick. Replay those moments to look for a clip.',
    example: StreamExample,
  },
  {
    title: 'View estimates',
    method: 'Ridge regression',
    icon: TrendingUp,
    color: '#ffbf94',
    question: 'How many views might I get?',
    explanation:
      'Using your YouTube CSV, SocialDash checks whether past titles help predict first-week views. If they don’t, it uses your median view count.',
    example: ForecastExample,
  },
];

function IdeaExample() {
  return (
    <>
      <div className="ax-comments">
        <p>
          “Could you show your <mark>desk lighting</mark>?”
        </p>
        <p>
          “What’s your <mark>desk lighting</mark> setup?”
        </p>
      </div>
      <div className="ax-suggestion">
        <ArrowDownRight size={17} aria-hidden="true" />
        <span>Video idea</span>
        <strong>Desk lighting for beginners</strong>
      </div>
    </>
  );
}

const comments = [
  ['Positive', 'I loved the lighting walkthrough!', '#65e3be'],
  ['Neutral', 'Which lens did you use for the opening shot?', '#9bcaff'],
  ['Negative', 'The audio sounded terrible today.', '#ff9aab'],
];

function ToneExample() {
  const [tone, setTone] = useState(0);
  return (
    <>
      <div className="ax-tones" role="group" aria-label="Sample comment tone">
        {comments.map(([label, , color], index) => (
          <button
            key={label}
            type="button"
            style={{ '--ink-color': color }}
            aria-pressed={tone === index}
            onClick={() => setTone(index)}
          >
            {label}
          </button>
        ))}
      </div>
      <p>“{comments[tone][1]}”</p>
    </>
  );
}

const viewers = [331, 339, 346, 353, 352, 540, 552, 569, 587, 572, 382, 378, 371, 370, 366];
function StreamExample() {
  return (
    <>
      <div className="ax-graph" aria-hidden="true">
        {viewers.map((v, i) => (
          <i
            key={i}
            className={i >= 5 && i <= 9 ? 'ax-high' : ''}
            style={{ height: (100 * v) / 587 + '%' }}
          />
        ))}
      </div>
      <p>
        <strong>00:50–01:30</strong> · 564 viewers on average
      </p>
    </>
  );
}

function ForecastExample() {
  return (
    <>
      <p>Proposed title · “React charts in 5 minutes”</p>
      <p className="ax-number">
        <strong>7,954</strong> estimated views in 7 days
      </p>
      <p className="ax-note">Based on 32 sample videos. You’ll need at least 20.</p>
    </>
  );
}

export default function AIExplainer() {
  const [active, select] = useState(0);
  const id = useId();
  const { question, explanation, color, example: Example } = tools[active];
  return (
    <section className="ax" aria-labelledby={id + '-title'} style={{ '--ink-color': color }}>
      <div>
        <h3 id={id + '-title'}>
          <Sparkles size={19} aria-hidden="true" /> How SocialDash uses AI
        </h3>
        <div className="ax-choices" role="group" aria-label="AI features">
          {tools.map(({ title, method, icon: Glyph, color }, i) => (
            <button
              key={title}
              type="button"
              onClick={() => select(i)}
              aria-pressed={active === i}
              aria-controls={id + '-example'}
              style={{ '--ink-color': color }}
            >
              <Glyph size={18} aria-hidden="true" />
              <span>{title}</span>
              <small>{method}</small>
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
      <div id={id + '-example'} aria-live="polite" aria-atomic="true" className="ax-panel">
        <div key={active}>
          <h4>{question}</h4>
          <p>{explanation}</p>
          <div className="ax-sample">
            <span className="ax-label">Example</span>
            <Example />
          </div>
        </div>
      </div>
    </section>
  );
}
