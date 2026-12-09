import { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import {
  LayoutDashboard, Users, UserCog, Pill, BarChart3,
  Settings, LogOut, Activity, Menu, X, Bed, ClipboardList,
  QrCode, ShieldCheck, CalendarDays
} from 'lucide-react';
import NotificationBell from '../common/NotificationBell';
import ThemeToggle from '../common/ThemeToggle';
import '../../styles/admin.css';

const navItems = [
  { section: 'Main' },
  { to: '/admin', icon: LayoutDashboard, label: 'Dashboard', end: true },
  
  { section: 'Hospital Management' },
  { to: '/admin/users', icon: UserCog, label: 'User Management' },
  { to: '/admin/patients', icon: Users, label: 'Patient Records' },
  { to: '/admin/rooms', icon: Bed, label: 'Rooms & Beds' },
  { to: '/admin/doctor-schedule', icon: CalendarDays, label: 'Doctor Duty Roster' },
  { to: '/admin/nurse-schedule', icon: CalendarDays, label: 'Nurse Duty Roster' },
  { to: '/admin/admissions', icon: ClipboardList, label: 'Admissions & Clinical Ledger' },
  { to: '/admin/inventory', icon: Pill, label: 'Pharmacy Inventory' },

  { section: 'Security & Monitoring' },
  { to: '/admin/qr-codes', icon: QrCode, label: 'QR Codes & Binding' },
  { to: '/admin/audit-logs', icon: ShieldCheck, label: 'Audit Trail & Logs' },
  { to: '/admin/reports', icon: BarChart3, label: 'Reports & Analytics' },

  { section: 'Configuration' },
  { to: '/admin/settings', icon: Settings, label: 'System Settings' },
];

export default function AdminLayout() {
  const { user, requestLogout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const initials = user
    ? `${user.first_name?.[0] || ''}${user.last_name?.[0] || ''}`.toUpperCase()
    : 'A';

  function handleLogout() {
    requestLogout();
  }

  // Close sidebar on route change for mobile
  useEffect(() => {
    setIsSidebarOpen(false);
  }, [location.pathname]);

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

  const getPageTitle = () => {
    if (location.pathname.match(/^\/admin\/patients\/\d+\/consultations\/\d+/)) return 'Consultation Clinical Charting';
    if (location.pathname.match(/^\/admin\/patients\/\d+/)) return 'Detailed Patient Record';
    const current = navItems.find(item => {
      if (!item.to) return false;
      return item.end ? location.pathname === item.to : location.pathname.startsWith(item.to);
    });
    return current ? current.label : 'Dashboard';
  };

  return (
    <div className="admin-layout">
      {/* ── Mobile Sidebar Overlay ── */}
      {isSidebarOpen && (
        <div
          className="admin-sidebar-overlay"
          onClick={() => setIsSidebarOpen(false)}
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
            <span>Admin Portal</span>
          </div>
          <button
            className="sidebar-close-btn"
            onClick={() => setIsSidebarOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item, i) =>
            item.section ? (
              <div key={i} className="sidebar-section-label">{item.section}</div>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
              >
                <item.icon />
                {item.label}
              </NavLink>
            )
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="sidebar-user-avatar">{initials}</div>
            <div className="sidebar-user-info">
              <span className="sidebar-user-name">
                {user?.first_name} {user?.last_name}
              </span>
              <span className="sidebar-user-role">{user?.role?.replace('_', ' ')}</span>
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
            <h2 style={{ fontSize: '1.15rem', fontWeight: '700', color: 'var(--admin-text)' }}>{getPageTitle()}</h2>
          </div>
          <div className="admin-topbar-right">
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
    </div>
  );
}
