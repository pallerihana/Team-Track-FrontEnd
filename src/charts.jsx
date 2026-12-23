import { useEffect, useState } from 'react';
import './charts.css';
import { createRoot } from 'react-dom/client';

async function api(url, method = 'GET', body) {
  const res = await fetch('/api' + url, {
    method,
    body: body && JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionStorage.token || ''}` },
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'Request failed');
  return res.json();
}

const pct = (list) => {
  const t = list.reduce((n, r) => n + r.total, 0);
  return t ? Math.round((list.reduce((n, r) => n + r.count, 0) / t) * 100) : 0;
};

const Chart = ({ title, rows, by }) => {
  const keys = [...new Set(rows.map((r) => r[by]))];
  return (
    <div className="chart-card">
      <h3>{title}</h3>
      {keys.map((k) => {
        const v = pct(rows.filter((r) => r[by] === k));
        return (
          <div className="line" key={k}>
            <span className="line-label">{k}</span>
            <div className="bar">
              <div className="track">
                <i style={{ width: `${v}%` }} />
              </div>
            </div>
            <b>{v}%</b>
          </div>
        );
      })}
    </div>
  );
};

function Analytics() {
  const [open, setOpen] = useState(false);
  const [me, setMe] = useState();
  const [email, setEmail] = useState(false);
  const [f, setF] = useState({});
  const [data, setData] = useState();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const safe = async (fn) => {
    try {
      setError('');
      await fn();
    } catch (e) {
      setError(e.message);
    }
  };

  const load = () =>
    safe(async () => {
      setLoading(true);
      try {
        const user = await api('/auth/me');
        setMe(user);
        setEmail((await api('/email-preference')).enabled);
        if (user.role === 'TL') setData(await api(`/analytics?${new URLSearchParams(f)}`));
      } finally {
        setLoading(false);
      }
    });

  useEffect(() => {
    if (open) load();
  }, [open, f]);

  const select = (key, label, list) => (
    <select value={f[key] || ''} onChange={(e) => setF({ ...f, [key]: e.target.value })}>
      <option value="">{label}</option>
      {list.map((x) => (
        <option key={x}>{x}</option>
      ))}
    </select>
  );

  const ranked = data
    ? data.rows.filter((r) => r.total).sort((a, b) => a.count / a.total - b.count / b.total)
    : [];

  const activeFilters = Object.entries(f).filter(([, v]) => v);

  return (
    <>
      <button
        className="analytics-fab"
        aria-label="Open analytics"
        onClick={() => setOpen(true)}
      >
        📈
      </button>

      {open && (
        <div className="more analytics-overlay" role="dialog" aria-modal="true">
          <div className="analytics-shell">
            <header className="analytics-header">
              <div>
                <h2>Analytics</h2>
                <p className="muted">
                  {me?.role === 'TL'
                    ? 'Team performance overview'
                    : 'Daily summary preferences'}
                </p>
              </div>
              <div className="analytics-header-actions">
                <button className="soft" onClick={load} disabled={loading}>
                  {loading ? 'Loading…' : '↻ Refresh'}
                </button>
                <button onClick={() => setOpen(false)} aria-label="Close">
                  ✕
                </button>
              </div>
            </header>

            {error && (
              <div className="note error" role="alert">
                ⚠ {error}
              </div>
            )}

            <label className="email-toggle">
              <input
                type="checkbox"
                checked={email}
                onChange={(e) =>
                  safe(async () => {
                    await api('/email-preference', 'PUT', { enabled: e.target.checked });
                    setEmail(!email);
                  })
                }
              />
              <span>Email me a daily summary</span>
            </label>

            {me?.role === 'TL' && data && (
              <>
                <div className="tools">
                  {select('subject', 'All subjects', data.subjects)}
                  {select('concept', 'All concepts', data.concepts)}
                  {select('level', 'All levels', ['EASY', 'MEDIUM', 'HARD'])}
                  {['from', 'to'].map((k) => (
                    <label key={k} className="date-label">
                      <span>{k === 'from' ? 'From' : 'To'}</span>
                      <input
                        type="date"
                        value={f[k] || ''}
                        onChange={(e) => setF({ ...f, [k]: e.target.value })}
                      />
                    </label>
                  ))}
                  {activeFilters.length > 0 && (
                    <button className="soft clear-btn" onClick={() => setF({})}>
                      Clear filters ({activeFilters.length})
                    </button>
                  )}
                </div>

                <div className="stats-row">
                  <div className="stat-card">
                    <span className="stat-label">Questions</span>
                    <strong>{data.rows.length}</strong>
                  </div>
                  <div className="stat-card">
                    <span className="stat-label">Team completion</span>
                    <strong>{pct(data.rows)}%</strong>
                  </div>
                </div>

                <div className="charts-grid">
                  <Chart title="By difficulty" rows={data.rows} by="level" />
                  <Chart title="By subject" rows={data.rows} by="subject" />
                  <Chart title="By concept" rows={data.rows} by="concept" />
                </div>

                <div className="rankings-grid">
                  {[
                    ['Hardest (lowest completion)', ranked.slice(0, 5)],
                    ['Most completed', ranked.slice(-5).reverse()],
                  ].map(([title, list]) => (
                    <div className="rank-card" key={title}>
                      <h3>{title}</h3>
                      {list.length === 0 && <p className="muted">No data</p>}
                      {list.map((r, i) => (
                        <p key={i} className="rank-row">
                          <span className="rank-title">{r.title}</span>
                          <span className="rank-value">
                            {r.count}/{r.total} members
                          </span>
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              </>
            )}

            {me?.role !== 'TL' && me && (
              <p className="muted">Analytics are available to team leads only.</p>
            )}
          </div>
        </div>
      )}
    </>
  );
}

createRoot(document.body.appendChild(document.createElement('div'))).render(<Analytics />);