import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';

export default function Home() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getStats().then(setStats).catch((err) => setError(err.message));
  }, []);

  return (
    <section>
      <div className="hero">
        <h1>Organize your work with TaskFlow</h1>
        <p>
          A simple task manager to add tasks, set priorities, mark them as done,
          and track your progress.
        </p>
        <Link to="/tasks" className="btn btn-primary">Go to my tasks →</Link>
      </div>

      {error && <p className="error">Could not reach the API: {error}</p>}

      {stats && (
        <div className="cards">
          <div className="card">
            <span className="card-number">{stats.total}</span>
            <span className="card-label">Total tasks</span>
          </div>
          <div className="card">
            <span className="card-number">{stats.pending}</span>
            <span className="card-label">Pending</span>
          </div>
          <div className="card">
            <span className="card-number">{stats.completed}</span>
            <span className="card-label">Completed</span>
          </div>
        </div>
      )}

      <div className="features">
        <div className="feature">
          <h3>📝 Create</h3>
          <p>Add tasks with a title, description and priority.</p>
        </div>
        <div className="feature">
          <h3>✔️ Complete</h3>
          <p>Check tasks off as you finish them, or delete them.</p>
        </div>
        <div className="feature">
          <h3>📊 Track</h3>
          <p>See your progress and priority breakdown on the Stats page.</p>
        </div>
      </div>
    </section>
  );
}
