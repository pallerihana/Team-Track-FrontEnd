import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './more.css';

async function api(url, method = 'GET', body) {
  const res = await fetch('/api' + url, {
    method,
    body: body && JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionStorage.token || ''}`,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data;
}

/* ---------------- Study / Notes ---------------- */

function Study({ tl, memberId }) {
  const [list, setList] = useState();
  const [only, setOnly] = useState(false);
  const [subject, setSubject] = useState('');
  const [level, setLevel] = useState('');
  const [text, setText] = useState({});
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const load = async () => {
    try {
      setLoading(true);
      setList(await api(`/study${tl ? `?memberId=${memberId}` : ''}`));
      setMsg('');
    } catch (e) {
      setMsg(e.message);
    } finally {
      setLoading(false);
    }
  };

  const act = async (fn, id) => {
    try {
      if (id) setBusyId(id);
      await fn();
      await load();
    } catch (e) {
      setMsg(e.message);
    } finally {
      if (id) setBusyId(null);
    }
  };

  if (!list) {
    return (
      <div className="study-empty">
        <button className="primary" onClick={load} disabled={loading}>
          {loading ? 'Loading…' : 'Show questions'}
        </button>
        {msg && <p className="note error">{msg}</p>}
      </div>
    );
  }

  const shown = list.filter(
    (q) =>
      (!only || q.revision) &&
      (!subject || q.subject === subject) &&
      (!level || q.level === level)
  );

  const revisionCount = list.filter((q) => q.revision).length;
  const subjects = [...new Set(list.map((q) => q.subject))];

  return (
    <div className="study">
      <div className="tools study-tools">
        <span className="revision-pill">
          📝 Revision queue: <b>{revisionCount}</b>
        </span>

        <label className="check">
          <input
            type="checkbox"
            checked={only}
            onChange={(e) => setOnly(e.target.checked)}
          />
          <span>Revision queue only</span>
        </label>

        <select value={subject} onChange={(e) => setSubject(e.target.value)}>
          <option value="">All subjects</option>
          {subjects.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>

        <select value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">All levels</option>
          <option>EASY</option>
          <option>MEDIUM</option>
          <option>HARD</option>
        </select>

        <button className="soft" onClick={load} disabled={loading}>
          {loading ? 'Refreshing…' : '↻ Refresh'}
        </button>
      </div>

      {msg && <p className="note error" role="alert">⚠ {msg}</p>}

      {shown.length === 0 && (
        <div className="study-empty-state">
          <span aria-hidden="true">🗂️</span>
          <p>No questions match your filters.</p>
        </div>
      )}

      <div className="study-list">
        {shown.map((q) => {
          const isBusy = busyId === q._id;
          return (
            <details key={q._id} className="question-card">
              <summary>
                <span className="q-title">{q.title}</span>
                <small className="q-meta">
                  {q.subject} / {q.concept}
                </small>
                <span className="q-badges">
                  {q.revision && <span className="chip In">Needs revision</span>}
                  <small className="q-notes">
                    💬 {q.notes.length} note{q.notes.length === 1 ? '' : 's'}
                  </small>
                </span>
              </summary>

              <div className="body">
                {!tl && q.completed && (
                  <button
                    className="soft full-width"
                    disabled={isBusy}
                    onClick={() =>
                      act(
                        () =>
                          api(`/study/${q._id}/revision`, 'PUT', {
                            flag: !q.revision,
                          }),
                        q._id
                      )
                    }
                  >
                    {isBusy
                      ? 'Saving…'
                      : q.revision
                      ? 'Remove revision flag'
                      : 'Needs revision'}
                  </button>
                )}

                {q.notes.length === 0 && (
                  <p className="muted no-notes">No notes yet — be the first to add one.</p>
                )}

                <ul className="notes-list">
                  {q.notes.map((n) => (
                    <li key={n._id} className="note-item">
                      <div className="note-head">
                        <b>{n.authorName}</b>
                        <small>{new Date(n.createdAt).toLocaleString()}</small>
                      </div>
                      <p className="note-text">{n.text}</p>
                      <button
                        type="button"
                        className="soft small"
                        onClick={() => {
                          const t = prompt('Edit note', n.text);
                          if (t?.trim())
                            act(() => api(`/notes/${n._id}`, 'PUT', { text: t }), q._id);
                        }}
                      >
                        Edit
                      </button>
                    </li>
                  ))}
                </ul>

                <form
                  className="note-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(async () => {
                      await api(`/study/${q._id}/notes`, 'POST', {
                        text: text[q._id],
                        memberId,
                      });
                      setText({ ...text, [q._id]: '' });
                    }, q._id);
                  }}
                >
                  <input
                    required
                    maxLength="500"
                    placeholder={tl ? 'Reply…' : 'Add a note…'}
                    value={text[q._id] || ''}
                    onChange={(e) => setText({ ...text, [q._id]: e.target.value })}
                  />
                  <button disabled={isBusy}>Post</button>
                </form>
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- Bulk actions ---------------- */

function Bulk({ members, reload }) {
  const url = new URLSearchParams(location.search);
  const [picked, setPicked] = useState([]);
  const [q, setQ] = useState(url.get('q') || '');
  const [filter, setFilter] = useState(url.get('filter') || '');
  const [key, setKey] = useState(url.get('sort') || 'name');
  const [dir, setDir] = useState(Number(url.get('dir')) || 1);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    history.replaceState(
      null,
      '',
      `?${new URLSearchParams({ tools: 1, q, filter, sort: key, dir })}`
    );
  }, [q, filter, key, dir]);

  const tests = {
    active: (m) => m.isActive,
    inactive: (m) => !m.isActive,
    overdue: (m) => m.overdue > 0,
    completed: (m) => m.pct === 100,
  };

  const shown = members
    .filter(
      (m) =>
        `${m.name} ${m.email} ${m.employeeId}`
          .toLowerCase()
          .includes(q.toLowerCase()) &&
        (!filter || tests[filter](m))
    )
    .sort(
      (a, b) =>
        dir *
        String(a[key] ?? 0).localeCompare(String(b[key] ?? 0), undefined, {
          numeric: true,
        })
    );

  const chosen = shown.filter((m) => picked.includes(m._id));
  const allChecked = shown.length > 0 && chosen.length === shown.length;
  const someChecked = chosen.length > 0 && !allChecked;

  const run = async (action) => {
    if (
      action === 'delete'
        ? prompt(`Type DELETE to remove ${chosen.length} members and their progress`) !==
          'DELETE'
        : !confirm(`${action} ${chosen.length} members?`)
    )
      return;
    try {
      setBusy(action);
      const r = await api('/members/bulk', 'POST', {
        ids: chosen.map((m) => m._id),
        action,
      });
      setMsg(`${r.succeeded} succeeded, ${r.failed} failed`);
      setPicked([]);
      await reload();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(null);
    }
  };

  const exportCsv = () => {
    const cell = (v) =>
      `"${String(v).replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`;
    const rows = [
      ['Employee ID', 'Name', 'Email', 'Done', 'Pending', 'Progress %'],
      ...chosen.map((m) => [
        m.employeeId,
        m.name,
        m.email,
        m.done,
        m.pending,
        m.pct,
      ]),
    ];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n')])
    );
    a.download = 'selected-members.csv';
    a.click();
  };

  const cols = [
    ['name', 'Name'],
    ['employeeId', 'Employee ID'],
    ['done', 'Done'],
    ['pending', 'Pending'],
    ['pct', 'Progress %'],
    ['overdue', 'Overdue'],
  ];

  return (
    <div className="bulk">
      <div className="tools bulk-tools">
        <input
          type="search"
          placeholder="Search name, email or ID"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />

        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All members</option>
          {Object.keys(tests).map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>

        <label className="check">
          <input
            type="checkbox"
            checked={filter === 'inactive'}
            onChange={(e) => setFilter(e.target.checked ? 'inactive' : '')}
          />
          <span>Show inactive only</span>
        </label>

        <span className="selected-count">
          <b>{chosen.length}</b> selected
        </span>

        <div className="bulk-actions">
          {['activate', 'deactivate', 'delete'].map((a) => (
            <button
              key={a}
              className={a === 'delete' ? 'danger' : 'soft'}
              disabled={!chosen.length || busy}
              onClick={() => run(a)}
            >
              {busy === a ? `${a}…` : a}
            </button>
          ))}
          <button className="soft" disabled={!chosen.length} onClick={exportCsv}>
            ⬇ Export CSV
          </button>
        </div>
      </div>

      {msg && <p className="note" role="status">{msg}</p>}

      <div className="table-wrapper">
        <table className="members-table">
          <thead>
            <tr>
              <th className="check-col">
                <input
                  type="checkbox"
                  aria-label="Select all"
                  checked={allChecked}
                  ref={(el) => {
                    if (el) el.indeterminate = someChecked;
                  }}
                  onChange={(e) =>
                    setPicked(e.target.checked ? shown.map((m) => m._id) : [])
                  }
                />
              </th>
              {cols.map(([k, label]) => (
                <th key={k}>
                  <button
                    className="sort-btn"
                    onClick={() => {
                      setDir(k === key ? -dir : 1);
                      setKey(k);
                    }}
                  >
                    {label}
                    {k === key && (
                      <span aria-hidden="true">{dir > 0 ? ' ↑' : ' ↓'}</span>
                    )}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={cols.length + 1} className="empty-row">
                  No members match your filters.
                </td>
              </tr>
            )}
            {shown.map((m) => {
              const active = picked.includes(m._id);
              return (
                <tr key={m._id} className={active ? 'selected' : ''}>
                  <td className="check-col">
                    <input
                      type="checkbox"
                      aria-label={m.name}
                      checked={active}
                      onChange={(e) =>
                        setPicked(
                          e.target.checked
                            ? [...picked, m._id]
                            : picked.filter((i) => i !== m._id)
                        )
                      }
                    />
                  </td>
                  {cols.map(([k]) => (
                    <td key={k}>{m[k] ?? 0}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------------- Root ---------------- */

function More() {
  const [me, setMe] = useState();
  const [members, setMembers] = useState([]);
  const [who, setWho] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = async () => setMembers(await api('/members'));

  const open = async () => {
    try {
      setLoading(true);
      setError('');
      const user = await api('/auth/me');
      if (user.role === 'TL') await load();
      setMe(user);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (sessionStorage.token && new URLSearchParams(location.search).has('tools'))
      open();
  }, []);

  const close = () => {
    setMe();
    history.replaceState(null, '', location.pathname);
  };

  if (!me) {
    return (
      <button
        className="more-btn"
        onClick={open}
        disabled={loading}
        aria-label="Open tools"
      >
        {loading ? '…' : error ? '⚠ Retry' : '🛠 Tools'}
      </button>
    );
  }

  return (
    <div className="more" role="dialog" aria-modal="true">
      <div className="more-shell">
        <header className="more-header">
          <div>
            <h2>{me.role === 'TL' ? 'Team tools' : 'Study tools'}</h2>
            <p className="muted">
              {me.role === 'TL'
                ? 'Bulk member actions and per-member notes'
                : 'Your notes and revision queue'}
            </p>
          </div>
          <button onClick={close} aria-label="Close tools">
            ✕ Close
          </button>
        </header>

        {error && (
          <div className="note error" role="alert">
            ⚠ {error}
          </div>
        )}

        {me.role === 'TL' ? (
          <>
            <section className="tool-section">
              <h3>Bulk member actions</h3>
              <Bulk members={members} reload={load} />
            </section>

            <section className="tool-section">
              <h3>Member notes &amp; revision</h3>
              <select
                className="member-picker"
                value={who}
                onChange={(e) => setWho(e.target.value)}
              >
                <option value="">Select a member…</option>
                {members.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.name}
                  </option>
                ))}
              </select>
              {who && <Study key={who} tl memberId={who} />}
            </section>
          </>
        ) : (
          <section className="tool-section">
            <h3>Notes &amp; revision queue</h3>
            <Study />
          </section>
        )}
      </div>
    </div>
  );
}

createRoot(document.body.appendChild(document.createElement('div'))).render(<More />);