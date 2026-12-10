import { useRef, useState } from 'react';

/** Small (i) with a definition. Shows on hover, keyboard focus or tap; positioned in the viewport so it is never clipped. */
export default function InfoTip({ text, label = 'More information', size = 14 }) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  const shownAt = useRef(0);
  const show = () => {
    shownAt.current = Date.now();
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const w = Math.min(280, window.innerWidth - 24);
    const left = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), window.innerWidth - w - 12);
    const below = r.bottom + 8;
    setPos({ left, width: w, top: below, flipAt: r.top - 8 });
  };
  const hide = () => setPos(null);
  return (
    <span ref={ref} className="infotip" tabIndex={0} role="button" aria-label={`${label}: ${text}`}
      onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}
      onClick={(e) => { e.stopPropagation(); e.preventDefault(); if (!pos) show(); else if (Date.now() - shownAt.current > 400) hide(); }}>
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9.5" /><path d="M12 11v6M12 7.5v.5" strokeLinecap="round" /></svg>
      {pos && <TipBody pos={pos} text={text} />}
    </span>
  );
}

function TipBody({ pos, text }) {
  const ref = useRef(null);
  const [top, setTop] = useState(pos.top);
  // Flip above the icon if it would run off the bottom of the screen
  const cb = (el) => {
    ref.current = el;
    if (el) {
      const h = el.offsetHeight;
      const t = pos.top + h > window.innerHeight - 8 ? Math.max(8, pos.flipAt - h) : pos.top;
      if (t !== top) setTop(t);
    }
  };
  return <span ref={cb} className="infotip-body" role="tooltip" style={{ left: pos.left, width: pos.width, top }}>{text}</span>;
}
