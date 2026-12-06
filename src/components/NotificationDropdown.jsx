import { useEffect } from 'react';
import { Check, CheckCheck, Inbox, RotateCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from '@/hooks/useNotifications';
import { ApiError } from '@/services/api-client';
import { notificationTarget } from '@/services/notifications';
import './NotificationDropdown.css';

const NOTIFICATION_PREVIEW_SIZE = 5;

export function NotificationDropdown({ token, roles, unreadCount, onUnauthorized, onClose }) {
  const notificationsQuery = useNotifications(token, { size: NOTIFICATION_PREVIEW_SIZE });
  const markAllRead = useMarkAllNotificationsRead(token);
  const markRead = useMarkNotificationRead(token);
  const isSubmitter = roles.includes('ROLE_SUBMITTER');
  const notifications = (notificationsQuery.data?.items ?? []).filter((item) => (
    !isSubmitter || !isSubmitterBookingNotification(item)
  ));
  const unauthorized = [
    notificationsQuery.error,
    markAllRead.error,
    markRead.error,
  ].some((error) => error instanceof ApiError && error.status === 401);
  const unavailable = notificationsQuery.error instanceof ApiError
    && [404, 501].includes(notificationsQuery.error.status);

  useEffect(() => {
    if (unauthorized) onUnauthorized?.();
  }, [onUnauthorized, unauthorized]);

  return (
    <section className="notification-dropdown" id="notification-dropdown" role="dialog" aria-label="Notifications">
      <header className="notification-dropdown-header">
        <div>
          <h2>Notifications</h2>
          <span>{unreadCount} unread</span>
        </div>
        <button
          type="button"
          className="notification-dropdown-mark-all"
          onClick={() => markAllRead.mutate()}
          disabled={unreadCount === 0 || markAllRead.isPending}
        >
          <CheckCheck size={14} />
          {markAllRead.isPending ? 'Marking…' : 'Mark all read'}
        </button>
      </header>

      {notificationsQuery.isError ? (
        <div className="notification-dropdown-message" role="alert">
          <span>{unavailable ? 'Notifications are not available yet.' : 'Could not load notifications.'}</span>
          {!unavailable && (
            <button type="button" onClick={() => void notificationsQuery.refetch()}>
              <RotateCw size={13} /> Try again
            </button>
          )}
        </div>
      ) : notificationsQuery.isLoading ? (
        <p className="notification-dropdown-message" role="status">Loading notifications…</p>
      ) : notifications.length ? (
        <div className="notification-dropdown-list">
          {notifications.map((item) => (
            <article
              className={`notification-dropdown-item${item.read ? '' : ' is-unread'}`}
              key={item.id}
            >
              <Link
                to={notificationTarget(item, roles)}
                className="notification-dropdown-link"
                onClick={() => {
                  if (!item.read) markRead.mutate(item.id);
                  onClose();
                }}
              >
                <span className="notification-dropdown-item-heading">
                  <b>{item.title}</b>
                  <time dateTime={item.createdAt}>{formatNotificationDate(item.createdAt)}</time>
                </span>
                <span className="notification-dropdown-body">{item.body || 'There’s a new update for you.'}</span>
              </Link>
              {!item.read && (
                <button
                  type="button"
                  className="notification-dropdown-mark-read"
                  aria-label={`Mark as read: ${item.title}`}
                  title="Mark as read"
                  onClick={() => markRead.mutate(item.id)}
                  disabled={markRead.isPending}
                >
                  <Check size={14} />
                </button>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="notification-dropdown-empty">
          <Inbox size={20} />
          <p>You’re all caught up.</p>
        </div>
      )}

      {(markRead.isError || markAllRead.isError) && (
        <p className="notification-dropdown-error" role="alert">
          Could not update notifications. Please try again.
        </p>
      )}
    </section>
  );
}

function isSubmitterBookingNotification(item) {
  const linkPath = item.link?.split(/[?#]/, 1)[0];
  return item.entityType?.toLowerCase() === 'booking'
    || linkPath === '/my-submissions/bookings'
    || linkPath?.startsWith('/my-submissions/bookings/');
}

function formatNotificationDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(date);
}
