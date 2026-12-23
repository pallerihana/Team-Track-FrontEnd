import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import './tools.css';
import './extras.jsx';
import './more.jsx';
import './pulse.jsx';
import './charts.jsx';
import { RevisionCard, Loading } from './extra.jsx';
import { BulkImport, SubjectTools, Due } from './phase1.jsx';
import Dashboard from './dashboard.jsx';
import {
  api,
  run,
  useData,
  qFields,
  remove,
  rename,
  status,
  download,
  setNotify,
} from './helpers.js';

/* ---------------- Progress bar ---------------- */
const Bar = ({ s }) => {
  const pct = s?.total ? s.pct : 0;
  const tone = pct === 100 ? 'done' : pct >= 60 ? 'good' : pct >= 30 ? 'mid' : 'low';
  return (
    <span className="bar-wrap">
      <span className={`bar-track tone-${tone}`}>
        <i style={{ width: `${pct}%` }} />
      </span>
      <span className="bar-label">
        {s?.total ? `${pct}%` : '—'}
        {s?.total > 0 && (
          <small>
            {s.done}/{s.total}
          </small>
        )}
      </span>
    </span>
  );
};

/* ---------------- Generic form ---------------- */
function Form({ fields, label, initial = {}, onSave }) {
  const [v, set] = useState(initial);
  return (
    <form
      className="form-card"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await run(() => onSave(v), 'Saved')) set(initial);
      }}
    >
      {fields.map(([key, text, options, type]) =>
        options ? (
          <select
            key={key}
            aria-label={text}
            required
            value={v[key] || ''}
            onChange={(e) => set({ ...v, [key]: e.target.value })}
          >
            <option value="">{text}</option>
            {options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        ) : (
          <input
            key={key}
            aria-label={text}
            placeholder={text}
            type={type || 'text'}
            required={key !== 'description'}
            value={v[key] || ''}
            onChange={(e) => set({ ...v, [key]: e.target.value })}
          />
        )
      )}
      <button>{label}</button>
    </form>
  );
}

/* ---------------- Tree ---------------- */
function Tree({ tree, onCheck, edit }) {
  if (!tree.length)
    return (
      <div className="empty-state">
        <span aria-hidden="true">🗂️</span>
        <p>No subjects yet.</p>
      </div>
    );

  const tools = (url, name) =>
    edit && (
      <span className="row tree-tools">
        <button className="soft sm" onClick={() => rename(url, name, edit)}>
          ✏️ Rename
        </button>
        <button className="soft sm danger" onClick={() => remove(url, name, edit)}>
          🗑 Delete
        </button>
      </span>
    );

  const add = async (url, data) => {
    await api(url, 'POST', data);
    await edit();
  };

  return (
    <div className="tree">
      {tree.map((s) => (
        <details key={s._id} className="tree-subject">
          <summary>
            <span className="tree-title">
              <b>{s.name}</b>
              <Bar s={s.stats} />
              <Due d={s.deadline} />
            </span>
          </summary>

          {s.description && <p className="tree-desc">{s.description}</p>}
          {tools(`/subjects/${s._id}`, s.name)}

          {edit && (
            <Form
              label="＋ Add concept"
              fields={[['name', 'Concept name']]}
              onSave={(v) => add('/concepts', { ...v, subjectId: s._id })}
            />
          )}

          <div className="tree-children">
            {s.concepts.map((c) => (
              <details key={c._id} className="tree-concept">
                <summary>
                  <span className="tree-title">
                    <span className="tree-node">{c.name}</span>
                    <Bar s={c.stats} />
                  </span>
                </summary>

                {tools(`/concepts/${c._id}`, c.name)}

                {c.levels.map((l) => (
                  <section key={l.level} className="tree-level">
                    <h4 className={`level-head ${l.level}`}>
                      <span className={`level-dot ${l.level}`} aria-hidden="true" />
                      {l.level[0] + l.level.slice(1).toLowerCase()}
                      <Bar s={l.stats} />
                    </h4>

                    {l.questions.map((q) => (
                      <div className="question-row" key={q._id}>
                        {edit ? (
                          <span className="q-title">{q.title}</span>
                        ) : (
                          <label className="q-check">
                            <input
                              type="checkbox"
                              checked={q.completed}
                              disabled={!onCheck}
                              onChange={(e) => onCheck(q._id, e.target.checked)}
                            />
                            <span>{q.title}</span>
                          </label>
                        )}

                        <small className="q-meta">
                          {q.resourceName} #{q.questionNumber}
                        </small>

                        {edit && (
                          <>
                            <details className="q-edit">
                              <summary>Edit</summary>
                              <Form
                                label="Save question"
                                fields={qFields}
                                initial={q}
                                onSave={async (v) => {
                                  await api(`/questions/${q._id}`, 'PUT', v);
                                  await edit();
                                }}
                              />
                            </details>
                            <button
                              className="soft sm danger"
                              onClick={() => remove(`/questions/${q._id}`, q.title, edit)}
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    ))}

                    {edit && (
                      <Form
                        label="＋ Add question"
                        fields={qFields}
                        onSave={(v) =>
                          add('/questions', {
                            ...v,
                            conceptId: c._id,
                            difficulty: l.level,
                          })
                        }
                      />
                    )}
                  </section>
                ))}
              </details>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}

/* ---------------- Learn ---------------- */
function Learn({ user }) {
  const [data, load] = useData('/progress/my-progress', 30000);
  if (!data) return <Loading />;

  const check = (id, completed) =>
    run(async () => {
      await api(`/progress/${id}`, 'PATCH', { completed });
      await load();
    });

  const pending = data.overall.total - data.overall.done;

  return (
    <>
      <header className="page-head">
        <div>
          <h2>Welcome, {user.name} 👋</h2>
          <p className="muted">Employee ID {user.employeeId}</p>
        </div>
      </header>

      <div className="cards-row">
        <div className="stat-card accent-teal">
          <span className="stat-label">Overall progress</span>
          <strong className="stat-value">{data.overall.pct}%</strong>
          <span className="stat-sub">
            {data.overall.done}/{data.overall.total} completed
          </span>
        </div>
        <div className="stat-card accent-amber">
          <span className="stat-label">Pending</span>
          <strong className="stat-value">{pending}</strong>
          <span className="stat-sub">questions to go</span>
        </div>
        <RevisionCard />
      </div>

      <h3 className="section-title">Your subjects</h3>
      <Tree tree={data.tree} onCheck={check} />
    </>
  );
}

/* ---------------- Content ---------------- */
function Content() {
  const [data, load] = useData('/content');
  if (!data) return <Loading />;

  return (
    <>
      <header className="page-head">
        <div>
          <h2>Subjects &amp; questions</h2>
          <p className="muted">Manage your curriculum, bulk import, and assignments</p>
        </div>
      </header>

      <div className="panel">
        <h3>Add a subject</h3>
        <Form
          label="＋ Add subject"
          fields={[
            ['name', 'Subject name'],
            ['description', 'Description (optional)'],
          ]}
          onSave={async (v) => {
            await api('/subjects', 'POST', v);
            await load();
          }}
        />
      </div>

      <BulkImport api={api} run={run} onDone={load} />
      <SubjectTools api={api} run={run} subjects={data.tree} Tree={Tree} />

      <h3 className="section-title">Curriculum</h3>
      <Tree tree={data.tree} edit={load} />
    </>
  );
}

/* ---------------- Reports ---------------- */
const Reports = ({ base, name }) => (
  <div className="report-row">
    <span className="report-label">Download:</span>
    {[
      ['excel', 'xlsx', '📊'],
      ['pdf', 'pdf', '📄'],
      ['csv', 'csv', '📃'],
    ].map(([f, ext, icon]) => (
      <button
        key={f}
        className="soft"
        onClick={() => download(`${base}/${f}`, `${name}.${ext}`)}
      >
        {icon} {ext.toUpperCase()}
      </button>
    ))}
  </div>
);

/* ---------------- Member detail ---------------- */
function Detail({ id, back }) {
  const [data] = useData(`/progress/member/${id}`, 10000);
  if (!data) return <Loading />;

  return (
    <>
      <button className="soft" onClick={back}>
        ← Back to team
      </button>

      <header className="page-head">
        <div>
          <h2>{data.member.name}</h2>
          <p className="muted">Employee ID {data.member.employeeId}</p>
        </div>
      </header>

      <div className="cards-row">
        <div className="stat-card accent-teal">
          <span className="stat-label">Overall progress</span>
          <strong className="stat-value">{data.overall.pct}%</strong>
          <span className="stat-sub">
            {data.overall.done}/{data.overall.total} completed
          </span>
        </div>
        <div className="stat-card accent-amber">
          <span className="stat-label">Pending</span>
          <strong className="stat-value">
            {data.overall.total - data.overall.done}
          </strong>
          <span className="stat-sub">questions to go</span>
        </div>
      </div>

      <Reports
        base={`/reports/member/${id}`}
        name={`${data.member.employeeId}-report`}
      />

      <h3 className="section-title">Progress breakdown</h3>
      <Tree tree={data.tree} />
    </>
  );
}

/* ---------------- Team ---------------- */
function Team() {
  const [data, load] = useData('/progress/team', 10000);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('');
  const [order, setOrder] = useState(-1);
  const [open, setOpen] = useState();

  if (open) return <Detail id={open} back={() => setOpen()} />;
  if (!data) return <Loading />;

  const all = data.members;
  const shown = all
    .filter(
      (m) =>
        `${m.name} ${m.employeeId}`.toLowerCase().includes(q.toLowerCase()) &&
        (!filter || status(m) === filter)
    )
    .sort((a, b) => (a.pct - b.pct) * order);

  const edit = (m, body) =>
    run(async () => {
      await api(`/members/${m._id}`, 'PUT', body);
      await load();
    }, 'Saved');

  const done = all.reduce((n, m) => n + m.done, 0);
  const total = all.reduce((n, m) => n + m.total, 0);

  const stats = [
    ['Members', all.length, 'accent-blue', '👥'],
    ['Subjects', data.subjects, 'accent-teal', '📚'],
    ['Concepts', data.concepts, 'accent-purple', '🧩'],
    ['Questions', data.questions, 'accent-pink', '❓'],
    [
      'Team progress',
      `${total ? ((done / total) * 100).toFixed(1) : 0}%`,
      'accent-green',
      '📈',
    ],
    [
      'Completed',
      all.filter((m) => status(m) === 'Completed').length,
      'accent-emerald',
      '✅',
    ],
    [
      'In progress',
      all.filter((m) => status(m) === 'In progress').length,
      'accent-amber',
      '🚧',
    ],
  ];

  return (
    <>
      <header className="page-head">
        <div>
          <h2>Team progress</h2>
          <p className="muted">Monitor member activity and completion</p>
        </div>
      </header>

      <div className="stats-grid">
        {stats.map(([label, value, tone, icon]) => (
          <div className={`stat-card ${tone}`} key={label}>
            <span className="stat-icon" aria-hidden="true">
              {icon}
            </span>
            <span className="stat-label">{label}</span>
            <strong className="stat-value">{value}</strong>
          </div>
        ))}
      </div>

      <div className="panel">
        <h3>Add a member</h3>
        <Form
          label="＋ Add member"
          fields={[
            ['name', 'Employee name'],
            ['employeeId', 'Employee ID'],
            ['email', 'Email', null, 'email'],
          ]}
          onSave={async (v) => {
            await api('/members', 'POST', v);
            await load();
          }}
        />
      </div>

      <Reports base="/reports/team" name="team-report" />

      <div className="toolbar">
        <div className="search-wrap">
          <span className="search-icon" aria-hidden="true">
            🔍
          </span>
          <input
            type="search"
            placeholder="Search by name or ID…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        <select
          className="filter-select"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          <option>Not started</option>
          <option>In progress</option>
          <option>Completed</option>
        </select>

        <button className="soft" onClick={() => setOrder(-order)}>
          {order < 0 ? '↓ Highest first' : '↑ Lowest first'}
        </button>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              {[
                'Employee ID',
                'Name',
                'Subjects',
                'Done',
                'Pending',
                'Total',
                'Progress',
                'Actions',
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((m) => {
              const st = status(m);
              const cls =
                st === 'Completed'
                  ? 'done'
                  : st === 'In progress'
                  ? 'progress'
                  : 'idle';
              return (
                <tr key={m._id} className={`row-${cls}`}>
                  <td className="mono">{m.employeeId}</td>
                  <td>
                    <span className="member-name">{m.name}</span>
                    {m.overdue > 0 && (
                      <span className="chip HARD">⚠ {m.overdue} overdue</span>
                    )}
                    <span className={`status-pill ${cls}`}>{st}</span>
                  </td>
                  <td className="num">{m.subjects}</td>
                  <td className="num">{m.done}</td>
                  <td className="num">{m.pending}</td>
                  <td className="num">{m.total}</td>
                  <td>
                    <Bar s={m} />
                  </td>
                  <td className="actions-cell">
                    <button className="soft sm" onClick={() => setOpen(m._id)}>
                      👁 View
                    </button>
                    <button
                      className="soft sm"
                      onClick={() => {
                        const name = prompt('Name', m.name);
                        if (name) edit(m, { name });
                      }}
                    >
                      ✏️ Rename
                    </button>
                    <button
                      className="soft sm"
                      onClick={() => edit(m, { isActive: !m.isActive })}
                    >
                      {m.isActive ? '⏸ Deactivate' : '▶ Activate'}
                    </button>
                    <button
                      className="soft sm danger"
                      onClick={() => remove(`/members/${m._id}`, m.name, load)}
                    >
                      🗑 Delete
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!shown.length && (
        <div className="empty-state">
          <span aria-hidden="true">🔍</span>
          <p>No members match your search.</p>
        </div>
      )}
    </>
  );
}

/* ---------------- Password ---------------- */
const Password = () => (
  <>
    <header className="page-head">
      <div>
        <h2>Change password</h2>
        <p className="muted">Keep your account secure</p>
      </div>
    </header>
    <div className="panel">
      <Form
        label="Update password"
        fields={[
          ['current', 'Current password', null, 'password'],
          ['password', 'New password (8+ characters)', null, 'password'],
        ]}
        onSave={(v) => api('/auth/change-password', 'POST', v)}
      />
    </div>
  </>
);

/* ---------------- App shell ---------------- */
function App() {
  const [user, setUser] = useState();
  const [page, setPage] = useState(0);
  const [note, setNote] = useState('');

  useEffect(() => {
    setNotify((m) => {
      setNote(m);
      setTimeout(() => setNote(''), 4000);
    });
  }, []);

  useEffect(() => {
    if (sessionStorage.token)
      run(async () => setUser(await api('/auth/me')));
  }, []);

  const toast = note && (
    <p className="note toast" role="status">
      {note}
    </p>
  );

  if (!user)
    return (
      <div className="auth">
        {toast}
        <section className="auth-brand">
          <h1>CodeTantra</h1>
          <h2>Team Tracker</h2>
          <p>Assign coding practice, follow each member’s progress and share clear reports.</p>
        </section>

        <section className="auth-side">
          <div className="auth-box">
            <h2>Log in</h2>
            <p>Use your registered email and password.</p>
            <Form
              label="Log in"
              fields={[
                ['email', 'Email', null, 'email'],
                ['password', 'Password', null, 'password'],
              ]}
              onSave={async (v) => {
                const r = await api('/auth/login', 'POST', v);
                sessionStorage.token = r.token;
                setUser(r.user);
                setPage(0);
              }}
            />
          </div>
        </section>
      </div>
    );

  const pages =
  user.role === 'TL'
    ? [
        ['Dashboard', '🏠', <Dashboard user={user} api={api} useData={useData} run={run} />],
        ['Members', '👥', <Team />],
        ['Subjects and questions', '📚', <Content />],
        ['Change password', '🔐', <Password />],
      ]
    : [
        ['Dashboard', '🏠', <Dashboard user={user} api={api} useData={useData} run={run} />],
        ['Learning', '🎓', <Learn user={user} />],
        ['Change password', '🔐', <Password />],
      ];
  return (
    <div className="shell">
      <nav>
        <b>
          <span className="brand-mark" aria-hidden="true">
            ◆
          </span>{' '}
          TeamTrack
        </b>

        <span className="nav-label">Menu</span>
        {pages.map(([name, icon], i) => (
          <button
            key={name}
            title={name}
            className={page === i ? 'nav-active' : ''}
            onClick={() => setPage(i)}
          >
            <span className="nav-icon" aria-hidden="true">
              {icon}
            </span>
            {name}
          </button>
        ))}

        <button
          className="nav-logout"
          onClick={() => {
            sessionStorage.clear();
            location.reload();
          }}
        >
          <span className="nav-icon" aria-hidden="true">
            ↪
          </span>
          Log out
        </button>
      </nav>

      <main>
        {toast}
        {user.role === 'MEMBER' && user.isFirstLogin && (
          <p className="note">
            ⚠ You’re using your default password. Change it under “Change password”.
          </p>
        )}
        {pages[page][2]}
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);