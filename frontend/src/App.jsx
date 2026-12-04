import { NavLink, Route, Routes } from 'react-router-dom';
import Home from './pages/Home.jsx';
import Tasks from './pages/Tasks.jsx';
import Stats from './pages/Stats.jsx';
import ThemePicker from './ThemePicker.jsx';

// Version injected at build time (from the git tag in CI); "dev" when running locally
const version = import.meta.env.VITE_APP_VERSION || 'dev';
const versionLabel = /^\d/.test(version) ? `v${version}` : version;

export default function App() {
  return (
    <div className="app">
      <header className="navbar">
        <span className="logo">
          ✅ TaskFlow <span className="version">{versionLabel}</span>
        </span>
        <nav>
          <NavLink to="/" end>Home</NavLink>
          <NavLink to="/tasks">Tasks</NavLink>
          <NavLink to="/stats">Stats</NavLink>
        </nav>
        <ThemePicker />
      </header>

      <main className="container">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/tasks" element={<Tasks />} />
          <Route path="/stats" element={<Stats />} />
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>

      <footer className="footer">TaskFlow · AIDE 501 DevOps Assignment 1</footer>
    </div>
  );
}
