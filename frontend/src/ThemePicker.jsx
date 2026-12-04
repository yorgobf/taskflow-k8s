import { useEffect, useState } from 'react';

// Available theme colors: main color + darker shade for hover
const THEMES = {
  indigo: { primary: '#4f46e5', dark: '#4338ca' },
  teal:   { primary: '#0d9488', dark: '#0f766e' },
  rose:   { primary: '#e11d48', dark: '#be123c' },
  orange: { primary: '#ea580c', dark: '#c2410c' },
};

function savedTheme() {
  try {
    return localStorage.getItem('taskflow-theme') || 'indigo';
  } catch {
    return 'indigo';
  }
}

export default function ThemePicker() {
  const [theme, setTheme] = useState(savedTheme);

  // Apply the chosen color to the CSS variables and remember it
  useEffect(() => {
    const colors = THEMES[theme] || THEMES.indigo;
    document.documentElement.style.setProperty('--primary', colors.primary);
    document.documentElement.style.setProperty('--primary-dark', colors.dark);
    try {
      localStorage.setItem('taskflow-theme', theme);
    } catch {
      /* storage unavailable – theme just won't be remembered */
    }
  }, [theme]);

  return (
    <div className="theme-picker" aria-label="Theme color">
      {Object.entries(THEMES).map(([name, colors]) => (
        <button
          key={name}
          className={`theme-dot ${theme === name ? 'selected' : ''}`}
          style={{ background: colors.primary }}
          onClick={() => setTheme(name)}
          title={name}
          aria-label={`${name} theme`}
        />
      ))}
    </div>
  );
}
