import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function Stats() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getStats().then(setStats).catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!stats) return <p>Loading…</p>;

  const percent = stats.total === 0 ? 0 : Math.round((stats.completed / stats.total) * 100);

  return (
    <section>
      <h1>Statistics</h1>

      <h3>Overall progress: {percent}%</h3>
      <div className="progress">
        <div className="progress-bar" style={{ width: `${percent}%` }} />
      </div>
      <p className="muted">
        {stats.completed} of {stats.total} tasks completed
      </p>

      <h3>Tasks by priority</h3>
      <div className="cards">
        <div className="card">
          <span className="card-number">{stats.high}</span>
          <span className="badge badge-high">high</span>
        </div>
        <div className="card">
          <span className="card-number">{stats.medium}</span>
          <span className="badge badge-medium">medium</span>
        </div>
        <div className="card">
          <span className="card-number">{stats.low}</span>
          <span className="badge badge-low">low</span>
        </div>
      </div>

      <h3>About this app</h3>
      <p>
        TaskFlow is built with <b>React</b> (frontend), <b>Node.js + Express</b> (REST API)
        and <b>PostgreSQL</b> (database).
      </p>
    </section>
  );
}
