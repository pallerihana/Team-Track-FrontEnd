import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './extra.css';

async function api(url, method = 'GET') {
  const res = await fetch('/api' + url, {
    method,
    headers: { Authorization: `Bearer ${sessionStorage.token || ''}` },
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'Request failed');
  return res.json();
}

/* ---------------- Summary (auto-mounted) ---------------- */

function Summary() {
  const [list, setList] = useState();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(null);

  const load = async () => {
    try {
      setError('');
      setLoading(true);
      setList(await api('/summary'));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const clear = async (m, d) => {
    if (!confirm(`Clear the ${d.subject} deadline for ${m.name}?`)) return;
    try {
      setBusy(`${m._id}-${d.subjectId}`);
      await api(`/subjects/${d.subjectId}/deadline/${m._id}`, 'DELETE');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  const close = () => {
    setList();
    setError('');
  };

  const isOpen = list !== undefined || error;

  return (
    <>
      <button className="summary-fab" aria-label="Open weekly summary" onClick={load}>
        ✨
      </button>

      {isOpen && (
        <div
          className="summary"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && close()}
        >
          <div className="summary-card">
            <header className="summary-header">
              <div>
                <h3>Weekly streaks &amp; revision</h3>
                <p className="muted">Your current streak and upcoming deadlines</p>
              </div>
              <div className="summary-header-actions">
                <button className="soft" onClick={load} disabled={loading}>
                  {loading ? 'Loading…' : '↻ Refresh'}
                </button>
                <button onClick={close} aria-label="Close">✕</button>
              </div>
            </header>

            {error && <div className="note error" role="alert">⚠ {error}</div>}

            {loading && !list && (
              <div className="summary-skeleton">
                <div className="skeleton-row" />
                <div className="skeleton-row" />
                <div className="skeleton-row" />
              </div>
            )}

            {list && list.length === 0 && !error && (
              <p className="muted empty">No members to show yet.</p>
            )}

            <div className="summary-list">
              {list?.map((m) => (
                <article className="member-card" key={m._id}>
                  <div className="member-head">
                    <strong className="member-name">{m.name}</strong>
                    <div className="member-badges">
                      <span className="badge streak" title="Weekly streak">
                        🔥 {m.streak}-week streak
                      </span>
                      <span className="badge revision" title="To revise">
                        📝 {m.revisions} to revise
                      </span>
                    </div>
                  </div>

                  {m.deadlines.length === 0 ? (
                    <p className="muted no-deadlines">No upcoming deadlines</p>
                  ) : (
                    <ul className="deadline-list">
                      {m.deadlines.map((d) => {
                        const key = `${m._id}-${d.subjectId}`;
                        const working = busy === key;
                        return (
                          <li key={d.subjectId} className="deadline-row">
                            <div className="deadline-info">
                              <span className="deadline-subject">{d.subject}</span>
                              <span className="deadline-date">due {d.date}</span>
                            </div>
                            <button
                              className="soft danger"
                              disabled={working}
                              onClick={() => clear(m, d)}
                            >
                              {working ? 'Clearing…' : 'Clear deadline'}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </article>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ---------------- Named exports required by main.jsx ---------------- */

export function RevisionCard() {
  const [n, setN] = useState();
  const [error, setError] = useState(false);

  useEffect(() => {
    api('/summary')
      .then((list) => setN(list[0]?.revisions))
      .catch(() => setError(true));
  }, []);

  if (error) return null;
  if (n === undefined) {
    return (
      <div className="panel revision-card loading-inline">
        <span className="skeleton-text" />
      </div>
    );
  }

  return (
    <div className="panel revision-card">
      <span className="revision-icon" aria-hidden="true">📝</span>
      <div>
        <div className="revision-label">Questions to revise</div>
        <strong className="revision-count">{n}</strong>
      </div>
    </div>
  );
}

export function Loading() {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(t);
  }, []);

  if (slow) {
    return (
      <div className="panel loading-slow" role="status">
        <span className="loading-slow-icon" aria-hidden="true">⏳</span>
        <p>This is taking longer than usual.</p>
        <button className="soft" onClick={() => location.reload()}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="loading" role="status" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="loading-bar" />
    </div>
  );
}

/* ---------------- Auto-mount Summary ---------------- */

createRoot(document.body.appendChild(document.createElement('div'))).render(<Summary />);