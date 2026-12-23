import { useState } from 'react';
import { Loading, RevisionCard } from './extra.jsx';

const Bar = ({ s, label = true }) => {
  const pct = s?.total ? Math.round(s.pct) : 0;
  const tone = pct === 100 ? 'done' : pct >= 60 ? 'good' : pct >= 30 ? 'mid' : 'low';
  return (
    <span className="bar-wrap">
      <span className={`bar-track tone-${tone}`}>
        <i style={{ width: `${pct}%` }} />
      </span>
      {label && (
        <span className="bar-label">
          {s?.total ? `${pct}%` : '—'}
          {s?.total > 0 && (
            <small>
              {s.done}/{s.total}
            </small>
          )}
        </span>
      )}
    </span>
  );
};

const status = (m) =>
  m.done === 0 ? 'Not started' : m.done === m.total ? 'Completed' : 'In progress';

export default function Dashboard({ user, api, useData, run, onOpenMember }) {
  const isTL = user.role === 'TL';
  const [teamData, reloadTeam] = useData(isTL ? '/progress/team' : '/progress/my-progress', 15000);
  const [board, setBoard] = useState([]);
  const [period, setPeriod] = useState('overall');
  const [error, setError] = useState('');

  // Fetch leaderboard for TL
  useState(() => {
    if (!isTL) return;
    api(`/leaderboard?period=${period}`)
      .then(setBoard)
      .catch((e) => setError(e.message));
  }, [period, isTL]);

  if (!teamData) return <Loading />;

  // Normalize data for both TL and MEMBER
  const overall = isTL ? teamData.overall || {
    pct: teamData.members?.length
      ? Math.round(
          (teamData.members.reduce((n, m) => n + m.done, 0) /
            Math.max(1, teamData.members.reduce((n, m) => n + m.total, 0))) *
            100
        )
      : 0,
    done: teamData.members?.reduce((n, m) => n + m.done, 0) || 0,
    total: teamData.members?.reduce((n, m) => n + m.total, 0) || 0,
  } : teamData.overall;

  const members = teamData.members || [];
  const topPerformers = [...members]
    .filter((m) => m.total > 0)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 5);

  // Collect all deadlines from tree or members
  const deadlines = [];
  if (isTL) {
    (teamData.tree || []).forEach((s) => {
      if (s.deadline?.due) {
        deadlines.push({
          subject: s.name,
          due: s.deadline.due,
          days: s.deadline.days,
          state: s.deadline.state,
          member: 'All members',
        });
      }
      (s.concepts || []).forEach((c) => {
        (c.questions || []).forEach((q) => {
          if (q.deadline?.due) {
            deadlines.push({
              subject: `${s.name} / ${c.name}`,
              title: q.title,
              due: q.deadline.due,
              days: q.deadline.days,
              state: q.deadline.state,
            });
          }
        });
      });
    });
  } else {
    (teamData.tree || []).forEach((s) => {
      if (s.deadline?.due) {
        deadlines.push({
          subject: s.name,
          due: s.deadline.due,
          days: s.deadline.days,
          state: s.deadline.state,
        });
      }
      (s.concepts || []).forEach((c) => {
        (c.questions || []).forEach((q) => {
          if (q.deadline?.due) {
            deadlines.push({
              subject: `${s.name} / ${c.name}`,
              title: q.title,
              due: q.deadline.due,
              days: q.deadline.days,
              state: q.deadline.state,
            });
          }
        });
      });
    });
  }

  deadlines.sort((a, b) => a.days - b.days);
  const overdueCount = deadlines.filter((d) => d.state === 'overdue').length;
  const dueSoon = deadlines.filter((d) => d.state !== 'completed' && d.days >= 0 && d.days <= 7);

  const stats = [
    ['Overall progress', `${overall.pct}%`, 'accent-teal', '📈', `${overall.done}/${overall.total} completed`],
    ['Completed', isTL ? members.filter((m) => status(m) === 'Completed').length : overall.done, 'accent-green', '✅', isTL ? 'members finished' : 'questions done'],
    ['In progress', isTL ? members.filter((m) => status(m) === 'In progress').length : Math.max(0, overall.total - overall.done), 'accent-amber', '🚧', isTL ? 'members active' : 'questions left'],
    ['Overdue', overdueCount, 'accent-pink', '⏰', 'deadlines missed'],
    ['Due this week', dueSoon.length, 'accent-purple', '📅', 'upcoming deadlines'],
  ];

  return (
    <div className="dashboard">
      <header className="page-head">
        <div>
          <h2>Dashboard</h2>
          <p className="muted">
            {isTL ? 'Team highlights, analytics & top performers' : 'Your learning highlights & deadlines'}
          </p>
        </div>
        <button className="soft" onClick={isTL ? reloadTeam : () => location.reload()}>
          ↻ Refresh
        </button>
      </header>

      {error && <p className="note">{error}</p>}

      <div className="stats-grid">
        {stats.map(([label, value, tone, icon, sub]) => (
          <div className={`stat-card ${tone}`} key={label}>
            <span className="stat-icon" aria-hidden="true">{icon}</span>
            <span className="stat-label">{label}</span>
            <strong className="stat-value">{value}</strong>
            <span className="stat-sub">{sub}</span>
          </div>
        ))}
      </div>

      <div className="dash-grid">
        {/* Top Performers */}
        {isTL && (
          <div className="panel dash-panel">
            <div className="dash-panel-head">
              <h3>🏆 Top performers</h3>
              <select value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Period">
                {['daily', 'weekly', 'monthly', 'overall'].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </div>
            {topPerformers.length === 0 ? (
              <p className="muted">No member progress yet.</p>
            ) : (
              <ol className="leader-list">
                {topPerformers.map((m, i) => (
                  <li key={m._id} className="leader-row">
                    <span className={`leader-rank rank-${i + 1}`}>{i + 1}</span>
                    <div className="leader-main">
                      <span className="leader-name">{m.name}</span>
                      <small>{m.employeeId}</small>
                    </div>
                    <Bar s={m} />
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}

        {/* Deadlines */}
        <div className="panel dash-panel">
          <div className="dash-panel-head">
            <h3>📅 Upcoming deadlines</h3>
            {overdueCount > 0 && <span className="chip HARD">{overdueCount} overdue</span>}
          </div>
          {deadlines.length === 0 ? (
            <p className="muted">No deadlines set.</p>
          ) : (
            <ul className="deadline-list">
              {deadlines.slice(0, 6).map((d, i) => (
                <li key={i} className={`deadline-item ${d.state}`}>
                  <div>
                    <b>{d.title || d.subject}</b>
                    <small>{d.subject}{d.title ? ` · ${d.subject}` : ''}</small>
                  </div>
                  <span className={`chip due ${d.state === 'overdue' ? 'overdue' : 'upcoming'}`}>
                    {d.state === 'overdue'
                      ? `⏰ ${Math.abs(d.days)}d overdue`
                      : d.days === 0
                      ? '📅 Due today'
                      : `📅 ${d.days}d left`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Revision queue for members */}
        {!isTL && <RevisionCard />}

        {/* Quick links for TL */}
        {isTL && (
          <div className="panel dash-panel">
            <div className="dash-panel-head">
              <h3>⚡ Quick actions</h3>
            </div>
            <div className="quick-actions">
              <button className="soft" onClick={() => document.querySelector('nav button[title="Members"]')?.click()}>
                👥 View team
              </button>
              <button className="soft" onClick={() => document.querySelector('nav button[title="Subjects and questions"]')?.click()}>
                📚 Manage curriculum
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}