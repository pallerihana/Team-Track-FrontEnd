import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './extras.css';

// Runs before the first render, so the saved theme doesn't flash
document.documentElement.dataset.theme = localStorage.getItem('theme') || 'light';

const SHORTCUTS = [
  { keys: ['g', 'd'], label: 'Go to Dashboard' },
  { keys: ['g', 'm'], label: 'Go to Members' },
  { keys: ['g', 's'], label: 'Go to Subjects & questions' },
  { keys: ['/'], label: 'Focus search (Members page)' },
  { keys: ['?'], label: 'Open this help' },
  { keys: ['Esc'], label: 'Close any dialog' },
];

function Extras() {
  const [panel, setPanel] = useState();
  const [data, setData] = useState();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const toggle = () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('theme', next);
  };

  const insights = async () => {
    setPanel('insights');
    setData();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/insights', {
        headers: { Authorization: `Bearer ${sessionStorage.token || ''}` },
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message);
      setData(body);
    } catch (e) {
      setError(e.message || 'Could not load insights');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let last = 0;
    const key = (e) => {
      if (e.key === 'Escape') {
        setPanel();
        document.querySelector('.modal button.soft')?.click();
        return;
      }
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.target.matches('input,textarea,select,[contenteditable]')
      )
        return;

      const go = { d: 'Dashboard', m: 'Members', s: 'Subjects and questions' }[e.key];
      if (go && Date.now() - last < 1000)
        document.querySelector(`nav button[title="${go}"]`)?.click();
      last = e.key === 'g' ? Date.now() : 0;

      if (e.key === '/') {
        e.preventDefault();
        document.querySelector('input[type=search]')?.focus();
      }
      if (e.key === '?') setPanel('help');
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  const close = () => setPanel();

  return (
    <>
      <div className="fab">
        <button onClick={toggle} title="Change theme" aria-label="Toggle color theme">
          🌓
        </button>
        <button
          onClick={() => setPanel('help')}
          title="Keyboard shortcuts"
          aria-label="Show keyboard shortcuts"
        >
          ⌨
        </button>
        <button onClick={insights} className="fab-primary" aria-label="Open insights">
          Insights
        </button>
      </div>

      {panel && (
        <div
          className="sheet"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && close()}
        >
          <div className="sheet-card">
            <header className="sheet-header">
              <div>
                <h3>
                  {panel === 'help' ? 'Keyboard shortcuts' : 'Insights'}
                </h3>
                <p className="muted">
                  {panel === 'help'
                    ? 'Quick navigation and actions'
                    : 'Team performance at a glance'}
                </p>
              </div>
              <div className="sheet-header-actions">
                {panel === 'insights' && (
                  <button className="soft" onClick={insights} disabled={loading}>
                    {loading ? 'Loading…' : '↻ Refresh'}
                  </button>
                )}
                <button onClick={close} aria-label="Close">
                  ✕
                </button>
              </div>
            </header>

            {panel === 'help' && (
              <ul className="shortcut-list">
                {SHORTCUTS.map((s) => (
                  <li key={s.label} className="shortcut-row">
                    <span className="shortcut-keys">
                      {s.keys.map((k, i) => (
                        <kbd key={i}>{k === 'Esc' ? 'Esc' : k}</kbd>
                      ))}
                    </span>
                    <span className="shortcut-label">{s.label}</span>
                  </li>
                ))}
              </ul>
            )}

            {panel === 'insights' && (
              <>
                {error && (
                  <div className="note error" role="alert">
                    ⚠ {error}
                  </div>
                )}

                {loading && !data && (
                  <div className="insights-skeleton">
                    <div className="skeleton-row" />
                    <div className="skeleton-row" />
                    <div className="skeleton-row" />
                  </div>
                )}

                {data && (
                  <div className="insights-sections">
                    <section className="insights-section">
                      <h4>Leaderboard</h4>
                      <ol className="leaderboard">
                        {data.leaders.map((m, i) => (
                          <li key={m.id} className="leader-row">
                            <span className={`leader-rank rank-${i + 1}`}>{i + 1}</span>
                            <span className="leader-name">{m.name}</span>
                            <span className="leader-score">
                              {m.done}/{m.total} completed
                            </span>
                          </li>
                        ))}
                      </ol>
                    </section>

                    <section className="insights-section">
                      <h4>Questions, lowest completion first</h4>
                      <ul className="question-list">
                        {data.questions.map((q, i) => (
                          <li key={i} className="question-row">
                            <span className="question-title">{q.title}</span>
                            <span className={`chip ${q.level}`}>{q.level}</span>
                            <span className="question-score">
                              {q.count}/{q.total} ({q.pct}%)
                            </span>
                            <span className="question-bar">
                              <i style={{ width: `${q.pct}%` }} />
                            </span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

createRoot(document.body.appendChild(document.createElement('div'))).render(<Extras />);