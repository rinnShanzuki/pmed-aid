import { Outlet, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import ThemeToggle from '../common/ThemeToggle';
import '../../styles/admin.css';

export default function PharmacyLayout() {
  const { user, requestLogout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    requestLogout();
  };

  const initials = user
    ? `${user.first_name?.[0] || ''}${user.last_name?.[0] || ''}`.toUpperCase()
    : 'PS';

  return (
    <div className="admin-layout" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--admin-bg)' }}>
      {/* ── Top Navigation Bar ── */}
      <header
        className="admin-topbar"
        style={{
          width: '100%',
          margin: 0,
          padding: '0 28px',
          position: 'sticky',
          top: 0,
          zIndex: 50,
          background: 'var(--admin-card-bg)',
          borderBottom: '1px solid var(--admin-card-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: '64px',
          boxSizing: 'border-box'
        }}
      >
        {/* Brand / Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '38px', height: '38px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <img
              src="/pmed-logo.png"
              alt="PMed-Aid Logo"
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <h1 style={{ fontSize: '1.05rem', fontWeight: '700', color: 'var(--admin-text)', lineHeight: 1.2, margin: 0 }}>
              PMed-Aid
            </h1>
            <span style={{ fontSize: '0.72rem', color: 'var(--admin-text-muted)', fontWeight: 500 }}>
              Pharmacy Portal
            </span>
          </div>
        </div>

        {/* Right Actions */}
        <div className="admin-topbar-right" style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <ThemeToggle />

          {/* User Profile Badge */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '4px 10px',
              borderRadius: '8px',
              background: 'var(--admin-sidebar-hover, rgba(255,255,255,0.05))',
              border: '1px solid var(--admin-card-border)'
            }}
          >
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                background: '#8b5cf6',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                fontSize: '0.8rem'
              }}
            >
              {initials}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--admin-text)', lineHeight: 1.2 }}>
                {user?.first_name} {user?.last_name}
              </span>
              <span style={{ fontSize: '0.72rem', color: 'var(--admin-text-muted)' }}>
                Pharmacy Staff
              </span>
            </div>
          </div>

          {/* Sign Out Button */}
          <button
            className="topbar-icon-btn logout"
            onClick={handleLogout}
            title="Sign Out"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              width: 'auto',
              padding: '0 14px',
              height: '38px',
              borderRadius: '10px',
              cursor: 'pointer'
            }}
          >
            <LogOut size={16} />
            <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>Sign Out</span>
          </button>
        </div>
      </header>

      {/* ── Main Content Area (Full Width container) ── */}
      <main style={{ width: '100%', flex: 1, padding: '28px', maxWidth: '1440px', margin: '0 auto', boxSizing: 'border-box' }}>
        <Outlet />
      </main>
    </div>
  );
}
