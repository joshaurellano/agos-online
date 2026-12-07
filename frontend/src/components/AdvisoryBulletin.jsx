import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LuRoute, LuHistory, LuTrendingUp, LuTrendingDown, LuMinus, LuSiren,
  LuShieldCheck, LuEye, LuTriangleAlert, LuCircleCheck, LuClipboardList,
  LuBackpack, LuArrowRight, LuClock, LuTarget, LuPhoneCall,
} from 'react-icons/lu';
import { useLanguage } from '../hooks/useLanguage';
import { RESIDENT_ACTIONS, STAFF_ACTIONS } from '../data/levelActions';
import KitNudge from './KitNudge';
import './advisory.css';

// ─── Level metadata ──────────────────────────────────────────────────────────
// `color`  : bright hue used for the gauge, zones and tints.
// `solid`  : darker fill for the badge so white text passes WCAG AA
//            (white on #eab308 / #22c55e does not). Advisory uses dark ink.
// `ink`    : text colour on `solid`.
// `text`   : level-coloured text on light backgrounds (AA on white).
const LEVELS = [
  { key: 'NORMAL',   from: 0,  to: 24,  color: '#22c55e', solid: '#15803d', ink: '#ffffff', text: '#166534', Icon: LuShieldCheck },
  { key: 'ADVISORY', from: 25, to: 49,  color: '#eab308', solid: '#facc15', ink: '#3b2a00', text: '#854d0e', Icon: LuEye },
  { key: 'WARNING',  from: 50, to: 74,  color: '#f97316', solid: '#c2410c', ink: '#ffffff', text: '#9a3412', Icon: LuTriangleAlert },
  { key: 'CRITICAL', from: 75, to: 100, color: '#ef4444', solid: '#b91c1c', ink: '#ffffff', text: '#991b1b', Icon: LuSiren },
];
const THRESHOLDS = [25, 50, 75];

// ─── Small hooks ─────────────────────────────────────────────────────────────

// Eases a number toward its next value so a poll reads as a live instrument.
function useCountUp(value, duration = 800) {
  const target = typeof value === 'number' && !Number.isNaN(value) ? value : null;
  const [shown, setShown] = useState(target ?? 0);
  useEffect(() => {
    if (target === null) return undefined;
    const from = shown;
    const t0 = performance.now();
    let raf;
    const step = (now) => {
      const p = Math.min((now - t0) / duration, 1);
      setShown(from + (target - from) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, duration]);
  return target === null ? null : shown;
}

function useFreshness(date) {
  const [, force] = useState(0);
  useEffect(() => {
    const id = setInterval(() => force((n) => n + 1), 30000);
    return () => clearInterval(id);
  }, []);
  if (!date) return { stale: true, text: 'No live data yet', title: undefined };
  const mins = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000));
  const text = mins < 1 ? 'Updated just now'
    : mins === 1 ? 'Updated 1 min ago'
    : mins < 60 ? `Updated ${mins} min ago`
    : `Updated ${date.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' })}`;
  return { stale: mins >= 15, text, title: date.toLocaleString('en-PH') };
}

// ─── Risk gauge ──────────────────────────────────────────────────────────────
// 270° dial split into the four alert zones (so the dial itself teaches the
// scale), a filled arc for the live value, and a knob riding the arc's tip.
// Every arc shares one path with pathLength=100, so dash maths is in percent.
const SIZE = 220;
const STROKE = 16;
const C = SIZE / 2;
const R = C - STROKE / 2 - 8;
const GAP = 1.4; // visual gap between zones, in % of the sweep

function polar(deg) {
  const rad = (deg * Math.PI) / 180;
  return [C + R * Math.cos(rad), C + R * Math.sin(rad)];
}
const [SX, SY] = polar(135);
const [EX, EY] = polar(45);
const ARC = `M ${SX} ${SY} A ${R} ${R} 0 1 1 ${EX} ${EY}`;

function RiskGauge({ value, level }) {
  const clamped = Math.max(0, Math.min(100, value ?? 0));
  const [fill, setFill] = useState(0);
  const display = useCountUp(value);

  useEffect(() => {
    const id = requestAnimationFrame(() => setFill(clamped));
    return () => cancelAnimationFrame(id);
  }, [clamped]);

  const [xl0, yl0] = polar(135 + 8);
  const [xl1, yl1] = polar(45 - 8);

  return (
    <div className="adv-gauge">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img"
        aria-label={`Flood risk ${Math.round(clamped)} percent, ${level.key.toLowerCase()} level`}>
        {/* four alert zones */}
        {LEVELS.map((l, i) => (
          <path key={l.key} d={ARC} pathLength="100" fill="none" strokeWidth={STROKE}
            stroke={l.color} className="adv-zone"
            strokeDasharray={`${25 - GAP} 200`} strokeDashoffset={-(i * 25 + GAP / 2)} />
        ))}
        {/* live value */}
        <path d={ARC} pathLength="100" fill="none" strokeWidth={STROKE} strokeLinecap="round"
          stroke={level.color} className="adv-fill"
          strokeDasharray={`${Math.max(fill, 0.01)} 200`} />
        {/* knob */}
        <g className="adv-knob" style={{ transform: `rotate(${135 + 2.7 * fill}deg)`, transformOrigin: `${C}px ${C}px` }}>
          <circle cx={C + R} cy={C} r={STROKE * 0.78} className="adv-knob-dot" stroke={level.color} />
        </g>
        <text x={xl0} y={yl0 + 34} className="adv-gauge-end" textAnchor="middle">0</text>
        <text x={xl1} y={yl1 + 34} className="adv-gauge-end" textAnchor="middle">100</text>
      </svg>
      <div className="adv-gauge-center">
        <span className="adv-gauge-value">
          {display === null ? '—' : Math.round(display)}
          {display !== null && <small>%</small>}
        </span>
        <span className="adv-gauge-label">Flood risk</span>
      </div>
    </div>
  );
}

// Last ~20 minutes of readings, drawn as a tiny area chart.
function MiniTrend({ data }) {
  if (!data || data.length < 2) return null;
  const W = 120, H = 34;
  const min = Math.min(...data), max = Math.max(...data);
  const mid = (min + max) / 2;
  const span = Math.max(max - min, 10); // keep tiny wobbles from looking dramatic
  const pts = data.map((v, i) => [
    (i / (data.length - 1)) * W,
    H / 2 - ((v - mid) / span) * (H - 10),
  ]);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const [lx, ly] = pts[pts.length - 1];
  return (
    <div className="adv-trend">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <polygon points={`0,${H} ${line} ${W},${H}`} className="adv-trend-area" />
        <polyline points={line} className="adv-trend-line" />
        <circle cx={lx} cy={ly} r="2.6" className="adv-trend-dot" />
      </svg>
      <span>Last 20 min</span>
    </div>
  );
}

// ─── Main component ──────────────────────────────────────────────────────────

export default function AdvisoryBulletin({
  currentAlert, recentTrend, probabilityPct, history,
  onSendAlert, canSendAlert, lastUpdated,
}) {
  const { t, lang } = useLanguage();
  const navigate = useNavigate();
  const fresh = useFreshness(lastUpdated);

  const level = LEVELS.find((l) => l.key === currentAlert) ?? LEVELS[0];
  const LevelIcon = level.Icon;
  const hasPct = typeof probabilityPct === 'number';
  const pct = hasPct ? Math.max(0, Math.min(100, probabilityPct)) : null;
  const isSevere = level.key === 'WARNING' || level.key === 'CRITICAL';

  const residentSteps = (RESIDENT_ACTIONS[lang] ?? RESIDENT_ACTIONS.en)[currentAlert] ?? [];
  const staffSteps = STAFF_ACTIONS[currentAlert] ?? [];

  const TREND = {
    rising:  { Icon: LuTrendingUp,   label: t('dash.trend.rising'),  tone: 'up' },
    falling: { Icon: LuTrendingDown, label: t('dash.trend.falling'), tone: 'down' },
    stable:  { Icon: LuMinus,        label: t('dash.trend.stable'),  tone: 'flat' },
  };
  const trend = recentTrend ? TREND[recentTrend] : null;

  // "How close am I to the next level?" — the one number people actually want.
  let nextHint = null;
  if (hasPct) {
    const nextAt = THRESHOLDS.find((th) => pct < th);
    if (nextAt === undefined) {
      nextHint = 'Highest alert level';
    } else {
      const nextLevel = LEVELS[THRESHOLDS.indexOf(nextAt) + 1];
      nextHint = `${t(`alertLevel.${nextLevel.key}.name`)} starts at ${nextAt}%`;
    }
  }

  const cssVars = {
    '--lvl': level.color, '--lvl-solid': level.solid,
    '--lvl-ink': level.ink, '--lvl-text': level.text,
  };

  return (
    <section className={`adv${isSevere ? ' adv--severe' : ''}`} style={cssVars} data-level={level.key}
      aria-label="Flood advisory">

      {/* ═══ Status ═══════════════════════════════════════════════════════ */}
      <article className="adv-main">
        <header className="adv-head">
          <h2 className="adv-title">Flood advisory</h2>
          <span className={`adv-live${fresh.stale ? ' is-stale' : ''}`} title={fresh.title}>
            {fresh.stale
              ? <LuClock size={13} aria-hidden="true" />
              : <span className="adv-live-dot" aria-hidden="true" />}
            {fresh.text}
          </span>
        </header>

        <div className="adv-body">
          {hasPct && <RiskGauge value={pct} level={level} />}

          <div className="adv-copy" aria-live="polite">
            {/* At Normal the badge only repeats the Topbar pill and the scale below,
                so it is hidden; from Advisory up it is the clearest label on the page. */}
            {level.key !== 'NORMAL' && (
              <div className="adv-status">
                <span key={level.key} className="adv-badge">
                  <LevelIcon size={20} strokeWidth={2.5} aria-hidden="true" />
                  {t(`alertLevel.${level.key}.name`)}
                </span>
                <span className="adv-stance">{t(`alertLevel.${level.key}.stance`)}</span>
              </div>
            )}

            <p className="adv-headline">{t(`alertLevel.${level.key}.desc`)}</p>

            <div className="adv-chips">
              {trend && (
                <span className={`adv-chip adv-chip--${trend.tone}`}>
                  <trend.Icon size={15} strokeWidth={2.5} aria-hidden="true" /> {trend.label}
                </span>
              )}
              {nextHint && (
                <span className="adv-chip">
                  <LuTarget size={15} aria-hidden="true" /> {nextHint}
                </span>
              )}
            </div>

            <MiniTrend data={history} />
          </div>
        </div>

        {/* The scale, in words: colour is never the only signal. */}
        <ol className="adv-scale" aria-label="Alert level scale">
          {LEVELS.map((l) => {
            const current = l.key === level.key;
            return (
              <li key={l.key} className={`adv-scale-step${current ? ' is-current' : ''}`}
                style={{ '--seg': l.color }} aria-current={current ? 'step' : undefined}>
                <span className="adv-scale-dot" aria-hidden="true" />
                <span className="adv-scale-name">{t(`alertLevel.${l.key}.name`)}</span>
                <span className="adv-scale-range">{l.from}–{l.to}%</span>
              </li>
            );
          })}
        </ol>

        <footer className="adv-actions">
          <button type="button" className="adv-btn adv-btn--primary"
            onClick={() => navigate('/know-your-hazards?locate=1')}>
            <LuRoute size={18} aria-hidden="true" /> {t('findEvacuationRoute')}
          </button>
          <button type="button" className="adv-btn adv-btn--ghost" onClick={() => navigate('/alerts-log')}>
            <LuHistory size={17} aria-hidden="true" /> {t('viewAlertHistory')}
          </button>
        </footer>
      </article>

      {/* ═══ What to do ═══════════════════════════════════════════════════ */}
      <aside className="adv-side" aria-label={t('whatToDoNow')}>
        <header className="adv-head">
          <h2 className="adv-title">{t('whatToDoNow')}</h2>
          {canSendAlert && <span className="adv-role">Staff view</span>}
        </header>

        <div className="adv-side-body">
          <section>
            <h3 className="adv-sub">For residents</h3>
            <ul className="adv-steps">
              {residentSteps.map((s) => (
                <li key={s}><LuCircleCheck size={19} aria-hidden="true" /><span>{s}</span></li>
              ))}
            </ul>
          </section>

          <KitNudge alertKey={currentAlert} />

          {level.key === 'NORMAL' && (
            <Link className="adv-prep" to="/know-your-hazards#survival-kit">
              <LuBackpack size={20} aria-hidden="true" />
              <span><strong>Be ready before it rains</strong><small>Check your go-bag and survival kit</small></span>
              <LuArrowRight size={17} aria-hidden="true" />
            </Link>
          )}

          {!canSendAlert && (
            <Link className="adv-prep adv-prep--help" to="/emergency">
              <LuPhoneCall size={20} aria-hidden="true" />
              <span><strong>Need help now?</strong><small>See emergency numbers for Naga City</small></span>
              <LuArrowRight size={17} aria-hidden="true" />
            </Link>
          )}

          {canSendAlert && (
            <section>
              <h3 className="adv-sub">For the barangay</h3>
              <ul className="adv-steps adv-steps--staff">
                {staffSteps.map((s) => (
                  <li key={s}><LuClipboardList size={19} aria-hidden="true" /><span>{s}</span></li>
                ))}
              </ul>
            </section>
          )}

        </div>
      </aside>

      {/* ═══ Dispatch (staff only): its own zone, apart from reading content ═ */}
      {canSendAlert && (
        <div className={`adv-dispatch${isSevere ? ' is-urgent' : ''}`}>
          <span className="adv-dispatch-icon" aria-hidden="true"><LuSiren size={22} /></span>
          <div className="adv-dispatch-copy">
            <strong>Send an emergency alert</strong>
            <span>SMS and push notification to all registered residents.</span>
          </div>
          <button type="button" className="adv-dispatch-btn" onClick={onSendAlert}>
            <LuSiren size={18} aria-hidden="true" /> Dispatch alert
          </button>
        </div>
      )}
    </section>
  );
}
