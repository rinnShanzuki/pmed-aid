import React, { useState, useEffect, useRef } from 'react';
import { Bell, CheckCircle2, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useSocket } from '../../contexts/SocketContext';
import { useAuth } from '../../hooks/useAuth';

export function getNotificationRoute(notification, role = 'patient') {
  if (!notification) return { path: role === 'info_desk' ? '/info-desk' : `/${role}`, state: {} };

  const title = (notification.title || '').toLowerCase();
  const message = (notification.message || '').toLowerCase();
  const type = (notification.type || '').toLowerCase();
  const pId = notification.related_prescription_id;
  const aId = notification.related_admission_id;
  const cId = notification.related_consultation_id;
  const sId = notification.related_schedule_id;

  // 1. Admission Required / Admission Request
  if (
    title.includes('admission required') ||
    title.includes('admission request') ||
    title.includes('admission') ||
    message.includes('requested admission') ||
    message.includes('assign a room') ||
    message.includes('requires admission')
  ) {
    if (!title.includes('discharge') && !message.includes('discharge')) {
      if (role === 'info_desk' || role === 'admin') {
        return {
          path: '/info-desk/admissions?tab=pending_admissions',
          state: { tab: 'pending_admissions', targetConsultationId: cId, targetAdmissionId: aId }
        };
      }
      if (role === 'doctor') return { path: '/doctor/patients', state: {} };
      if (role === 'nurse') return { path: '/nurse/patients', state: {} };
      return { path: '/patient', state: {} };
    }
  }

  // 2. Discharge requested / approved
  if (title.includes('discharge') || message.includes('discharge')) {
    if (role === 'info_desk' || role === 'admin') {
      return {
        path: '/info-desk/admissions?tab=admitted',
        state: { tab: 'admitted', targetAdmissionId: aId }
      };
    }
    if (role === 'patient') {
      return { path: '/patient/qr', state: {} };
    }
    if (role === 'doctor') return { path: '/doctor/patients', state: {} };
    if (role === 'nurse') return { path: '/nurse/patients', state: {} };
  }

  // 3. Outpatient Consultation Completed
  if (title.includes('outpatient consultation completed') || message.includes('outpatient consultation')) {
    if (role === 'info_desk' || role === 'admin') {
      return {
        path: '/info-desk/opd?tab=outpatient',
        state: { tab: 'outpatient', targetConsultationId: cId }
      };
    }
    if (role === 'doctor') return { path: '/doctor/consultations', state: {} };
  }

  // 4. Consultation Queue / Arrivals / New Consultation / Assigned Doctor
  if (title.includes('consultation') || title.includes('queue') || title.includes('assigned')) {
    if (role === 'doctor') return { path: '/doctor/consultations', state: {} };
    if (role === 'nurse') return { path: '/nurse/patients', state: {} };
    if (role === 'info_desk' || role === 'admin') {
      return {
        path: '/info-desk/opd?tab=arrivals',
        state: { tab: 'arrivals', targetConsultationId: cId }
      };
    }
  }

  // 5. Prescription Handover
  if (title.includes('handover') || message.includes('handover') || message.includes('handed over')) {
    if (role === 'info_desk' || role === 'admin') {
      return {
        path: '/info-desk/prescriptions?modal=handover',
        state: { modal: 'handover', viewPrescriptionId: pId }
      };
    }
    if (role === 'doctor') return { path: '/doctor/prescriptions', state: {} };
  }

  // 6. Prescriptions (ready for QR, take-home, updated, created)
  if (title.includes('prescription') || message.includes('prescription')) {
    if (role === 'info_desk' || role === 'admin') {
      const isOutpatient = title.includes('take-home') || message.includes('take-home') || message.includes('outpatient');
      const tab = isOutpatient ? 'outpatient' : 'inpatient';
      const q = pId ? `?tab=${tab}&viewPrescriptionId=${pId}` : `?tab=${tab}`;
      return {
        path: `/info-desk/prescriptions${q}`,
        state: { tab, viewPrescriptionId: pId }
      };
    }
    if (role === 'doctor') {
      return { path: '/doctor/prescriptions', state: { viewPrescriptionId: pId } };
    }
    if (role === 'patient') {
      return { path: '/patient/prescriptions', state: { viewPrescriptionId: pId } };
    }
    if (role === 'nurse') {
      return { path: '/nurse/administration', state: {} };
    }
  }

  // 7. Medication administered / Patient confirmed medication
  if (
    title.includes('medication administered') ||
    title.includes('confirmed medication') ||
    message.includes('received') ||
    message.includes('dose confirmed') ||
    message.includes('confirmed taking')
  ) {
    if (role === 'nurse') return { path: '/nurse/monitoring', state: { scheduleId: sId } };
    if (role === 'info_desk' || role === 'admin') return { path: '/info-desk/monitoring', state: { scheduleId: sId } };
    if (role === 'patient') return { path: '/patient/history', state: {} };
    if (role === 'doctor') return { path: '/doctor/patients', state: {} };
  }

  // 8. Missed Medication, Overdue, Alerts
  if (
    type === 'missed_dose' ||
    type === 'overdue' ||
    title.includes('missed') ||
    title.includes('overdue') ||
    title.includes('escalation')
  ) {
    if (role === 'nurse') return { path: '/nurse/alerts', state: { scheduleId: sId } };
    if (role === 'info_desk' || role === 'admin') return { path: '/info-desk/monitoring', state: { scheduleId: sId } };
    if (role === 'doctor') return { path: '/doctor/patients', state: {} };
    if (role === 'patient') return { path: '/patient/schedule', state: {} };
  }

  // 9. Staff User / Patient Registration / System Settings
  if (title.includes('user') || title.includes('staff')) {
    if (role === 'admin') return { path: '/admin/users', state: {} };
  }
  if (title.includes('patient registered') || title.includes('new patient')) {
    if (role === 'admin') return { path: '/admin/patients', state: {} };
    if (role === 'info_desk') return { path: '/info-desk/registration', state: {} };
  }
  if (title.includes('system settings') || title.includes('settings')) {
    if (role === 'admin') return { path: '/admin/settings', state: {} };
  }

  // Fallback by role
  const prefix = role === 'info_desk' ? '/info-desk' : `/${role}`;
  return { path: prefix, state: {} };
}

const NotificationBell = () => {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);
  const navigate = useNavigate();

  const { socket } = useSocket();
  const { user } = useAuth();

  const fetchNotifications = async () => {
    try {
      const res = await api.get(`/notifications?limit=10&_t=${Date.now()}`);
      if (res.data?.success) {
        setNotifications(res.data.data || []);
        setUnreadCount(res.data.meta?.unread_count ?? 0);
      }
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
    }
  };

  useEffect(() => {
    // Initial fetch
    fetchNotifications();

    if (!socket) return;

    const handleNewNotification = (newNotification) => {
      if (!newNotification) return;
      setNotifications((prev) => [
        newNotification,
        ...prev.filter(n => n.id !== newNotification.id)
      ].slice(0, 10));
      setUnreadCount((prev) => prev + 1);
    };

    const handleNotificationsRead = ({ id, unread_count }) => {
      if (id) {
        setNotifications((prev) => prev.map(n => n.id === Number(id) ? { ...n, is_read: true } : n));
        if (unread_count !== undefined) {
          setUnreadCount(unread_count);
        } else {
          setUnreadCount((prev) => Math.max(0, prev - 1));
        }
      }
    };

    const handleNotificationsAllRead = () => {
      setNotifications((prev) => prev.map(n => ({ ...n, is_read: true })));
      setUnreadCount(0);
    };

    socket.on('new_notification', handleNewNotification);
    socket.on('notifications_read', handleNotificationsRead);
    socket.on('notifications_all_read', handleNotificationsAllRead);

    return () => {
      socket.off('new_notification', handleNewNotification);
      socket.off('notifications_read', handleNotificationsRead);
      socket.off('notifications_all_read', handleNotificationsAllRead);
    };
  }, [socket]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkAsRead = async (id, e) => {
    if (e) e.stopPropagation();
    if (!id) return;
    try {
      // Optimistic update
      setNotifications((prev) => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
      setUnreadCount((prev) => Math.max(0, prev - 1));

      const res = await api.put(`/notifications/${id}/read`);
      if (res.data?.meta?.unread_count !== undefined) {
        setUnreadCount(res.data.meta.unread_count);
      }
    } catch (error) {
      console.error('Failed to mark read:', error);
      fetchNotifications();
    }
  };

  const handleMarkAllRead = async () => {
    try {
      // Optimistic update
      setNotifications((prev) => prev.map(n => ({ ...n, is_read: true })));
      setUnreadCount(0);

      await api.put('/notifications/read-all');
      fetchNotifications();
    } catch (error) {
      console.error('Failed to mark all read:', error);
      fetchNotifications();
    }
  };

  const handleNotificationClick = async (n) => {
    if (!n.is_read && n.id) {
      await handleMarkAsRead(n.id);
    }
    setIsOpen(false);

    const role = user?.role || 'patient';
    const target = getNotificationRoute(n, role);
    if (target?.path) {
      navigate(target.path, { state: { ...(target.state || {}), _ts: Date.now() } });
    }
  };

  const getPriorityColor = (priority) => {
    switch (priority) {
      case 'high': return '#dc2626';
      case 'low': return '#16a34a';
      default: return '#2563eb';
    }
  };

  return (
    <div className="notification-bell-container" ref={dropdownRef}>
      <button
        className="topbar-icon-btn"
        onClick={() => setIsOpen(!isOpen)}
        title="Notifications"
        aria-label="Notifications"
        type="button"
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="notification-badge">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <>
          <div className="notification-backdrop" onClick={() => setIsOpen(false)} />
          <div className="notification-dropdown">
            <div className="notification-dropdown-header">
              <h3 className="notification-dropdown-title">Notifications</h3>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="notification-mark-all-btn"
                >
                  Mark all as read
                </button>
              )}
            </div>

            <div className="notification-list">
              {notifications.length === 0 ? (
                <div className="notification-empty">
                  No notifications yet.
                </div>
              ) : (
                notifications.map((notification) => (
                  <div
                    key={notification.id}
                    onClick={() => handleNotificationClick(notification)}
                    className={`notification-item ${notification.is_read ? 'read' : 'unread'}`}
                  >
                    <div className="notification-indicator-wrapper">
                      <div
                        className="notification-priority-dot"
                        style={{ backgroundColor: getPriorityColor(notification.priority) }}
                      />
                    </div>
                    <div className="notification-item-content">
                      <div className="notification-item-top">
                        <h4 className="notification-item-title">
                          {notification.title}
                        </h4>
                        {!notification.is_read && (
                          <button
                            type="button"
                            onClick={(e) => handleMarkAsRead(notification.id, e)}
                            title="Mark as read"
                            className="notification-item-read-btn"
                          >
                            <CheckCircle2 size={16} />
                          </button>
                        )}
                      </div>
                      <p className="notification-item-msg">
                        {notification.message}
                      </p>
                      <span className="notification-item-time">
                        <Clock size={12} />
                        {new Date(notification.created_at).toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default NotificationBell;
