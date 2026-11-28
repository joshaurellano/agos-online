import { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { LuArrowLeft } from 'react-icons/lu';
import { supabase } from '../lib/supabaseClient';
import { logger } from '../lib/logger';
import { ErrorBanner } from '../components/ui';
import { useModelSelection } from '../hooks/useModelSelection';
import backtest from '../data/backtest_day1.json';

// Forecast vs actual for the model picked in the top bar.
//
// "Tested on past data": backtest_day1.json (made by backtest_export.py in the
//   AI model repo) holds each model's 1-day forecast next to what the dataset
//   recorded. Only the "test" rows (days the models never trained on) are scored.
// "Live monitoring": forecasts saved in forecast_log vs days an official confirmed
//   in flood_log (source = 'official').

const LEAD = 1;                 // forecast made the day before
const CUTOFF = backtest.cutoff; // flood predicted at 50% or higher

const AMBER = '#f59e0b';
const RESULT = {
  hit:   { label: 'Hit',         color: 'var(--green)' },
  miss:  { label: 'Missed',      color: 'var(--red)' },
  false: { label: 'False alarm', color: AMBER },
  ok:    { label: 'Correct',     color: 'var(--text-secondary)' },
  none:  { label: 'No forecast saved', color: 'var(--text-secondary)' },
};

const pct = (v) => `${Math.round(v * 100)}%`;

function classify(predicted, flooded) {
  return predicted && flooded ? 'hit' : !predicted && flooded ? 'miss' : predicted ? 'false' : 'ok';
}

// ── Past-data test, straight from the backtest file ──────────────────────
const COL = Object.fromEntries(backtest.columns.map((c, i) => [c, i]));
const TEST_ROWS = backtest.rows.filter(r => r[COL.split] === 'test');
const TEST_START = new Date(backtest.test_start + 'T00:00:00');
const TEST_END = new Date(TEST_ROWS[TEST_ROWS.length - 1][COL.date] + 'T00:00:00');
const monthYear = (d) => d.toLocaleDateString('en-PH', { month: 'short', year: 'numeric' });
const TEST_PERIOD = `${monthYear(TEST_START)} – ${monthYear(TEST_END)}`;

function testRowsFor(modelKey) {
  return TEST_ROWS.map(r => {
    const probability = r[COL[modelKey]];
    const flooded = r[COL.actual] === 1;
    return { date: r[COL.date], probability, flooded, result: classify(probability > CUTOFF, flooded) };
  });
}

function scoreOf(rows) {
  const c = { hit: 0, miss: 0, false: 0, ok: 0 };
  rows.forEach(r => { c[r.result] += 1; });
  const floods = c.hit + c.miss;
  return {
    days: rows.length,
    floods,
    caught: c.hit,
    falseAlarms: c.false,
    dry: rows.length - floods,
  };
}

const caughtText = (s) => (s.floods === 0 ? '—' : `${s.caught} of ${s.floods}`);

function statsOf(s) {
  return [
    ['Days checked', s.days, `${s.floods} with a flood, ${s.dry} without`],
    ['Floods caught', caughtText(s), s.floods ? pct(s.caught / s.floods) : null],
    ['False alarms', s.falseAlarms, s.dry ? `of ${s.dry} dry days` : null],
  ];
}

function exportCSV(rows, modelKey) {
  const csv = [
    ['Date', 'Forecast', 'Actual', 'Result'].join(','),
    ...rows.map(r => [r.date, pct(r.probability), r.flooded ? 'Flood' : 'No flood', RESULT[r.result].label].join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `agos_forecast_vs_actual_${modelKey}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// PDF is built on click, so the PDF libraries stay out of the main bundle.
async function exportPDF({ modelLabel, testStats, modelScores, liveStats, rows }) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const INK = [20, 40, 63];
  const HEAD_BG = [226, 236, 248];
  const LINE = [160, 180, 205];
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 48;
  const common = {
    margin: { left: margin, right: margin, bottom: 54 },
    styles: { font: 'helvetica', fontSize: 10, textColor: INK, lineColor: LINE, lineWidth: 0.5, cellPadding: 6 },
    headStyles: { fillColor: HEAD_BG, textColor: INK, fontStyle: 'bold' },
    theme: 'grid',
  };
  const statBody = (stats) => stats.map(([label, value, sub]) => [label, sub ? `${value} (${sub})` : String(value)]);

  doc.setFont('helvetica', 'bold').setFontSize(15).setTextColor(...INK);
  doc.text('AGOS Forecast vs Actual', margin, 54);
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(90, 110, 135);
  doc.text(
    `${modelLabel} model   |   Forecast made ${LEAD} day before   |   Flood predicted at ${Math.round(CUTOFF * 100)}% or higher   |   Generated: ${new Date().toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' })}`,
    margin, 70,
  );
  doc.text('Flood means moderate or worse. Past-data test used recorded weather, so live results may be lower.', margin, 83);
  doc.text(`The day table lists days with a flood or a warning only (${rows.length} of ${testStats[0][1]} days checked).`, margin, 96);

  autoTable(doc, {
    ...common,
    startY: 110,
    head: [[`Tested on past data (${TEST_PERIOD})`, '']],
    body: statBody(testStats),
    columnStyles: { 0: { cellWidth: 200, fontStyle: 'bold' } },
  });

  autoTable(doc, {
    ...common,
    startY: doc.lastAutoTable.finalY + 14,
    head: [['Model', 'Floods caught', 'False alarms']],
    body: modelScores.map(m => [m.label, `${caughtText(m.score)} (${m.score.floods ? pct(m.score.caught / m.score.floods) : '—'})`, String(m.score.falseAlarms)]),
  });

  if (liveStats) {
    autoTable(doc, {
      ...common,
      startY: doc.lastAutoTable.finalY + 14,
      head: [['Live monitoring (since launch)', '']],
      body: statBody(liveStats),
      columnStyles: { 0: { cellWidth: 200, fontStyle: 'bold' } },
    });
  }

  autoTable(doc, {
    ...common,
    startY: doc.lastAutoTable.finalY + 14,
    head: [['Date', 'Forecast', 'Actual', 'Result']],
    body: rows.map(r => [r.date, pct(r.probability), r.flooded ? 'Flood' : 'No flood', RESULT[r.result].label]),
  });

  const pages = doc.internal.getNumberOfPages();
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(90, 110, 135);
    doc.text(`Page ${i} of ${pages}`, w - margin, h - 28, { align: 'right' });
  }
  doc.save('agos_forecast_vs_actual.pdf');
}

const cell = { padding: '8px 12px', borderBottom: '1px solid var(--border, rgba(128,128,128,0.25))' };
const muted = { fontSize: '0.78rem', color: 'var(--text-secondary)' };

function StatCard({ title, note, stats, children }) {
  return (
    <div className="card" style={{ padding: 16 }}>
      {title && <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{title}</div>}
      {note && <div style={{ ...muted, marginBottom: 12 }}>{note}</div>}
      {children ?? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: 12 }}>
          {stats.map(([label, value, sub]) => (
            <div key={label}>
              <div style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--text-primary)' }}>{value}</div>
              <div style={muted}>{label}</div>
              {sub && <div style={muted}>{sub}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Section({ title, note, first, children }) {
  return (
    <section style={{ marginBottom: 16, paddingTop: 0, borderTop: first ? 'none' : '2px solid var(--border, rgba(128,128,128,0.35))' }}>
      <h2 style={{ fontSize: '1.1rem', margin: 0, color: 'var(--text-primary)' }}>{title}</h2>
      <p style={{ ...muted, margin: '2px 0 12px' }}>{note}</p>
      {children}
    </section>
  );
}

function ResultTable({ rows, loading, emptyText }) {
  return (
    <div className="card" style={{ padding: 0, overflow: 'auto', maxHeight: 360 }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', color: 'var(--text-primary)' }}>
        <thead>
          <tr style={{ color: 'var(--text-secondary)', textAlign: 'left' }}>
            <th style={cell}>Date</th><th style={cell}>Forecast</th><th style={cell}>Actual</th><th style={cell}>Result</th>
          </tr>
        </thead>
        <tbody>
          {loading && <tr><td style={cell} colSpan={4}>Loading...</td></tr>}
          {!loading && rows.length === 0 && <tr><td style={cell} colSpan={4}>{emptyText}</td></tr>}
          {rows.map(r => (
            <tr key={r.date}>
              <td style={cell}>{r.date}</td>
              <td style={cell}>
                {r.probability == null ? '—' : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 40 }}>{pct(r.probability)}</span>
                    <div style={{ flex: 1, minWidth: 60, maxWidth: 140, height: 8, borderRadius: 4, background: 'rgba(128,128,128,0.25)' }}>
                      <div style={{ width: pct(r.probability), height: '100%', borderRadius: 4, background: RESULT[r.result].color }} />
                    </div>
                  </div>
                )}
              </td>
              <td style={{ ...cell, fontWeight: r.flooded ? 600 : 400 }}>{r.flooded ? 'Flood' : 'No flood'}</td>
              <td style={{ ...cell, color: RESULT[r.result].color, fontWeight: 600 }}>{RESULT[r.result].label}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ForecastAccuracyPage({ embedded = false }) {
  const navigate = useNavigate();
  const goBack = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/reports'));
  const { modelKey, activeModel, options } = useModelSelection();

  const [forecasts, setForecasts] = useState([]);
  const [actuals, setActuals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [tab, setTab] = useState('past');

  // ── Tested on past data (no network) ───────────────────────────────────
  const testRows = useMemo(() => testRowsFor(modelKey), [modelKey]);
  const testScore = useMemo(() => scoreOf(testRows), [testRows]);
  const modelScores = useMemo(
    () => options.map(o => ({ key: o.key, label: o.label, score: scoreOf(testRowsFor(o.key)) })),
    [options],
  );
  // Only the days worth reading: floods and false alarms, newest first
  const eventRows = useMemo(() => testRows.filter(r => r.result !== 'ok').reverse(), [testRows]);
  const allRows = useMemo(() => [...testRows].reverse(), [testRows]);
  const shownRows = showAll ? allRows : eventRows;

  // ── Live: official flood record ────────────────────────────────────────
  useEffect(() => {
    // Supabase caps one request at 1000 rows, so read the log in pages.
    (async () => {
      const PAGE = 1000;
      const all = [];
      for (let from = 0; ; from += PAGE) {
        const { data, error: err } = await supabase
          .from('flood_log')
          .select('log_date, flooded, source')
          .order('log_date', { ascending: true })
          .range(from, from + PAGE - 1);
        if (err) { logger.error('flood_log fetch error:', err.message); setError('Could not load the flood log.'); return; }
        all.push(...(data ?? []));
        if (!data || data.length < PAGE) break;
      }
      setActuals(all);
    })();
  }, []);

  // ── Live: saved forecasts for the selected model ───────────────────────
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setForecasts([]);
    (async () => {
      const PAGE = 1000;
      const all = [];
      for (let from = 0; ; from += PAGE) {
        const { data, error: err } = await supabase
          .from('forecast_log')
          .select('target_date, probability')
          .eq('lead_days', LEAD)
          .eq('model_key', modelKey)
          .order('target_date', { ascending: true })
          .range(from, from + PAGE - 1);
        if (cancelled) return;
        if (err) { logger.error('forecast_log fetch error:', err.message); setError('Could not load the forecast log.'); setLoading(false); return; }
        all.push(...(data ?? []));
        if (!data || data.length < PAGE) break;
      }
      setForecasts(all);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [modelKey]);

  const { liveRows, liveScore, scoredCount, unconfirmed } = useMemo(() => {
    const official = new Map(actuals.filter(a => a.source === 'official').map(a => [a.log_date, a.flooded]));
    const forecastDates = new Set(forecasts.map(f => f.target_date));
    const out = [];
    for (const f of forecasts) {
      if (!official.has(f.target_date)) continue;
      const probability = Number(f.probability);
      const flooded = official.get(f.target_date);
      out.push({ date: f.target_date, probability, flooded, result: classify(probability >= CUTOFF, flooded) });
    }
    // Days an official logged that have no saved forecast: shown so the log is visibly received
    const unscored = [...official]
      .filter(([date]) => !forecastDates.has(date))
      .map(([date, flooded]) => ({ date, probability: null, flooded, result: 'none' }));
    const rows = [...out, ...unscored].sort((x, y) => y.date.localeCompare(x.date)).slice(0, 60);
    const pending = forecasts.filter(f => !official.has(f.target_date)).length;
    return { liveRows: rows, liveScore: scoreOf(out), scoredCount: out.length, unconfirmed: pending };
  }, [forecasts, actuals]);

  const testStats = statsOf(testScore);
  const liveStats = scoredCount > 0 ? statsOf(liveScore) : null;

  return (
    <div style={{ maxWidth: 960, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6, flexWrap: 'wrap' }}>
        {!embedded && (
          <>
            <button type="button" className="btn btn-ghost" onClick={goBack}>
              <LuArrowLeft size={16} aria-hidden="true" /> Back
            </button>
            <h1 style={{ fontSize: '1.3rem', margin: 0 }}>Forecast vs Actual</h1>
          </>
        )}
        <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
          <button type="button" className="confirm-btn" onClick={() => exportCSV(testRows, modelKey)}>
            Export CSV
          </button>
          <button
            type="button"
            className="confirm-btn"
            onClick={() => exportPDF({ modelLabel: activeModel.label, testStats, modelScores, liveStats, rows: eventRows })}
          >
            Export PDF
          </button>
        </div>
      </div>
      <p style={{ margin: '0 0 14px', ...muted }}>
        {activeModel.label} model. Forecast made {LEAD} day before. Flood predicted at {Math.round(CUTOFF * 100)}% or higher.
      </p>

      {error && <ErrorBanner>{error}</ErrorBanner>}

      <div role="tablist" style={{ display: 'flex', gap: 4, borderBottom: '2px solid var(--border, rgba(128,128,128,0.35))', marginBottom: 16 }}>
        {[['past', 'Tested on past data'], ['live', 'Live monitoring']].map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className="btn btn-ghost"
            onClick={() => setTab(key)}
            style={{ fontWeight: tab === key ? 700 : 400, borderRadius: 0, marginBottom: -2, borderBottom: `3px solid ${tab === key ? 'var(--text-primary)' : 'transparent'}` }}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'live' && (
      <Section first title="Live monitoring" note="Since launch. Forecasts the system saved, checked against days an official logged in the Flood Log.">
        <StatCard stats={liveStats ?? []}>
          {liveStats ? undefined : (
            <div style={{ fontSize: '0.9rem', color: 'var(--text-primary)' }}>
              <div style={{ fontWeight: 600 }}>{liveRows.length > 0 ? 'Logged days have no saved forecast' : 'No confirmed days yet'}</div>
              {unconfirmed > 0 && (
                <div style={{ ...muted, marginTop: 4 }}>
                  {unconfirmed} day{unconfirmed > 1 ? 's' : ''} waiting for confirmation in the{' '}
                  <Link to="/reports" className="fl-link">Flood Log</Link>
                </div>
              )}
            </div>
          )}
        </StatCard>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', margin: '14px 0 8px' }}>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>By day</div>
          <Link to="/reports" className="fl-link" style={{ marginLeft: 'auto', fontSize: '0.85rem' }}>Open Flood Log</Link>
        </div>
        <ResultTable rows={liveRows} loading={loading} emptyText="Nothing logged yet. Days confirmed in the Flood Log appear here." />
      </Section>
      )}

      {tab === 'past' && (
      <Section first title="Tested on past data" note={`${TEST_PERIOD}. The models were replayed on days they never trained on. These are not live forecasts.`}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14, margin: '0 0 14px', alignItems: 'start' }}>
        <StatCard stats={testStats} />

        <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', color: 'var(--text-primary)' }}>
            <thead>
              <tr style={{ color: 'var(--text-secondary)', textAlign: 'left' }}>
                <th style={cell}>Model</th><th style={cell}>Floods caught</th><th style={cell}>False alarms</th>
              </tr>
            </thead>
            <tbody>
              {modelScores.map(m => (
                <tr key={m.key} style={{ fontWeight: m.key === modelKey ? 700 : 400 }}>
                  <td style={cell}>{m.label}</td>
                  <td style={cell}>{caughtText(m.score)} ({m.score.floods ? pct(m.score.caught / m.score.floods) : '—'})</td>
                  <td style={cell}>{m.score.falseAlarms}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '0 0 8px' }}>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>By day</div>
          <div style={muted}>Showing {shownRows.length} of {testRows.length} days</div>
          <div style={{ display: 'flex', gap: 6, marginLeft: 'auto' }}>
            {[[false, 'Days with a flood or a warning'], [true, 'All days']].map(([val, label]) => (
              <button
                key={label}
                type="button"
                className="btn btn-ghost"
                aria-pressed={showAll === val}
                onClick={() => setShowAll(val)}
                style={{ fontWeight: showAll === val ? 700 : 400, textDecoration: showAll === val ? 'underline' : 'none' }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div style={{ ...muted, margin: '0 0 8px' }}>Rows marked No flood are false alarms: the model warned, but no moderate or worse flood was recorded.</div>
        <ResultTable rows={shownRows} loading={false} emptyText="No flood days in the test period." />
      </Section>
      )}

      <p style={{ marginTop: 14, ...muted }}>
        Flood means moderate or worse. The past-data test used recorded weather, so live results may be lower.
      </p>
    </div>
  );
}