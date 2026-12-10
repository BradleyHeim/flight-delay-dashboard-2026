import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

// Guided tour: dims the page, spotlights one area per step, and explains it in a small card.
// Steps may run an action first (go to the board, open a flight); targets are looked up by
// selector or panel title and waited for, since some only exist after the view changes.

const panelByTitle = (prefix) => {
  for (const h of document.querySelectorAll('.panel .ph h2, .panel h2')) {
    if (h.textContent.trim().startsWith(prefix)) return h.closest('.panel');
  }
  return null;
};

/** Steps. `targets` returns the elements to spotlight together (empty = centred card). */
export function buildSteps(ctx) {
  const { airline } = ctx;
  return [
    {
      title: 'Welcome to the Flight Delay Risk Monitor',
      body: 'This replays January–June 2026 as an airline operations desk would have seen it: every flight was scored by the model 24 hours before departure. This tour takes about a minute. Use Next, or the arrow keys.',
      targets: () => [],
      center: true,
      before: 'board',
    },
    {
      title: 'Who you are',
      body: `You are acting as one airline’s operations desk — here, ${airline}. Switch airline, or see the whole network, from this badge.`,
      targets: () => [document.querySelector('.operator')],
      before: 'board',
    },
    {
      title: 'When it is',
      body: 'The simulated ops clock sets the date and Eastern time. The board only shows flights that have not departed yet, and uses nothing from after this moment. Step it with ‹ ›.',
      targets: () => [document.querySelector('.opsclock')],
      before: 'board',
    },
    {
      title: 'Today at a glance',
      body: 'How many flights are left today, how many to review first (Priority, the riskiest 5% of the airline’s day), and how many are on the review list (Priority plus Monitor, the next 15%). The (i) icons explain each term.',
      targets: () => [document.querySelector('.kpis')],
      before: 'board',
    },
    {
      title: 'Where the risk is',
      body: 'Bigger bubbles mean more review-list departures; darker means higher average risk. Click an airport to filter the board to it.',
      targets: () => [panelByTitle('Airport risk map')],
      before: 'board',
    },
    {
      title: 'Which flights to review first',
      body: 'Upcoming flights ranked by estimated delay risk, with their category. Click any flight — its blue number or the View button — to open its full view. Let’s open the top one.',
      targets: () => {
        const p = panelByTitle('Upcoming flights');
        const rows = p ? [...p.querySelectorAll('tbody tr')].slice(0, 3) : [];
        return p ? [p.querySelector('.ph'), p.querySelector('thead'), ...rows] : [];
      },
      clip: () => panelByTitle('Upcoming flights'),
      before: 'board',
    },
    {
      title: 'One flight, up close',
      body: 'The estimated delay risk (an uncalibrated model score for arriving 15+ minutes late), its category and rank in the airline’s day, and a yes/no call under the rule you choose in Settings.',
      targets: () => [document.querySelector('.dhead')],
      before: 'flight',
    },
    {
      title: 'The weather it was scored on',
      body: 'The 24-hour-ahead forecast for both airports that the model used — a forecast, not observed conditions. Adding these forecasts made the model better in every development month (PR-AUC 0.399 → 0.444).',
      targets: () => [panelByTitle('Forecast weather')],
      before: 'flight',
    },
    {
      title: 'Recent track record',
      body: 'How often this route, this airline on this route, and this flight number arrived late in the weeks before the prediction, with how many flights each rate is based on.',
      targets: () => [panelByTitle('Historical performance')],
      before: 'flight',
    },
    {
      title: 'How to read the risk',
      body: 'Why a flight can be Priority at under 50%: categories rank flights against the rest of the day, they are not late/on-time predictions. The hidden Outcome check reveals what actually happened, after the fact.',
      targets: () => [panelByTitle('Record details')],
      before: 'flight',
    },
    {
      title: 'Make it yours',
      body: 'Settings (sliders) picks the yes/no rule — the review list, the 50% line, or your business case: type in what a false positive and a false negative cost, and see the break-even. About the model (i) has how the model was chosen, what weather adds, the 2026 results and the cost comparison.',
      targets: () => [document.querySelector('.utils')],
    },
  ];
}

const PAD = 8;

function unionRect(els, clipEl) {
  const rs = els.filter(Boolean).map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height);
  if (!rs.length) return null;
  let top = Math.min(...rs.map((r) => r.top)), left = Math.min(...rs.map((r) => r.left));
  let bottom = Math.max(...rs.map((r) => r.bottom)), right = Math.max(...rs.map((r) => r.right));
  const c = clipEl?.getBoundingClientRect();
  if (c) { left = Math.max(left, c.left); right = Math.min(right, c.right); top = Math.max(top, c.top); bottom = Math.min(bottom, c.bottom); }
  return { top, left, bottom, right, width: right - left, height: bottom - top };
}

export default function Tour({ steps, run, onClose }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const [ready, setReady] = useState(false);
  const [cardPos, setCardPos] = useState(null);
  const cardRef = useRef(null);
  const els = useRef([]);
  const clip = useRef(null);
  const step = steps[i];
  const last = i === steps.length - 1;

  // Run the step's action, wait for its targets, scroll them into view.
  useEffect(() => {
    let live = true, tries = 0;
    setReady(false);
    if (step.before) run(step.before);
    const find = () => {
      if (!live) return;
      const t = step.targets().filter(Boolean);
      const want = step.center ? 0 : 1;
      if (t.length >= want || tries > 90) {
        els.current = t;
        clip.current = step.clip ? step.clip() : null;
        if (t.length) {
          const u = unionRect(t, clip.current);
          const vh = window.innerHeight;
          const fits = u && u.height < vh * 0.62;
          const y = window.scrollY + u.top - (fits ? (vh - u.height) / 2 - 40 : 90);
          window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
        } else window.scrollTo({ top: 0, behavior: 'smooth' });
        setTimeout(() => { if (live) { setRect(unionRect(els.current, clip.current)); setReady(true); } }, 420);
        return;
      }
      tries++;
      setTimeout(find, 50);
    };
    const id = setTimeout(find, step.before ? 120 : 0);
    return () => { live = false; clearTimeout(id); };
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the spotlight on the target while the page scrolls or resizes.
  useEffect(() => {
    let raf = 0;
    const upd = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setRect(unionRect(els.current, clip.current))); };
    window.addEventListener('scroll', upd, { passive: true });
    window.addEventListener('resize', upd);
    return () => { window.removeEventListener('scroll', upd); window.removeEventListener('resize', upd); cancelAnimationFrame(raf); };
  }, []);

  // Place the card beside the spotlight: below, else above, else pinned to the bottom of the screen.
  useLayoutEffect(() => {
    const c = cardRef.current;
    if (!c) return;
    const vw = window.innerWidth, vh = window.innerHeight;
    const cw = c.offsetWidth, ch = c.offsetHeight, m = 12;
    if (!rect || vw < 640) { setCardPos(rect ? { left: m, right: m, bottom: m } : { center: true }); return; }
    const left = Math.min(Math.max(m, rect.left), vw - cw - m);
    if (rect.bottom + PAD + 12 + ch < vh - m) setCardPos({ left, top: rect.bottom + PAD + 12 });
    else if (rect.top - PAD - 12 - ch > m) setCardPos({ left, top: rect.top - PAD - 12 - ch });
    else setCardPos({ left: vw - cw - 24, bottom: 24 });
  }, [rect, i, ready]);

  const next = useCallback(() => (last ? onClose() : setI((x) => x + 1)), [last, onClose]);
  const prev = useCallback(() => setI((x) => Math.max(0, x - 1)), []);
  useEffect(() => {
    const k = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [next, prev, onClose]);
  useEffect(() => { if (ready) cardRef.current?.focus({ preventScroll: true }); }, [ready, i]);

  const hole = rect && ready ? { top: rect.top - PAD, left: rect.left - PAD, width: rect.width + 2 * PAD, height: rect.height + 2 * PAD } : null;
  const style = !cardPos ? { visibility: 'hidden' } : cardPos.center ? {} : { left: cardPos.left, right: cardPos.right, top: cardPos.top, bottom: cardPos.bottom };

  return (
    <div className="tour" aria-live="polite">
      <div className="tour-block" onClick={(e) => e.stopPropagation()} />
      {hole ? <div className="tour-hole" style={hole} /> : <div className="tour-dim" />}
      <div ref={cardRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="tour-title"
        className={`tour-card ${cardPos?.center || !hole ? 'center' : ''} ${ready ? 'in' : ''}`} style={style}>
        <div className="tour-step">Step {i + 1} of {steps.length}</div>
        <h3 id="tour-title">{step.title}</h3>
        <p>{step.body}</p>
        <div className="tour-dots" aria-hidden="true">{steps.map((_, k) => <i key={k} className={k === i ? 'on' : k < i ? 'done' : ''} />)}</div>
        <div className="tour-actions">
          <button className="btn sm ghost" onClick={onClose}>{last ? 'Close' : 'Skip tour'}</button>
          <span className="grow" />
          {i > 0 && <button className="btn sm" onClick={prev}>Back</button>}
          <button className="btn sm primary" onClick={next}>{last ? 'Finish' : i === 0 ? 'Start' : 'Next'}</button>
        </div>
      </div>
    </div>
  );
}

/** One-time "New here?" prompt for first-time visitors. */
export function TourPrompt({ onStart, onDismiss }) {
  return (
    <div className="tour-prompt" role="dialog" aria-label="Take the tour">
      <div>
        <b>New here?</b>
        <span>Take a 1-minute tour of the dashboard.</span>
      </div>
      <button className="btn sm ghost" onClick={onDismiss}>No thanks</button>
      <button className="btn sm primary" onClick={onStart}>Start tour</button>
    </div>
  );
}
