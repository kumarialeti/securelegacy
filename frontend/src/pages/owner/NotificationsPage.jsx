import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, CheckCheck } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { apiClient } from '../../api/client';
import { useToast } from '../../components/Toast';
import { translateApiError } from '../../utils/apiError';

export function NotificationsPage({ navItems }) {
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const { addToast } = useToast();
  const { t, i18n } = useTranslation();

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/notifications');
      setItems(res.data.items);
      setUnreadCount(res.data.unread_count);
    } catch (err) {
      addToast(translateApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id) => {
    try {
      await apiClient.post(`/notifications/${id}/read`);
      load();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  const markAllRead = async () => {
    try {
      await apiClient.post('/notifications/read-all');
      addToast(t('notifications.markAllSuccess'), 'success');
      load();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  return (
    <AppShell title={t('notifications.title')} subtitle={t('notifications.subtitle')} navItems={navItems} unreadCount={unreadCount}>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-[#64748B]">{t('notifications.unreadCount', { count: unreadCount })}</p>
        {unreadCount > 0 && (
          <button onClick={markAllRead} className="enterprise-btn-secondary">
            <CheckCheck className="h-4 w-4" />
            <span>{t('notifications.markAllRead')}</span>
          </button>
        )}
      </div>

      <div className="enterprise-card divide-y divide-[#E2E8F0]">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#64748B]">{t('common.loading')}</div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <Bell className="h-8 w-8 text-[#64748B]/50 mx-auto" />
            <p className="mt-2 text-sm font-medium text-[#263445]">{t('notifications.emptyTitle')}</p>
          </div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex items-start justify-between gap-4 ${n.is_read ? 'bg-white' : 'bg-[#F7F9FB]'}`}
            >
              <div>
                <div className="flex items-center gap-2">
                  {!n.is_read && <span className="h-2 w-2 rounded-full bg-[#397F78]" />}
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#315A78]">
                    {t(`notificationCategories.${n.category}`, { defaultValue: n.category })}
                  </span>
                  <span className="text-[11px] text-[#64748B]">· {new Date(n.created_at).toLocaleString(i18n.language)}</span>
                </div>
                <p className="mt-1 text-sm font-semibold text-[#142B45]">{n.title}</p>
                <p className="mt-0.5 text-sm text-[#64748B]">{n.message}</p>
              </div>
              {!n.is_read && (
                <button
                  onClick={() => markRead(n.id)}
                  className="shrink-0 rounded border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#263445] hover:bg-white"
                >
                  {t('notifications.markRead')}
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </AppShell>
  );
}
