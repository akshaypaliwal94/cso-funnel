'use client';

/* eslint-disable @next/next/no-img-element */

import { useRouter, useSearchParams } from 'next/navigation';
import 'react-phone-number-input/style.css';

import { FormEvent, Fragment, Suspense, useState } from 'react';
import PhoneInput, { isPossiblePhoneNumber, parsePhoneNumber } from 'react-phone-number-input';

import DfyFunnelTracker from '@/app/dfy-v2/components/DfyFunnelTracker';
import { DFY_V2_PRICE_LABEL } from '@/app/dfy-v2/price';
import { type CheckoutPrefill, PREFILL_KEY } from '@/lib/checkout-prefill';
import { collectSignals } from '@/lib/client-signals';
import { trackDfyLead, trackDfyQualifiedLead } from '@/lib/track';

import Icon, { type IconName } from './Icon';

type Question = { key: string; title: string; help: string; options: [string, string][] };

/* The keys are the Pabbly field names (app/api/dfy-v3/lead), so they stay fixed. */
const QUESTIONS: Question[] = [
  {
    key: 'stage',
    title: 'How are you getting clients today?',
    help: 'Select what best describes your business.',
    options: [
      ['agency', 'I work with a marketing agency'],
      ['self', 'I run Meta Ads myself'],
      ['organic', 'Mostly organic content and referrals'],
      ['new', 'I don’t have consistent paying customers yet'],
    ],
  },
  {
    key: 'challenge',
    title: 'What is your biggest marketing challenge?',
    help: 'Choose the most pressing issue.',
    options: [
      ['profit', 'Ad spend and agency fees leave little profit'],
      ['leads', 'I get leads but not enough paying clients'],
      ['unclear', 'I don’t know what’s working'],
      ['inconsistent', 'Ads work one month and drop the next'],
      ['start', 'I want to start testing Meta Ads'],
    ],
  },
  {
    key: 'revenue',
    title: 'How much monthly revenue does your business make?',
    help: 'Approximate business revenue, not personal salary.',
    options: [
      ['under-2', 'Below ₹2 lakh'],
      ['2-5', '₹2–5 lakh'],
      ['5-10', '₹5–10 lakh'],
      ['10-25', '₹10–25 lakh'],
      ['25+', 'Above ₹25 lakh'],
    ],
  },
  {
    key: 'ticket',
    title: 'What is the typical price of your main offer?',
    help: 'Choose the closest per-customer amount.',
    options: [
      ['under-5', 'Below ₹5,000'],
      ['5-15', '₹5,000–₹15,000'],
      ['15-30', '₹15,000–₹30,000'],
      ['30-75', '₹30,000–₹75,000'],
      ['75+', 'Above ₹75,000'],
    ],
  },
  {
    key: 'budget',
    title: 'How much could you budget for Meta Ads monthly?',
    help: 'Separate from the installation.',
    options: [
      ['under-15', 'Below ₹15,000'],
      ['15-30', '₹15,000–₹30,000'],
      ['30-60', '₹30,000–₹60,000'],
      ['60-100', '₹60,000–₹1 lakh'],
      ['100+', 'More than ₹1 lakh'],
    ],
  },
];

type Stage = 'quiz' | 'contact' | 'fee' | 'nofit';

function Qualify() {
  const [stage, setStage] = useState<Stage>('quiz');
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [quizError, setQuizError] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState(''); // E.164, from the picker
  const [email, setEmail] = useState('');
  const [contactError, setContactError] = useState('');
  const router = useRouter();
  const queryString = useSearchParams().toString();

  const item = QUESTIONS[step];

  const preliminaryFit = () => answers.stage !== 'new' && answers.revenue !== 'under-2';

  const pick = (value: string) => {
    setAnswers((a) => ({ ...a, [item.key]: value }));
    setQuizError('');
  };

  const next = () => {
    if (!answers[item.key]) {
      setQuizError('Please choose an option.');
      return;
    }
    if (step < 4) {
      setStep(step + 1);
      setQuizError('');
      return;
    }
    setStage('contact');
  };

  /* Everyone who submits details is a lead_event_v3 and goes to the lead Pabbly with
     their answers, qualified or not; only a pass is a qualified_lead_event_v3. The
     details then wait in sessionStorage to prefill the checkout. */
  const submitContact = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setContactError('');
    if (!firstName.trim()) return setContactError('Please enter your first name.');
    if (!lastName.trim()) return setContactError('Please enter your last name.');
    if (!phone || !isPossiblePhoneNumber(phone)) return setContactError('Please enter a valid WhatsApp number.');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setContactError('Please enter a valid email address.');

    const parsed = parsePhoneNumber(phone);
    const dialCode = parsed ? `+${parsed.countryCallingCode}` : '';
    const person = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
      phone: phone.replace(/\D/g, ''),
      ...(parsed?.country && { country: parsed.country.toLowerCase() }),
    };
    const quiz = Object.fromEntries(
      QUESTIONS.map((q) => [q.key, q.options.find(([v]) => v === answers[q.key])?.[1] ?? '']),
    );
    const fit = preliminaryFit();

    trackDfyLead(person);
    if (fit) trackDfyQualifiedLead(person);

    // Fire and forget: the visitor never waits on Pabbly.
    fetch('/api/dfy-v3/lead', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...person, dialCode, quiz, qualified: fit, ...collectSignals() }),
      keepalive: true,
    }).catch(() => {});

    const prefill: CheckoutPrefill = { firstName: person.firstName, lastName: person.lastName, email: person.email, phone };
    try {
      sessionStorage.setItem(PREFILL_KEY, JSON.stringify(prefill));
    } catch {
      /* Storage blocked: the checkout just opens empty. */
    }

    setStage(fit ? 'fee' : 'nofit');
  };

  const back = () => {
    if (step > 0) {
      setStep(step - 1);
      setQuizError('');
    }
  };

  const reviewAnswers = () => {
    setStep(0);
    setStage('quiz');
  };

  // The landing query string (utm_*, fbclid) goes along, as on dfy-v2.
  const pay = () => {
    router.push(queryString ? `/dfy-v3/checkout?${queryString}` : '/dfy-v3/checkout');
  };

  return (
    <div className="quiz-card" id="quiz-card" aria-live="polite">
      <div className={stage === 'quiz' ? '' : 'is-hidden'} id="quiz-stage">
        <div className="quiz-head">
          <span>BUSINESS FIT CHECK</span>
          <span className="quiz-number">QUESTION {step + 1} OF 5</span>
        </div>
        <div
          className="bar"
          role="progressbar"
          aria-label="Quiz progress"
          aria-valuemin={0}
          aria-valuemax={5}
          aria-valuenow={step + 1}
        >
          <div className="bar-fill" style={{ width: `${(step + 1) * 20}%` }} />
        </div>
        <h3 className="question">{item.title}</h3>
        <p className="helptext">{item.help}</p>
        <div className="choices">
          {item.options.map(([value, label]) => {
            const on = answers[item.key] === value;
            return (
              <button key={value} type="button" className="choice" aria-pressed={on} onClick={() => pick(value)}>
                <span className="bubble" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
        <div className="error" role="alert">
          {quizError}
        </div>
        <div className="quiz-actions">
          <button className="back" type="button" disabled={step === 0} onClick={back}>
            ← Back
          </button>
          <button className="btn small" type="button" onClick={next}>
            Continue <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>

      <div className={stage === 'contact' ? '' : 'is-hidden'} id="contact-stage">
        <span className="eyebrow">NEXT STEP</span>
        <h3 className="question" style={{ marginTop: 10 }}>
          How can we reach you?
        </h3>
        <p className="helptext">You&apos;re at the final application stage. Enter your details to continue.</p>
        <form noValidate onSubmit={submitContact}>
          <div className="field-grid">
            <div className="field-wrap">
              <label htmlFor="first-name">First name</label>
              <input
                className="field"
                id="first-name"
                name="firstName"
                autoComplete="given-name"
                placeholder="First name"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </div>
            <div className="field-wrap">
              <label htmlFor="last-name">Last name</label>
              <input
                className="field"
                id="last-name"
                name="lastName"
                autoComplete="family-name"
                placeholder="Last name"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
            <div className="field-wrap">
              <label htmlFor="whatsapp">WhatsApp number</label>
              <div className="field phone-field">
                <PhoneInput
                  id="whatsapp"
                  name="phone"
                  international
                  defaultCountry="IN"
                  autoComplete="tel"
                  placeholder="98765 43210"
                  value={phone}
                  onChange={(v) => setPhone(v || '')}
                />
              </div>
            </div>
            <div className="field-wrap">
              <label htmlFor="email">Email</label>
              <input
                className="field"
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@business.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>
          <div className="error" role="alert">
            {contactError}
          </div>
          <div className="quiz-actions">
            <button className="back" type="button" onClick={() => setStage('quiz')}>
              ← Back
            </button>
            <button className="btn small" type="submit">
              Continue <span aria-hidden="true">→</span>
            </button>
          </div>
          <p className="tiny-note">
            Your details are handled under our{' '}
            <a href="/privacy-policy" target="_blank" rel="noopener noreferrer">
              privacy policy
            </a>
            .
          </p>
        </form>
      </div>

      <div className={stage === 'fee' ? '' : 'is-hidden'} id="fee-stage">
        <span className="eyebrow">APPLICATION STEP</span>
        <h3 className="question" style={{ marginTop: 10 }}>
          Your eligibility application
        </h3>
        <p className="helptext" style={{ fontSize: 15, lineHeight: 1.7 }}>
          The application includes a refundable {DFY_V2_PRICE_LABEL} intent fee. It is refunded if we determine your
          business does not qualify, under the published refund terms.
        </p>
        <button className="btn" type="button" style={{ width: '100%', marginTop: 6 }} onClick={pay}>
          Proceed to secure {DFY_V2_PRICE_LABEL} payment <Arrow />
        </button>
        <button className="back" type="button" onClick={() => setStage('contact')}>
          ← Edit contact details
        </button>
      </div>

      <div className={stage === 'nofit' ? '' : 'is-hidden'} id="no-fit">
        <span className="eyebrow">FIT ASSESSMENT</span>
        <h3 className="question" style={{ marginTop: 12 }}>
          This may not be the right stage yet.
        </h3>
        <p className="helptext" style={{ fontSize: 15, lineHeight: 1.7 }}>
          Our initial installations are designed for businesses already making around ₹2 lakh or more per month with a
          proven offer.
        </p>
        <button className="btn secondary" type="button" onClick={reviewAnswers}>
          Review answers
        </button>
      </div>
    </div>
  );
}

function Arrow() {
  return <Icon name="arrow-right" className="ic btn-arrow" />;
}

function QualifyBtn({ className = 'btn', label = 'Check your eligibility' }: { className?: string; label?: string }) {
  return (
    <a className={className} href="#qualify">
      {label} <Arrow />
    </a>
  );
}

const STATS: [string, string][] = [
  ['7+ Years', 'Running a Marketing Agency'],
  ['1,000+', 'Businesses Served*'],
  ['25 Countries', 'Agency Experience*'],
  ['₹200Cr+', 'Reported Client Turnover*'],
];

const OLD_WAY = [
  'High agency fees on top of ad spend',
  'Reports with no clear explanation',
  'Wait for every creative and decision',
  'Switch agencies and start over',
];

const NEW_WAY = [
  'No compulsory monthly agency retainer',
  'See what’s working and what needs attention',
  'Make and test new ad concepts faster',
  'Run ads yourself or, if you already have one, manage your agency better',
];

const FLOW: { icon: IconName; tag: string; title: string; body: string; highlight?: boolean }[] = [
  {
    icon: 'search',
    tag: 'Your business',
    title: 'Offer, market, funnel & ads',
    body: 'The business inputs, data and context that make your setup unique.',
  },
  {
    icon: 'book-open-check',
    tag: 'TGO playbooks',
    title: 'Agency-tested systems',
    body: 'Real frameworks from years of client delivery, testing and decision-making.',
    highlight: true,
  },
  {
    icon: 'workflow',
    tag: 'Your AI team',
    title: 'Installed, configured & trained',
    body: 'Practical AI workflows that support execution, clarity, better marketing control and stronger sales conversations.',
  },
];

const BENEFITS: [IconName, string, string][] = [
  ['clock', 'Save time', 'Shorten the work needed to research, create and review advertising.'],
  ['wallet', 'Keep more margin', 'Build the capability in-house so more of the margin stays with you.'],
  ['chart', 'Better decisions', 'Know what to investigate, test or improve.'],
  ['lightbulb', 'More creative ideas', 'Generate fresh angles and drafts with repeatable workflows.'],
];

const HOW: { n: string; title: string; body: string; icons: [IconName, IconName, IconName] }[] = [
  {
    n: '01 · DIAGNOSE',
    title: 'We understand your business.',
    body: 'We personally review the offer, funnel, tracking and advertising gaps. Then we decide what matters most.',
    icons: ['search', 'clipboard-check', 'file-chart'],
  },
  {
    n: '02 · INSTALL',
    title: 'We build your AI team.',
    body: 'We fix the agreed foundations and configure AI research, creative, advertising and sales-review workflows for your business.',
    icons: ['sparkles', 'workflow', 'chart'],
  },
  {
    n: '03 · HANDOVER',
    title: 'We train you to use it.',
    body: 'You receive a focused Command Center, operating guides and training for making better decisions yourself.',
    icons: ['layout-dashboard', 'graduation-cap', 'check-circle'],
  },
];

type Preview =
  | { kind: 'bars'; label: string; bars: (number | undefined)[]; chips: string[] }
  | { kind: 'cards'; label: string }
  | { kind: 'spark'; label: string };

const TEAM: { icon: IconName; title: string; line: string; points: string[]; preview: Preview }[] = [
  {
    icon: 'search',
    title: 'AI Market Researcher',
    line: 'Finds better market angles before you spend on ads.',
    points: ['Studies competitors and offers', 'Helps refine messaging and hooks', 'Surfaces new angles worth testing'],
    preview: {
      kind: 'bars',
      label: 'MARKET OPPORTUNITIES',
      bars: [undefined, undefined, undefined, undefined],
      chips: ['Offer angles', 'Competitors'],
    },
  },
  {
    icon: 'sparkles',
    title: 'AI Creative Strategist',
    line: 'Turns ideas into more ad concepts and video scripts.',
    points: [
      'Drafts new hooks and static ad concepts',
      'Creates scripts using TGO’s playbooks',
      'Supports repeatable creative testing',
    ],
    preview: { kind: 'cards', label: 'NEXT CREATIVE BATCH' },
  },
  {
    icon: 'chart',
    title: 'AI Media Buyer',
    line: 'Helps you understand Meta Ads performance.',
    points: ['Reviews available campaign data', 'Flags ads that need attention', 'Suggests what to test, hold or scale'],
    preview: { kind: 'spark', label: 'CAMPAIGN PERFORMANCE' },
  },
  {
    icon: 'file-chart',
    title: 'AI Funnel Analyst',
    line: 'Shows where leads may be dropping off.',
    points: [
      'Reviews the lead-to-booking journey',
      'Compares ad and recorded sales signals',
      'Highlights conversion bottlenecks',
    ],
    preview: { kind: 'bars', label: 'FUNNEL SNAPSHOT · EXAMPLE', bars: [100, 63, 31], chips: ['Leads', 'Bookings', 'Sales'] },
  },
  {
    icon: 'brain',
    title: 'AI Growth Strategist',
    line: 'Turns reports into understandable next steps.',
    points: [
      'Prioritizes acquisition opportunities',
      'Answers follow-up questions',
      'Explains the reasoning behind recommendations',
    ],
    preview: { kind: 'bars', label: 'TODAY’S PRIORITIES', bars: [91, 72, 86], chips: ['Next action', 'Ask why'] },
  },
  {
    icon: 'headset',
    title: 'AI Sales Coach',
    line: 'Reviews sales calls and helps improve close rates.',
    points: [
      'Reads call transcripts and meeting notes',
      'Suggests changes to scripts, objections and follow-ups',
      'Highlights what top closers would do differently',
    ],
    preview: {
      kind: 'bars',
      label: 'SALES CALL REVIEW',
      bars: [100, 82, 68],
      chips: ['Transcript', 'Objections', 'Close rate'],
    },
  },
];

const HANDOVER: [string, string][] = [
  ['Clear diagnosis and growth priorities', 'We identify what needs fixing first.'],
  ['Meta Ads and tracking foundations', 'Audit or setup, key events, UTMs and account readiness.'],
  ['Creative and optimization workflows', 'AI assistants configured with your business and TGO frameworks.'],
  [
    'Sales transcript review workflow',
    'An AI sales coach that reviews call transcripts, flags gaps and suggests improvements to help raise close rates.',
  ],
  ['AI Growth Command Center', 'A focused place for performance, priorities and AI Q&A.'],
  [
    'Training and handover',
    'Learn how to run the system in-house, or better manage your existing agency if you keep one.',
  ],
];

const RESULTS: [string, string][] = [
  ['Sourobh Kulkorni', '₹5L → ₹44L / month'],
  ['Nimisha Maniar', '₹50L → ₹2Cr / year'],
  ['Aman & Zohra', '₹2L → ₹15L / month'],
];

const FAQS: [string, string][] = [
  [
    'Is this a course or an agency retainer?',
    'Neither. This is a one-time, defined installation service. TGO first diagnoses your acquisition gaps, configures the agreed foundations and AI-assisted workflows, and trains you to use the system. Custom work is quoted separately.',
  ],
  [
    'What if I already have an agency?',
    'You do not need an agency to benefit from this system. If you already have one, you can still keep them. The installed setup gives you more visibility into results and helps you ask better questions, check recommendations and make informed decisions.',
  ],
  [
    'Will the AI team run ads automatically?',
    'The installed workflows help research, draft creatives, review available data, analyze sales transcripts and recommend next steps. You’re responsible for approvals and account decisions. Autonomous campaign execution and full CRM replacement are not included in the base scope.',
  ],
  [
    'Can you use my existing CRM?',
    'We evaluate your existing tracker or CRM during diagnosis. Supported integrations may be connected, while other configurations may require a separate proposal. We don’t promise universal connectivity.',
  ],
  [
    'Who is this best for?',
    'Coaches, consultants and service businesses with a proven offer and existing paying clients. The initial target is businesses already generating roughly ₹2 lakh or more per month, whether you have an agency or are preparing to start Meta Ads.',
  ],
  [
    'What happens after the quiz?',
    `You share contact details and see the ${DFY_V2_PRICE_LABEL} refundable application step. It is refundable if TGO determines you’re not qualified, subject to the published refund policy. Installation pricing is discussed after qualification.`,
  ],
];

function MiniApp({ preview }: { preview: Preview }) {
  return (
    <div className="miniapp" aria-hidden="true">
      <div className="appwindow">
        <div className="apptop">
          <i />
          <i />
          <i />
        </div>
        <div className="applabel">{preview.label}</div>
        {preview.kind === 'bars' && (
          <>
            <div className="appbars">
              {preview.bars.map((w, i) => (
                <span key={i} style={w ? { width: `${w}%` } : undefined} />
              ))}
            </div>
            <div className="appchips">
              {preview.chips.map((c) => (
                <b key={c}>{c}</b>
              ))}
            </div>
          </>
        )}
        {preview.kind === 'cards' && (
          <div className="appcards">
            <div>
              <Icon name="image" />
            </div>
            <div>
              <Icon name="play" />
            </div>
            <div>
              <Icon name="pen" />
            </div>
          </div>
        )}
        {preview.kind === 'spark' && (
          <div className="sparkline">
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
        )}
      </div>
    </div>
  );
}

export default function DfyV3Page() {
  return (
    <>
      <DfyFunnelTracker v3 />
      <div className="topline">FOR ESTABLISHED COACHES, CONSULTANTS &amp; SERVICE BUSINESSES</div>
      <header className="navigation">
        <nav className="wrap nav-inner" aria-label="Main navigation">
          <a className="brand" href="#top" aria-label="TGO AI Marketing Installation home">
            <img className="brand-logo" src="/assets/images/icons/svg/tgo-white.svg" alt="TGO" width={112} height={56} />
            <small className="brand-tag">
              AI MARKETING
              <br />
              INSTALLATION
            </small>
          </a>
          <div className="nav-links">
            <a href="#team">AI team</a>
            <a href="#how">How it works</a>
            <a href="#about">About us</a>
            <QualifyBtn className="btn small" label="Check eligibility" />
          </div>
        </nav>
      </header>

      <main id="top">
        <section className="hero" aria-labelledby="hero-heading">
          <div className="wrap">
            <span className="kicker">YOUR MARKETING TEAM. BUILT BY AN ACTUAL MARKETING AGENCY.</span>
            <h1 className="display" id="hero-heading">
              Your own AI Marketing Team.
              <br />
              <span className="marker">Installed for you.</span>
            </h1>
            <p className="hero-lede">
              We first find what&apos;s stopping your business from growing through ads. Then we fix the gaps and install
              AI marketing workflows built from <strong>7 years of hands-on agency experience.</strong>
            </p>
            <QualifyBtn />
            <div className="heropoints">
              <span>
                <Icon name="check" /> Done-for-you setup
              </span>
              <span>
                <Icon name="check" /> Run ads yourself or guide your agency
              </span>
              <span>
                <Icon name="check" /> No mandatory monthly retainer
              </span>
            </div>
            <div className="hero-video" aria-label="TGO AI Marketing walkthrough video">
              <div className="hero-video-head">
                <span className="watch-dot" aria-hidden="true" />
                <span>WATCH THE WALKTHROUGH</span>
              </div>
              <div className="loom-aspect">
                <iframe
                  src="https://www.loom.com/embed/b156e17d6e31466bb4c5591610403837?hide_owner=true&hide_share=true&hide_title=true&hideEmbedTopBar=true"
                  title="TGO AI Marketing walkthrough"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
              <p className="video-direct">
                Video not displaying?{' '}
                <a
                  href="https://www.loom.com/share/b156e17d6e31466bb4c5591610403837"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Watch it directly on Loom ↗
                </a>
              </p>
            </div>
          </div>
        </section>

        <div className="track">
          <div className="wrap">
            <div className="track-tag">OUR TRACK RECORD</div>
            <div className="track-row">
              {STATS.map(([n, l], i) => (
                <div className="track-item" key={n}>
                  {i > 0 && <span className="track-line" aria-hidden="true" />}
                  <div className="track-stat">
                    <b>{n}</b>
                    <span>{l}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <section className="quiz-section" id="qualify" aria-labelledby="quiz-heading">
          <div className="wrap quiz-layout">
            <div className="quiz-pitch">
              <span className="eyebrow">STEP ONE · ELIGIBILITY</span>
              <h2 id="quiz-heading">
                Would this work for <span className="marker">your business?</span>
              </h2>
              <p>Answer five questions so we can understand your business before recommending an installation.</p>
              <div className="quiz-benefits">
                <span>
                  <Icon name="check" className="ic quiz-check" />
                  Takes about a minute
                </span>
                <span>
                  <Icon name="check" className="ic quiz-check" />
                  For businesses already making sales
                </span>
                <span>
                  <Icon name="check" className="ic quiz-check" />
                  No separate quiz page
                </span>
              </div>
            </div>
            <Suspense fallback={<div className="quiz-card" />}>
              <Qualify />
            </Suspense>
          </div>
        </section>

        <section className="section dark">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow light">THE OLD WAY VS THE BETTER WAY</span>
              <h2 className="heading">Stop renting out every marketing decision.</h2>
              <p>What if the knowledge, processes and systems stayed inside your business?</p>
            </div>
            <div className="vs-grid">
              <div className="vs-box">
                <h3>The usual agency cycle</h3>
                <ul>
                  {OLD_WAY.map((t) => (
                    <li key={t}>
                      <Icon name="x" className="ic vs-x" />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="vs-box better">
                <h3>Your installed AI marketing team</h3>
                <ul>
                  {NEW_WAY.map((t) => (
                    <li key={t}>
                      <Icon name="check" className="ic vs-ok" />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="section sys-section">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">NOT A GENERIC AI TOOL</span>
              <h2 className="heading">We turn our agency experience into systems you can use.</h2>
              <p>
                Your business does not need random prompts or another generic AI tool. We first diagnose the real gaps in
                your offer, funnel, ads and tracking, then use TGO&apos;s proven marketing playbooks to install AI
                workflows built for your business.
              </p>
            </div>
            <div className="sys-wrap">
              <div className="sys-copy">
                <div className="sys-note">
                  <span className="sys-note-icon">
                    <Icon name="search" />
                  </span>
                  <div>
                    <strong>We start with diagnosis, not prompts.</strong>
                    <p>
                      Before anything gets installed, we review your business, spot the real bottlenecks and decide what
                      your AI marketing team actually needs.
                    </p>
                  </div>
                </div>
                <ul className="sys-bullets">
                  <li>
                    <span className="sys-ok">
                      <Icon name="check" />
                    </span>
                    <span>
                      Built from <b>7+ years of real agency work</b>, not theory.
                    </span>
                  </li>
                  <li>
                    <span className="sys-ok">
                      <Icon name="check" />
                    </span>
                    <span>
                      Configured around <b>your offer, funnel, ads and growth goals</b>.
                    </span>
                  </li>
                  <li>
                    <span className="sys-ok">
                      <Icon name="check" />
                    </span>
                    <span>
                      Installed, trained and handed over so you can <b>run it yourself without needing an agency</b>, or
                      manage your current agency better if you keep one.
                    </span>
                  </li>
                </ul>
              </div>
              <div className="sys-graphic">
                <div className="sys-grid">
                  {FLOW.map((f, i) => (
                    <Fragment key={f.tag}>
                      {i > 0 && (
                        <div className="sys-arrow" aria-hidden="true">
                          →
                        </div>
                      )}
                      <div className={f.highlight ? 'sys-card highlight' : 'sys-card'}>
                        <div className="sys-icon">
                          <Icon name={f.icon} />
                        </div>
                        <span className="sys-tag">{f.tag}</span>
                        <b>{f.title}</b>
                        <small>{f.body}</small>
                      </div>
                    </Fragment>
                  ))}
                </div>
                <div className="sys-bar">
                  <span className="sys-chip">
                    <span className="sys-dot" /> Human-led diagnosis
                  </span>
                  <span className="sys-chip">
                    <span className="sys-dot" /> Workflow installation
                  </span>
                  <span className="sys-chip">
                    <span className="sys-dot" /> Training &amp; handover
                  </span>
                </div>
                <p className="sys-below">
                  The result is not a generic tool. It is your own AI marketing operating system, shaped around your
                  business.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="section pale">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">WHAT YOU GET</span>
              <h2 className="heading">You don’t need agencies. You need control.</h2>
              <p>Four practical benefits for business owners who want the capability inside their own business.</p>
            </div>
            <div className="benefit-grid">
              {BENEFITS.map(([icon, t, d]) => (
                <article className="benefit" key={t}>
                  <div className="benefit-sym">
                    <Icon name={icon} />
                  </div>
                  <h3>{t}</h3>
                  <p>{d}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section" id="how">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">SIMPLE. DONE FOR YOU.</span>
              <h2 className="heading">Three steps. One installed marketing system.</h2>
              <p>Not another course to finish or software product to figure out alone.</p>
            </div>
            <div className="how-grid">
              {HOW.map((s) => (
                <article className="how-step" key={s.n}>
                  <div className="how-num">{s.n}</div>
                  <h3>{s.title}</h3>
                  <p>{s.body}</p>
                  <div className="how-pict" aria-hidden="true">
                    {s.icons.map((ic, i) => (
                      <span key={ic} className={i === 1 ? 'how-mini mid' : 'how-mini'}>
                        <Icon name={ic} />
                      </span>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section dark" id="team">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow light">MEET YOUR AI WORKFORCE</span>
              <h2 className="heading">Your new marketing specialists.</h2>
              <p>Six focused AI-assisted workflows, not six additional software subscriptions.</p>
            </div>
            <div className="employee-wrap">
              {TEAM.map((e) => (
                <article className="employee" key={e.title}>
                  <div>
                    <h3>
                      <Icon name={e.icon} className="ic employee-h-icon" />
                      {e.title}
                    </h3>
                    <p>{e.line}</p>
                    <ul>
                      {e.points.map((p) => (
                        <li key={p}>
                          <Icon name="check" className="ic employee-check" />
                          {p}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <MiniApp preview={e.preview} />
                </article>
              ))}
            </div>
            <p className="legal-hint center" style={{ marginTop: 20 }}>
              Illustrative workflow previews. AI recommendations require data access, human oversight and working
              integrations. Campaign and sales decisions are not autonomous.
            </p>
            <div className="center" style={{ marginTop: 24 }}>
              <QualifyBtn />
            </div>
          </div>
        </section>

        <section className="section">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">ONE FINISHED INSTALLATION</span>
              <h2 className="heading">What actually gets handed over?</h2>
              <p>A working marketing setup and the knowledge to operate it, not a folder of AI prompts.</p>
            </div>
            <div className="ship-box">
              <div className="ship-list">
                {HANDOVER.map(([t, d], i) => (
                  <div className="ship-item" key={t}>
                    <div className="ship-num">{i + 1}</div>
                    <div>
                      <b>{t}</b>
                      <p>{d}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="dashboard">
                <div className="dash-head">
                  <span>TGO / COMMAND CENTER</span>
                  <small>ILLUSTRATIVE PREVIEW</small>
                </div>
                <div className="dash-nums">
                  <div>
                    <span>Ad spend</span>
                    <b>₹48k</b>
                  </div>
                  <div>
                    <span>Calls booked</span>
                    <b>32</b>
                  </div>
                  <div>
                    <span>Recorded sales</span>
                    <b>8</b>
                  </div>
                </div>
                <div className="dash-body">
                  <span className="dash-label">TODAY&apos;S TOP PRIORITY</span>
                  <h3>Check why leads are not booking calls.</h3>
                  <p>
                    Before increasing the ad budget, compare which campaigns are producing qualified bookings, not just
                    cheap leads.
                  </p>
                </div>
                <p className="dash-sample">
                  Sample numbers only. Actual CRM connections and tracked data depend on the agreed installation.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="section pale" id="proof">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">REAL AGENCY WORK · HISTORICAL PROOF</span>
              <h2 className="heading">Built on experience, not AI hype.</h2>
              <p>
                Our agency&apos;s history is the foundation of these workflows. These are agency-era results, not claims
                about the new AI installation.
              </p>
            </div>
            <div className="proof-row">
              {RESULTS.map(([name, fig]) => (
                <div className="result" key={name}>
                  <h3>{name}</h3>
                  <p>{fig}</p>
                  <small>Previously reported agency client result</small>
                </div>
              ))}
            </div>
            <p className="legal-hint center">*Historical agency figures. Results vary and are not guarantees.</p>
          </div>
        </section>

        <section className="section" id="about">
          <div className="wrap founder">
            <div className="founder-photo">
              <img src="/assets/images/dfy-v3/akshay-founder.webp" alt="Akshay Paliwal, founder of TGO" loading="lazy" />
            </div>
            <div>
              <span className="eyebrow">ABOUT THE FOUNDER</span>
              <h2 className="heading">
                I&apos;m Akshay Paliwal.
                <br />
                I ran the agency first.
              </h2>
              <p>
                For years, we helped coaches and consultants build offers, funnels, ads and acquisition systems. We&apos;ve
                seen the problems behind the reports: money spent, leads generated and owners still unsure what to do
                next.
              </p>
              <p>
                Now, we&apos;re taking those <b>real lessons, tested frameworks and operating systems</b> and installing
                them into businesses as a focused AI marketing and sales-support team, with training and handover.
              </p>
              <div style={{ marginTop: 22 }}>
                <QualifyBtn className="btn secondary" label="See if your business qualifies" />
              </div>
            </div>
          </div>
        </section>

        <section className="section pale" id="faq">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">COMMON QUESTIONS</span>
              <h2 className="heading">A few things worth knowing.</h2>
            </div>
            <div className="faq-wrap">
              {FAQS.map(([q, a]) => (
                <details className="faq" key={q}>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="closing center">
          <div className="wrap">
            <span className="eyebrow light">DONE-FOR-YOU AI MARKETING INSTALLATION</span>
            <h2 className="heading">
              Your marketing team should work for your business.{' '}
              <span className="green-text">Not the other way around.</span>
            </h2>
            <p>
              Let us diagnose the gaps, install the AI-powered workflows and teach you to make smarter marketing
              decisions.
            </p>
            <QualifyBtn />
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="wrap footer-inner">
          <span>© 2026 TGO AI Marketing Installation</span>
          <a href="#top">Back to top ↑</a>
        </div>
      </footer>

      <div className="mobile-cta">
        <QualifyBtn />
      </div>
    </>
  );
}
