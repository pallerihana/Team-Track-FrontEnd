import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './pulse.css';

async function api(url, method = 'GET', body) {
  const res = await fetch('/api' + url, {
    method,
    body: body && JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionStorage.token || ''}`,
    },
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'Request failed');
  return res.json();
}

function go(item) {
  const page =
    item.type === 'Member'
      ? 'Members'
      : document.querySelector('nav button[title="Learning"]')
      ? 'Learning'
      : 'Subjects and questions';
  document.querySelector(`nav button[title="${page}"]`)?.click();
  setTimeout(() => {
    if (item.type === 'Member') {
      const input = document.querySelector('input[type=search]');
      if (!input) return;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(
        input,
        item.label
      );
      input.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      let el = [...document.querySelectorAll('main b, main span')].find(
        (x) => x.textContent === item.label
      );
      for (let p = el?.closest('details'); p; p = p.parentElement.closest('details'))
        p.open = true;
      el?.scrollIntoView({ block: 'center' });
    }
  }, 700);
}

const Mark = ({ text, q }) => {
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  return i < 0 ? (
    text
  ) : (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
};

/* ---------------- Search ---------------- */

function Search({ close }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState([]);
  const [at, setAt] = useState(0);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!q) {
      setItems([]);
      setMsg('');
      return;
    }
    setMsg('Searching…');
    const t = setTimeout(async () => {
      try {
        const r = await api(`/search?q=${encodeURIComponent(q)}`);
        setItems(r);
        setAt(0);
        setMsg(r.length ? '' : 'No matches');
      } catch (e) {
        setMsg(e.message);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const pick = (i) => {
    if (i) {
      close();
      go(i);
    }
  };

  const key = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % (items.length || 1));
    }
    if (e.key === 'Enter') pick(items[at]);
  };

  const addSubject = () => {
    close();
    document.querySelector('nav button[title="Subjects and questions"]')?.click();
    setTimeout(() => document.querySelector('main form input')?.focus(), 700);
  };

  const exportReport = async () => {
    setExporting(true);
    try {
      const res = await fetch('/api/reports/team/excel', {
        headers: { Authorization: `Bearer ${sessionStorage.token}` },
      });
      if (!res.ok) return setMsg('Only the team lead can export');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(await res.blob());
      a.download = 'team-report.xlsx';
      a.click();
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="search-view">
      <div className="search-bar">
        <span className="search-icon" aria-hidden="true">🔍</span>
        <input
          autoFocus
          placeholder="Search members, subjects, concepts, questions"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={key}
          aria-label="Search"
        />
        {q && (
          <button
            className="icon-btn"
            aria-label="Clear search"
            onClick={() => setQ('')}
          >
            ✕
          </button>
        )}
      </div>

      <div className="search-actions">
        <button className="soft" onClick={addSubject}>
          ＋ Add subject
        </button>
        <button className="soft" onClick={exportReport} disabled={exporting}>
          {exporting ? 'Exporting…' : '⬇ Export team report'}
        </button>
      </div>

      {msg && <p className="search-msg">{msg}</p>}

      {items.length > 0 && (
        <ul className="results" role="listbox">
          {items.map((i, n) => (
            <li key={n}>
              <button
                className={`result ${n === at ? 'active' : ''}`}
                onClick={() => pick(i)}
                onMouseEnter={() => setAt(n)}
                role="option"
                aria-selected={n === at}
              >
                <span className={`result-type type-${i.type.toLowerCase()}`}>
                  {i.type}
                </span>
                <span className="result-label">
                  <Mark text={i.label} q={q} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------------- Pulse ---------------- */

function Pulse() {
  const [open, setOpen] = useState();
  const [notes, setNotes] = useState({ unread: 0, items: [] });
  const [me, setMe] = useState();
  const [error, setError] = useState('');
  const [board, setBoard] = useState([]);
  const [period, setPeriod] = useState('overall');
  const [who, setWho] = useState('');
  const [page, setPage] = useState(1);
  const [log, setLog] = useState([]);
  const [loading, setLoading] = useState(false);
  const [marking, setMarking] = useState(false);

  const safe = async (fn) => {
    try {
      await fn();
      setError('');
    } catch (e) {
      setError(e.message);
    }
  };

  const poll = () =>
    sessionStorage.token && safe(async () => setNotes(await api('/notifications')));

  useEffect(() => {
    poll();
    const t = setInterval(poll, 30000);
    const key = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && sessionStorage.token) {
        e.preventDefault();
        setOpen('search');
      }
      if (e.key === 'Escape') setOpen();
    };
    addEventListener('keydown', key);
    return () => {
      clearInterval(t);
      removeEventListener('keydown', key);
    };
  }, []);

  useEffect(() => {
    if (open === 'panel')
      safe(async () => {
        setLoading(true);
        try {
          const u = await api('/auth/me');
          setMe(u);
          if (u.role === 'TL') setBoard(await api(`/leaderboard?period=${period}`));
        } finally {
          setLoading(false);
        }
      });
  }, [open, period]);

  useEffect(() => {
    if (open === 'panel' && me && (me.role !== 'TL' || who))
      safe(async () => setLog(await api(`/activity?memberId=${who}&page=${page}`)));
    else setLog([]);
  }, [open, me, who, page]);

  const read = (id) =>
    safe(async () => {
      await api('/notifications/read', 'PATCH', { id });
      await poll();
    });

  const markAll = async () => {
    setMarking(true);
    try {
      await read();
    } finally {
      setMarking(false);
    }
  };

  const openPanel = () => {
    setOpen('panel');
    poll();
  };

  const close = () => setOpen();

  return (
    <>
      <button
        className="pulse-btn"
        onClick={openPanel}
        aria-label={`Open notifications${notes.unread ? `, ${notes.unread} unread` : ''}`}
      >
        <span className="pulse-icon" aria-hidden="true">🔔</span>
        {notes.unread > 0 && (
          <span className="pulse-badge" aria-hidden="true">
            {notes.unread > 99 ? '99+' : notes.unread}
          </span>
        )}
      </button>

      {open && (
        <div
          className="pop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && close()}
        >
          <div className="pop-card">
            <header className="pop-header">
              <h3>{open === 'search' ? 'Search' : 'Activity'}</h3>
              <div className="pop-header-actions">
                {open === 'panel' && (
                  <button
                    className="soft"
                    onClick={() => setOpen('search')}
                    title="Search (Ctrl+K)"
                  >
                    🔍 Search
                    <kbd>Ctrl K</kbd>
                  </button>
                )}
                <button className="icon-btn" onClick={close} aria-label="Close">
                  ✕
                </button>
              </div>
            </header>

            {open === 'search' ? (
              <Search close={close} />
            ) : (
              <div className="panel-body">
                {error && (
                  <div className="note error" role="alert">
                    ⚠ {error}
                  </div>
                )}

                <section className="pop-section">
                  <div className="section-head">
                    <h4>Notifications</h4>
                    {notes.items.length > 0 && (
                      <button
                        className="soft small"
                        onClick={markAll}
                        disabled={marking}
                      >
                        {marking ? 'Marking…' : 'Mark all read'}
                      </button>
                    )}
                  </div>

                  {notes.items.length === 0 ? (
                    <div className="empty-state">
                      <span aria-hidden="true">🔕</span>
                      <p>No notifications yet.</p>
                    </div>
                  ) : (
                    <ul className="notif-list">
                      {notes.items.map((n) => (
                        <li
                          key={n._id}
                          className={`notif-row ${n.read ? 'read' : 'unread'}`}
                          onClick={() => read(n._id)}
                        >
                          <span className="notif-dot" aria-hidden="true" />
                          <div className="notif-body">
                            <p className="notif-text">{n.text}</p>
                            <small className="notif-time">
                              {new Date(n.createdAt).toLocaleString()}
                            </small>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {me?.role === 'TL' && (
                  <section className="pop-section">
                    <div className="section-head">
                      <h4>Leaderboard</h4>
                      <select
                        value={period}
                        onChange={(e) => setPeriod(e.target.value)}
                        aria-label="Leaderboard period"
                      >
                        {['daily', 'weekly', 'monthly', 'overall'].map((p) => (
                          <option key={p}>{p}</option>
                        ))}
                      </select>
                    </div>

                    {loading && board.length === 0 ? (
                      <div className="skeleton-list">
                        <div className="skeleton-row" />
                        <div className="skeleton-row" />
                        <div className="skeleton-row" />
                      </div>
                    ) : (
                      <ol className="leader-list">
                        {board.map((m, i) => (
                          <li key={m._id} className="leader-row">
                            <span className={`leader-rank rank-${i + 1}`}>
                              {i + 1}
                            </span>
                            <span className="leader-name">{m.name}</span>
                            <span className="leader-stats">
                              <span className="stat">
                                <b>{m.done}</b> completed
                              </span>
                              <span className="stat streak">
                                🔥 {m.current}-day
                              </span>
                              <span className="stat muted">
                                longest {m.longest}
                              </span>
                            </span>
                          </li>
                        ))}
                      </ol>
                    )}

                    <div className="section-head" style={{ marginTop: 16 }}>
                      <h4>Activity timeline</h4>
                      <select
                        value={who}
                        onChange={(e) => {
                          setWho(e.target.value);
                          setPage(1);
                        }}
                        aria-label="Select member"
                      >
                        <option value="">Select member</option>
                        {board.map((m) => (
                          <option key={m._id} value={m._id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </section>
                )}

                {me?.role === 'MEMBER' && (
                  <section className="pop-section">
                    <div className="section-head">
                      <h4>My activity</h4>
                    </div>
                  </section>
                )}

                {log.length > 0 && (
                  <ul className="activity-list">
                    {log.map((a) => (
                      <li key={a._id} className="activity-row">
                        <span className="activity-dot" aria-hidden="true" />
                        <div>
                          <p className="activity-text">{a.text}</p>
                          <small className="activity-time">
                            {new Date(a.createdAt).toLocaleString()}
                          </small>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {(log.length > 0 || page > 1) && (
                  <div className="pager">
                    <button
                      className="soft"
                      disabled={page === 1}
                      onClick={() => setPage(page - 1)}
                    >
                      ← Newer
                    </button>
                    <span className="pager-info">Page {page}</span>
                    <button
                      className="soft"
                      disabled={log.length < 20}
                      onClick={() => setPage(page + 1)}
                    >
                      Older →
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

createRoot(document.body.appendChild(document.createElement('div'))).render(<Pulse />);