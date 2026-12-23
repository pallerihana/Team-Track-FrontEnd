import { useState } from 'react';
import { createPortal } from 'react-dom';

/* ---------------- Due chip ---------------- */

export const Due = ({ d }) => {
  if (!d) return null;
  if (d.state === 'completed')
    return <span className="chip Completed">✓ Completed</span>;
  if (!d.due) return null;

  const overdue = d.state === 'overdue';
  const days = Math.abs(d.days);

  return (
    <span className={`chip due ${overdue ? 'overdue' : 'upcoming'}`}>
      {overdue
        ? `⏰ ${days} day${days === 1 ? '' : 's'} overdue`
        : `📅 ${days} day${days === 1 ? '' : 's'} left`}
    </span>
  );
};

/* ---------------- CSV parsing ---------------- */

const HEAD = ['subject', 'concept', 'difficulty', 'title', 'resource', 'number'];

function parse(text) {
  const sep = text.split('\n')[0].includes('\t') ? '\t' : ',';
  const rows = [[]];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === sep || c === '\n') {
      rows.at(-1).push(cell.trim());
      cell = '';
      if (c === '\n') rows.push([]);
    } else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell.trim());

  return rows
    .filter(
      (r) =>
        r.some(Boolean) &&
        r[0].replace('\ufeff', '').toLowerCase() !== 'subject'
    )
    .map((r) => Object.fromEntries(HEAD.map((k, i) => [k, r[i] || ''])));
}

/* ---------------- Bulk import ---------------- */

export function BulkImport({ api, run, onDone }) {
  const [text, setText] = useState('');
  const [create, setCreate] = useState(false);
  const [result, setResult] = useState();
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [fileName, setFileName] = useState('');

  const rows = text ? parse(text) : [];
  const bad = rows.flatMap((r, i) => (HEAD.some((k) => !r[k]) ? [i + 1] : []));
  const canSubmit = !busy && rows.length > 0 && bad.length === 0;

  const read = (file) =>
    file &&
    run(async () => {
      if (!file.name.toLowerCase().endsWith('.csv') || file.size > 1e6)
        throw new Error('Choose a CSV file under 1 MB');
      setText(await file.text());
      setFileName(file.name);
      setResult();
    });

  const submit = async () => {
    if (!confirm(`Import ${rows.length} rows?`)) return;
    setBusy(true);
    await run(async () => {
      setResult(
        await api('/questions/bulk', 'POST', {
          rows,
          createMissing: create,
        })
      );
      await onDone();
    });
    setBusy(false);
  };

  return (
    <details
      className="import-panel"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        read(e.dataTransfer.files[0]);
      }}
    >
      <summary>
        <span className="summary-icon" aria-hidden="true">📥</span>
        <b>Bulk import questions</b>
      </summary>

      <div className="import-body">
        <div
          className={`dropzone ${dragOver ? 'dragover' : ''}`}
          aria-label="Drop a CSV file here or choose one"
        >
          <span className="dropzone-icon" aria-hidden="true">📄</span>
          <p>
            {fileName ? (
              <>
                Loaded: <b>{fileName}</b>
              </>
            ) : (
              <>Drop a CSV here, or choose a file</>
            )}
          </p>
          <div className="dropzone-actions">
            <label className="file-picker">
              <input
                type="file"
                accept=".csv"
                onChange={(e) => read(e.target.files[0])}
              />
              <span>Choose file</span>
            </label>
            <a
              className="soft-button"
              download="template.csv"
              href={`data:text/csv,${encodeURIComponent(
                HEAD.join(',') +
                  '\nJava,Arrays,EASY,Find Maximum Element,LeetCode,1'
              )}`}
            >
              ⬇ Download template
            </a>
          </div>
        </div>

        <label className="field-label">
          <span>Or paste rows (CSV or Excel)</span>
          <textarea
            rows="6"
            placeholder="subject,concept,difficulty,title,resource,number"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setFileName('');
              setResult();
            }}
          />
        </label>

        <label className="check">
          <input
            type="checkbox"
            checked={create}
            onChange={(e) => setCreate(e.target.checked)}
          />
          <span>Create missing subjects and concepts</span>
        </label>

        {rows.length > 0 && (
          <div className="import-preview">
            <div className="preview-head">
              <span>
                <b>{rows.length}</b> row{rows.length === 1 ? '' : 's'}
              </span>
              {bad.length > 0 ? (
                <span className="bad-rows">
                  ⚠ Missing values in row{bad.length === 1 ? '' : 's'}{' '}
                  {bad.join(', ')}
                </span>
              ) : (
                <span className="muted">
                  Preview of the first {Math.min(10, rows.length)}
                </span>
              )}
            </div>

            <div className="table-wrapper">
              <table className="preview-table">
                <thead>
                  <tr>
                    {HEAD.map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 10).map((r, i) => (
                    <tr key={i}>
                      {HEAD.map((k) => (
                        <td
                          key={k}
                          className={!r[k] ? 'cell-missing' : ''}
                        >
                          {r[k] || '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="import-actions">
          <button className="primary" disabled={!canSubmit} onClick={submit}>
            {busy ? 'Importing…' : `Import ${rows.length || ''} row${rows.length === 1 ? '' : 's'}`}
          </button>
        </div>

        {result && (
          <div className="import-result" role="status">
            <div className="result-grid">
              <div className="result-stat">
                <span>Total</span>
                <b>{result.total}</b>
              </div>
              <div className="result-stat success">
                <span>Created</span>
                <b>{result.created}</b>
              </div>
              <div className="result-stat">
                <span>Updated</span>
                <b>{result.updated}</b>
              </div>
              <div className="result-stat">
                <span>Skipped</span>
                <b>{result.skipped}</b>
              </div>
              <div className="result-stat danger">
                <span>Failed</span>
                <b>{result.failed}</b>
              </div>
            </div>
            {result.errors.length > 0 && (
              <ul className="result-errors">
                {result.errors.map((e, i) => (
                  <li key={i}>⚠ {e}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </details>
  );
}

/* ---------------- Subject tools ---------------- */

export function SubjectTools({ api, run, subjects, Tree }) {
  const [open, setOpen] = useState();
  const [members, setMembers] = useState([]);
  const [list, setList] = useState([]);
  const [picked, setPicked] = useState([]);
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');

  const load = async (s) => {
    setMembers(await api('/members'));
    setList(await api(`/subjects/${s._id}/assignments`));
    setPicked([]);
  };

  const show = (s, mode) =>
    run(async () => {
      if (mode === 'assign') await load(s);
      setDate('');
      setSearch('');
      setOpen({ s, mode });
    });

  const act = (fn) =>
    run(async () => {
      setBusy(true);
      try {
        await fn();
        await load(open.s);
      } finally {
        setBusy(false);
      }
    }, 'Saved');

  const close = () => setOpen();

  const visibleMembers = members.filter((m) =>
    `${m.name} ${m.employeeId}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="panel subject-tools">
      <div className="subject-list">
        {subjects.map((s) => (
          <div className="subject-row" key={s._id}>
            <b className="subject-name">{s.name}</b>
            <div className="subject-actions">
              <button
                className="soft"
                onClick={() => show(s, 'preview')}
              >
                👁 Preview
              </button>
              <button
                className="primary"
                onClick={() => show(s, 'assign')}
              >
                👥 Assign
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Portal the modal to document.body so it always floats on top */}
      {open &&
        createPortal(
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.target === e.currentTarget && close()}
          >
            <div className="modal-card">
              <header className="modal-header">
                <h3>{open.s.name}</h3>
                <button onClick={close} aria-label="Close">
                  ✕
                </button>
              </header>

              {open.mode === 'preview' ? (
                <Tree tree={[open.s]} />
              ) : (
                <div className="assign-body">
                  <div className="tools">
                    <input
                      type="search"
                      placeholder="Search members…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    <span className="selected-count">
                      <b>{picked.length}</b> selected
                    </span>
                  </div>

                  <ul className="member-list">
                    {visibleMembers.length === 0 && (
                      <li className="empty-row">No members match your search.</li>
                    )}
                    {visibleMembers.map((m) => {
                      const a = list.find((x) => x.memberId === m._id);
                      const isPicked = picked.includes(m._id);
                      return (
                        <li
                          key={m._id}
                          className={`member-row ${isPicked ? 'picked' : ''}`}
                        >
                          <label className="member-check">
                            <input
                              type="checkbox"
                              checked={isPicked}
                              onChange={(e) =>
                                setPicked(
                                  e.target.checked
                                    ? [...picked, m._id]
                                    : picked.filter((i) => i !== m._id)
                                )
                              }
                            />
                            <div className="member-info">
                              <strong>{m.name}</strong>
                              <small>{m.employeeId}</small>
                            </div>
                          </label>

                          {a && (
                            <div className="member-assigned">
                              <span className="chip assigned">
                                Assigned
                                {a.dueDate && ` · due ${a.dueDate}`}
                              </span>
                              <button
                                className="soft danger small"
                                disabled={busy}
                                onClick={() =>
                                  confirm(`Remove ${m.name}?`) &&
                                  act(() =>
                                    api(
                                      `/subjects/${open.s._id}/assign/${m._id}`,
                                      'DELETE'
                                    )
                                  )
                                }
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>

                  <footer className="assign-footer">
                    <label className="date-label">
                      <span>Due date</span>
                      <input
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                      />
                    </label>
                    <button
                      className="primary"
                      disabled={!picked.length || busy}
                      onClick={() =>
                        act(() =>
                          api(`/subjects/${open.s._id}/assign`, 'POST', {
                            memberIds: picked,
                            ...(date && { dueDate: date }),
                          })
                        )
                      }
                    >
                      {busy
                        ? 'Saving…'
                        : `Assign${picked.length ? ` ${picked.length}` : ''}${
                            date ? ' with deadline' : ''
                          }`}
                    </button>
                  </footer>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}