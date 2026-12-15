import React, { useEffect, useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Activity,
  Layers,
  Sparkles,
  SlidersHorizontal,
  User,
  RefreshCw,
  Sun,
  Moon,
  LogOut,
  LogIn,
} from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import { useHealthStore } from '../stores/useHealthStore';

export const Navbar: React.FC = () => {
  const { health, loading, checkHealth } = useHealthStore();
  const { user, isAuthenticated, logout } = useAuthStore();

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('xport_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('xport_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  useEffect(() => {
    checkHealth();
    const interval = setInterval(checkHealth, 30000);
    return () => clearInterval(interval);
  }, [checkHealth]);

  const navLinks = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/explainability', label: 'Explainability', icon: Sparkles },
    { to: '/backtesting', label: 'Backtesting', icon: Activity },
    { to: '/whatif', label: 'What-if', icon: SlidersHorizontal },
    { to: '/profile', label: 'Profile', icon: User },
  ];

  const isConnected = health?.status === 'ok';
  const userInitial = user?.displayName ? user.displayName.trim().charAt(0).toUpperCase() : 'U';

  return (
    <header className="nav-header">
      <div className="container">
        <div className="nav-bar-inner">
          {/* Brand */}
          <Link to="/" className="nav-brand-wrap">
            <div
              style={{
                width: '1.9rem',
                height: '1.9rem',
                borderRadius: '8px',
                background: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Layers size={16} strokeWidth={2} color="#FFFFFF" />
            </div>
            <span
              style={{
                fontSize: '1.05rem',
                fontWeight: 700,
                letterSpacing: '-0.025em',
                color: 'var(--text-primary)',
              }}
            >
              XPort
            </span>
          </Link>

          {/* Navigation Links (responsive single nav) */}
          <nav className="nav-links" aria-label="Primary Navigation">
            {navLinks.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `nav-link-item ${isActive ? 'active' : ''}`
                  }
                >
                  <Icon size={15} strokeWidth={1.85} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          {/* Right Status & Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {/* Compact API Connection Status */}
            <button
              type="button"
              onClick={() => checkHealth()}
              title={
                isConnected
                  ? `API v${health?.version ?? '0.1.0'} • DB: ${health?.database} • Redis: ${health?.redis} (click to refresh)`
                  : 'Click to retry backend health check'
              }
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.32rem 0.65rem',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-full)',
                fontSize: '0.74rem',
                fontWeight: 500,
                color: 'var(--text-secondary)',
                transition: 'border-color 0.15s ease, background-color 0.15s ease',
              }}
            >
              <span
                className={`status-dot ${
                  isConnected ? 'online' : loading ? 'pending' : 'offline'
                }`}
              />
              <span>
                {isConnected ? (
                  <span style={{ color: 'var(--accent-emerald)', fontWeight: 600 }}>
                    Connected
                  </span>
                ) : loading ? (
                  <span style={{ color: 'var(--accent-amber)', fontWeight: 600 }}>
                    Checking
                  </span>
                ) : (
                  <span style={{ color: 'var(--accent-rose)', fontWeight: 600 }}>
                    Offline
                  </span>
                )}
              </span>
              <RefreshCw
                size={11}
                strokeWidth={2}
                className={loading ? 'spin' : ''}
                style={{ color: 'var(--text-muted)' }}
              />
            </button>

            {/* Theme Toggle Button */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '2rem',
                height: '2rem',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-secondary)',
                transition: 'background-color 0.15s ease, border-color 0.15s ease',
              }}
            >
              {theme === 'light' ? (
                <Moon size={15} strokeWidth={1.85} />
              ) : (
                <Sun size={15} strokeWidth={1.85} />
              )}
            </button>

            {/* Refined Profile / Auth Control */}
            {isAuthenticated ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  paddingLeft: '0.25rem',
                }}
              >
                <Link
                  to="/profile"
                  title={user?.displayName || 'Investor Profile'}
                  style={{
                    width: '2rem',
                    height: '2rem',
                    borderRadius: 'var(--radius-full)',
                    background: 'var(--primary-subtle)',
                    border: '1px solid var(--primary-border)',
                    color: 'var(--primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                  }}
                >
                  {userInitial}
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="btn-ghost"
                  title="Sign Out"
                  style={{
                    padding: '0.35rem 0.6rem',
                    fontSize: '0.76rem',
                    border: '1px solid var(--border-color)',
                    borderRadius: 'var(--radius-sm)',
                  }}
                >
                  <LogOut size={13} strokeWidth={1.85} />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="btn-primary"
                style={{
                  padding: '0.38rem 0.8rem',
                  fontSize: '0.78rem',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                <LogIn size={13} strokeWidth={2} />
                <span>Sign In</span>
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
