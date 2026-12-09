import { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  ScanLine,
  Activity,
  LogOut,
  Menu,
  X,
  ClipboardCheck,
  CalendarDays
} from 'lucide-react';
import NotificationBell from '../common/NotificationBell';
import ThemeToggle from '../common/ThemeToggle';
import { useAuth } from '../../hooks/useAuth';
import { isChargeNurseUser, canUseMedicationScanner, getNursePositionLabel } from '../../utils/nurseRole';
import '../../styles/admin.css';
import '../../styles/nurse.css';
import '../../styles/infoDesk.css';

export default function NurseLayout() {
  const { user, requestLogout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const closeSidebar = () => setIsSidebarOpen(false);

  const [deferredPrompt, setDeferredPrompt] = useState(null);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  const handleLogout = () => {
    requestLogout();
  };

  const canScan = canUseMedicationScanner(user);

  const sidebarItems = [
    { section: 'Main' },
    { path: '/nurse', label: 'Nurse Dashboard', mobileLabel: 'Home', icon: LayoutDashboard, exact: true },
    { path: '/nurse/schedule', label: 'My Duty Schedule', mobileLabel: 'Duty', icon: CalendarDays },

    { section: 'Ward & Medications' },
    { path: '/nurse/patients', label: 'Ward Patients & Activities', mobileLabel: 'Patients', icon: Users },
    { path: '/nurse/monitoring', label: 'Medication Schedule Monitoring', mobileLabel: 'Meds', icon: Activity },
    ...(canScan ? [{ path: '/nurse/scanner', label: 'QR Scanner', mobileLabel: 'Scan', icon: ScanLine }] : []),

    { section: 'Handover' },
    { path: '/nurse/endorsement', label: 'Shift Endorsement & Census', mobileLabel: 'Shift', icon: ClipboardCheck },
  ];

  const navItems = sidebarItems.filter((item) => !item.section);

  const getPageTitle = () => {
    if (location.pathname.startsWith('/nurse/patients/') && location.pathname.endsWith('/logs')) {
      return 'Patient Activity Logs';
    }
    const current = navItems.find(item =>
      item.exact ? location.pathname === item.path : location.pathname.startsWith(item.path) && !item.exact
    );
    return current ? current.label : 'Nurse Portal';
  };

  // Lock background scroll when mobile sidebar is open
  useEffect(() => {
    if (isSidebarOpen) {
      document.body.classList.add('sidebar-open');
    } else {
      document.body.classList.remove('sidebar-open');
    }
    return () => {
      document.body.classList.remove('sidebar-open');
    };
  }, [isSidebarOpen]);

  // Close sidebar on navigation
  useEffect(() => {
    setIsSidebarOpen(false);
  }, [location.pathname]);

  const initials = user
    ? `${user.first_name?.[0] || ''}${user.last_name?.[0] || ''}`.toUpperCase()
    : 'N';
  const isChargeNurse = isChargeNurseUser(user);
  const positionLabel = getNursePositionLabel(user);

  return (
    <div className="admin-layout">
      {/* ── Mobile Sidebar Overlay ── */}
      {isSidebarOpen && (
        <div
          className="admin-sidebar-overlay"
          onClick={closeSidebar}
          onTouchMove={(e) => e.preventDefault()}
        />
      )}

      {/* ── Sidebar ── */}
      <aside className={`admin-sidebar ${isSidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="sidebar-brand-icon" style={{ background: 'transparent', padding: 0, width: '46px', height: '46px' }}>
            <img
              src="/pmed-logo.png"
              alt="PMed-Aid Logo"
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                filter: 'drop-shadow(0 2px 8px rgba(255,255,255,0.2))'
              }}
            />
          </div>
          <div className="sidebar-brand-text">
            <h1>PMed-Aid</h1>
            <span>Nurse Portal</span>
          </div>
          <button className="sidebar-close-btn" onClick={closeSidebar}>
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {sidebarItems.map((item, idx) => {
            if (item.section) {
              return <div key={`sec-${idx}`} className="sidebar-section-label">{item.section}</div>;
            }
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.exact}
                onClick={closeSidebar}
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
              >
                <Icon size={20} />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="sidebar-user-avatar">{initials}</div>
            <div className="sidebar-user-info">
              <span className="sidebar-user-name">
                {user?.first_name} {user?.last_name}
              </span>
              <span className="sidebar-user-role" style={isChargeNurse ? { color: '#c084fc', fontWeight: 700 } : undefined}>
                {positionLabel}
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* ── Main ── */}
      <main className="admin-main">
        <header className="admin-topbar">
          <div className="admin-topbar-left">
            <button
              className="topbar-icon-btn mobile-menu-btn"
              onClick={() => setIsSidebarOpen(true)}
            >
              <Menu size={20} />
            </button>
            <h2 className="nurse-topbar-title" style={{ fontSize: '1.15rem', fontWeight: '700', color: 'var(--admin-text)' }}>{getPageTitle()}</h2>
            {isChargeNurse && (
              <span style={{
                marginLeft: 6,
                padding: '3px 8px',
                borderRadius: 999,
                fontSize: '0.7rem',
                fontWeight: 700,
                background: 'rgba(139, 92, 246, 0.14)',
                color: '#7c3aed',
                border: '1px solid rgba(139, 92, 246, 0.3)',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}>
                Charge Nurse
              </span>
            )}
          </div>
          <div className="admin-topbar-right">
            {deferredPrompt && (
              <button className="topbar-icon-btn" onClick={handleInstallClick} title="Install App">
                <LayoutDashboard size={18} />
              </button>
            )}
            <ThemeToggle />
            <NotificationBell />
            <button className="topbar-icon-btn logout" onClick={handleLogout} title="Log Out">
              <LogOut size={18} />
            </button>
          </div>
        </header>

        <div className="admin-content">
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="nurse-bottom-nav">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.exact}
              className={({ isActive }) => `bottom-nav-item ${isActive ? 'active' : ''}`}
            >
              <Icon size={20} />
              <span>{item.mobileLabel}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
