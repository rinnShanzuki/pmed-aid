import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';

export default function ThemeToggle({ className = '' }) {
  const { theme, toggleTheme, isDark } = useTheme();

  return (
    <button
      type="button"
      className={`topbar-icon-btn theme-toggle-btn ${className}`}
      onClick={toggleTheme}
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        transition: 'all 0.25s ease'
      }}
    >
      {isDark ? (
        <Sun size={18} style={{ color: '#f59e0b', transition: 'transform 0.3s ease' }} />
      ) : (
        <Moon size={18} style={{ color: '#64748b', transition: 'transform 0.3s ease' }} />
      )}
    </button>
  );
}
