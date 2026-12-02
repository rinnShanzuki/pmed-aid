import { useEffect } from 'react';
import { LogOut, X } from 'lucide-react';

export default function LogoutConfirmModal({ isOpen, onClose, onConfirm, loading = false }) {
  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, loading]);

  if (!isOpen) return null;

  return (
    <div
      className="modal-overlay"
      onClick={loading ? undefined : onClose}
      style={{
        zIndex: 99999,
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.65)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <div
        className="modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="logout-modal-title"
        style={{
          width: '100%',
          maxWidth: '420px',
          borderRadius: '16px',
          overflow: 'hidden',
          background: 'var(--admin-card-bg, #ffffff)',
          border: '1px solid var(--admin-card-border, #e2e8f0)',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.45)',
          animation: 'slideUp 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
        }}
      >
        {/* Header */}
        <div
          className="modal-header"
          style={{
            padding: '20px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid var(--admin-card-border, #e2e8f0)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                background: 'rgba(239, 68, 68, 0.12)',
                color: '#ef4444',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <LogOut size={20} />
            </div>
            <div>
              <h3
                id="logout-modal-title"
                style={{
                  margin: 0,
                  fontSize: '1.1rem',
                  fontWeight: 700,
                  color: 'var(--admin-text, #0f172a)'
                }}
              >
                Confirm Logout
              </h3>
              <span
                style={{
                  fontSize: '0.78rem',
                  color: 'var(--admin-text-muted, #94a3b8)'
                }}
              >
                Account Sign Out
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close dialog"
            style={{
              background: 'transparent',
              border: 'none',
              cursor: loading ? 'not-allowed' : 'pointer',
              color: 'var(--admin-text-muted, #94a3b8)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '6px',
              borderRadius: '8px',
              transition: 'background 0.15s ease'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div
          className="modal-body"
          style={{
            padding: '24px',
            fontSize: '0.92rem',
            lineHeight: 1.6
          }}
        >
          <p
            style={{
              margin: 0,
              color: 'var(--admin-text, #0f172a)',
              fontWeight: 600,
              fontSize: '1rem'
            }}
          >
            Are you sure you want to log out?
          </p>
          <p
            style={{
              margin: '8px 0 0 0',
              color: 'var(--admin-text-muted, #64748b)',
              fontSize: '0.86rem'
            }}
          >
            You will be signed out of your current session and redirected back to the login screen.
          </p>
        </div>

        {/* Footer */}
        <div
          className="modal-footer"
          style={{
            padding: '16px 24px',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '12px',
            borderTop: '1px solid var(--admin-card-border, #e2e8f0)',
            background: 'var(--search-box-bg, transparent)'
          }}
        >
          <button
            type="button"
            className="admin-btn-secondary"
            onClick={onClose}
            disabled={loading}
            style={{
              minHeight: '40px',
              padding: '0 18px',
              borderRadius: '10px',
              fontWeight: 600,
              fontSize: '0.88rem',
              cursor: loading ? 'not-allowed' : 'pointer',
              border: '1px solid var(--admin-card-border, #e2e8f0)',
              background: 'transparent',
              color: 'var(--admin-text, #0f172a)'
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            style={{
              minHeight: '40px',
              padding: '0 20px',
              borderRadius: '10px',
              fontWeight: 600,
              fontSize: '0.88rem',
              background: '#ef4444',
              borderColor: '#ef4444',
              color: '#ffffff',
              border: 'none',
              cursor: loading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: '0 2px 8px rgba(239, 68, 68, 0.35)',
              opacity: loading ? 0.7 : 1,
              transition: 'all 0.15s ease'
            }}
          >
            <LogOut size={16} />
            {loading ? 'Logging out...' : 'Yes, Log Out'}
          </button>
        </div>
      </div>
    </div>
  );
}
