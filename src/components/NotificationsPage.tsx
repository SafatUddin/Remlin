import React, { useState, useEffect } from 'react';
import { listNotifications, getCachedNotifications, ApiNotification } from '../lib/api';
import DashboardHeader from './DashboardHeader';
import { MessageSquare, ShoppingBag, AlertCircle, Package, Clock, Bell, Check, ArrowUpRight } from 'lucide-react';

const NOTIFICATION_FILTERS = ['All notifications', 'Unread', 'Orders', 'Messages', 'Inventory'] as const;
type NotificationFilter = (typeof NOTIFICATION_FILTERS)[number];

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<ApiNotification[]>(() => getCachedNotifications() ?? []);
  const [readIds, setReadIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('read_notifications');
      if (saved) return new Set(JSON.parse(saved));
    } catch {
      // ignore
    }
    return new Set();
  });
  const [loading, setLoading] = useState<boolean>(() => getCachedNotifications() === null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState<NotificationFilter>('All notifications');

  // Listen for notification read and update events from other components
  useEffect(() => {
    const handleNotificationRead = (e: Event) => {
      const readId = (e as CustomEvent).detail;
      setReadIds((prev) => new Set(prev).add(readId));
    };
    const handleAllNotificationsRead = () => {
      setReadIds(new Set(notifications.map((n) => n.id)));
    };
    const handleNotificationsUpdated = (e: Event) => {
      const updated = (e as CustomEvent<ApiNotification[]>).detail;
      if (Array.isArray(updated)) {
        setNotifications(updated);
        setLoading(false);
      }
    };
    window.addEventListener('notification_read', handleNotificationRead);
    window.addEventListener('notification_all_read', handleAllNotificationsRead);
    window.addEventListener('shopmate_notifications_updated', handleNotificationsUpdated);
    return () => {
      window.removeEventListener('notification_read', handleNotificationRead);
      window.removeEventListener('notification_all_read', handleAllNotificationsRead);
      window.removeEventListener('shopmate_notifications_updated', handleNotificationsUpdated);
    };
  }, [notifications]);

  const loadNotifications = () => {
    listNotifications()
      .then(setNotifications)
      .catch((err) => console.error('Failed to load notifications:', err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (getCachedNotifications() === null) setLoading(true);
    loadNotifications();
    const interval = setInterval(loadNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  const unreadCount = notifications.filter((n) => !readIds.has(n.id)).length;

  const saveReadIds = (ids: Set<string>) => {
    try {
      localStorage.setItem('read_notifications', JSON.stringify(Array.from(ids)));
    } catch {
      // ignore
    }
  };

  const handleMarkAsRead = (id: string) => {
    const newReadIds = new Set(readIds).add(id);
    setReadIds(newReadIds);
    saveReadIds(newReadIds);
    window.dispatchEvent(new CustomEvent('notification_read', { detail: id }));
  };

  const handleMarkAllAsRead = () => {
    const newReadIds = new Set(notifications.map((n) => n.id));
    setReadIds(newReadIds);
    saveReadIds(newReadIds);
    window.dispatchEvent(new CustomEvent('notification_all_read'));
  };

  const handleNotificationClick = (n: ApiNotification) => {
    handleMarkAsRead(n.id);

    if (n.type === 'order') {
      window.dispatchEvent(new CustomEvent('shopmate_navigate', { detail: 'orders' }));
    } else if (n.type === 'message') {
      if (n.conversationId) {
        window.dispatchEvent(new CustomEvent('shopmate_open_conversation', { detail: n.conversationId }));
      }
      window.dispatchEvent(new CustomEvent('shopmate_navigate', { detail: 'inbox' }));
    } else if (n.type === 'inventory') {
      window.dispatchEvent(new CustomEvent('shopmate_navigate', { detail: 'catalog' }));
    }
  };

  const handleCustomerNameClick = (e: React.MouseEvent, n: ApiNotification) => {
    e.stopPropagation();
    handleMarkAsRead(n.id);

    if (n.conversationId || n.customerName || n.orderId) {
      window.dispatchEvent(
        new CustomEvent('shopmate_open_conversation', {
          detail: {
            conversationId: n.conversationId,
            orderId: n.orderId,
            customerName: n.customerName,
          },
        })
      );
      window.dispatchEvent(new CustomEvent('shopmate_navigate', { detail: 'inbox' }));
    }
  };

  function formatRelativeTime(iso: string | null): string {
    if (!iso) return '';
    const diffMs = Date.now() - new Date(iso).getTime();
    const minutes = Math.floor(diffMs / 60000);
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  }

  const getFilterCount = (filter: NotificationFilter) => {
    return notifications.filter((n) => {
      if (filter === 'Unread') return !readIds.has(n.id);
      if (filter === 'Orders') return n.type === 'order';
      if (filter === 'Messages') return n.type === 'message';
      if (filter === 'Inventory') return n.type === 'inventory';
      return true;
    }).length;
  };

  const filteredNotifications = notifications.filter((n) => {
    if (activeFilter === 'Unread' && readIds.has(n.id)) return false;
    if (activeFilter === 'Orders' && n.type !== 'order') return false;
    if (activeFilter === 'Messages' && n.type !== 'message') return false;
    if (activeFilter === 'Inventory' && n.type !== 'inventory') return false;

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      const matchTitle = n.title.toLowerCase().includes(q);
      const matchBody = n.body.toLowerCase().includes(q);
      const matchCustomer = (n.customerName || '').toLowerCase().includes(q);
      const matchPlatform = n.platform.toLowerCase().includes(q);
      const matchOrder = (n.orderId || '').toLowerCase().includes(q);
      if (!matchTitle && !matchBody && !matchCustomer && !matchPlatform && !matchOrder) return false;
    }
    return true;
  });

  const toSentenceCase = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return trimmed;
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
  };

  return (
    <div className="w-full flex-grow flex flex-col text-left">
      <DashboardHeader
        searchPlaceholder="Search notifications…"
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
      />

      <div className="w-full flex-grow space-y-5 p-4 sm:p-6 md:p-8">
        {/* Page header + filter row */}
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-3">
              <h1 className="font-sans font-bold text-[19px] text-white tracking-[-0.01em]">
                Notifications
              </h1>
              <span className="text-[13px] text-white/55 font-sans">
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
              </span>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                className="btn-glass px-3.5 py-1.5 text-[12.5px] font-medium text-white/85 hover:text-white rounded-xl transition-colors cursor-pointer shrink-0 inline-flex items-center gap-1.5"
              >
                <Check className="h-3.5 w-3.5 text-white/70" />
                Mark all read
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar shrink-0 flex-nowrap">
            {NOTIFICATION_FILTERS.map((f) => {
              const isActive = activeFilter === f;
              const count = getFilterCount(f);
              const isUnreadBadge = f === 'Unread' && count > 0;

              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => setActiveFilter(f)}
                  className={`text-[12.5px] font-sans px-3.5 py-1.5 rounded-full border shrink-0 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap backdrop-blur-md ${
                    isActive
                      ? 'bg-gradient-to-b from-white/18 to-white/8 border-white/30 text-white font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_4px_12px_rgba(0,0,0,0.35)]'
                      : 'bg-white/[0.03] border-white/[0.08] text-white/60 hover:text-white hover:bg-white/[0.08] hover:border-white/18'
                  }`}
                >
                  <span>{f}</span>
                  {count > 0 && (
                    <span
                      className={`text-[10.5px] font-semibold text-white px-1.5 py-0.5 rounded-full leading-none ${
                        isUnreadBadge
                          ? 'bg-gradient-to-b from-[#f4483a] to-[#c62212]'
                          : 'bg-white/15'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Single Obsidian glass surface with hairline-divided rows */}
        <div className="zone-b-grey2 overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-5 h-5 rounded-full border-2 border-white/20 border-t-white animate-spin" />
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
              <div className="w-11 h-11 rounded-full bg-white/[0.05] border border-white/10 flex items-center justify-center mb-3">
                <Bell className="h-5 w-5 text-white/45" />
              </div>
              <h4 className="font-sans font-semibold text-[14px] text-white mb-1">
                No matching notifications
              </h4>
              <p className="font-sans text-[13px] text-white/50 max-w-xs">
                {notifications.length === 0
                  ? 'New customer messages, orders, and stock alerts will appear here.'
                  : 'Try switching filters or clearing your search query.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {filteredNotifications.map((n) => {
                const isRead = readIds.has(n.id);
                const isComplaint = n.title.toLowerCase().includes('complaint');

                const iconClass =
                  n.type === 'order'
                    ? 'bg-[rgba(20,90,55,0.28)] border-[rgba(61,220,132,0.32)] text-[#7ff0b0]'
                    : isComplaint
                    ? 'bg-[rgba(96,20,14,0.32)] border-[rgba(244,72,58,0.35)] text-[#ff9d92]'
                    : n.type === 'message'
                    ? 'bg-white/[0.07] border-white/15 text-white/85'
                    : 'bg-[rgba(96,66,10,0.32)] border-[rgba(240,180,60,0.35)] text-[#ffcf6b]';

                return (
                  <div
                    key={n.id}
                    onClick={() => handleNotificationClick(n)}
                    className={`group relative flex items-start sm:items-center gap-3.5 px-4 sm:px-6 py-4 transition-colors cursor-pointer ${
                      isRead
                        ? 'hover:bg-white/[0.03]'
                        : 'bg-white/[0.025] hover:bg-white/[0.05]'
                    }`}
                  >
                    {/* Subtle unread rail indicator */}
                    {!isRead && (
                      <span
                        className="absolute left-0 top-3 bottom-3 w-[2px] rounded-r-full bg-white/80"
                        aria-hidden="true"
                      />
                    )}

                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 sm:mt-0 ${iconClass}`}
                    >
                      {n.type === 'message' ? (
                        isComplaint ? <AlertCircle className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />
                      ) : n.type === 'order' ? (
                        <ShoppingBag className="h-4 w-4" />
                      ) : (
                        <Package className="h-4 w-4" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`font-sans text-[14px] truncate ${
                            isRead ? 'font-medium text-white/75' : 'font-semibold text-white'
                          }`}
                        >
                          {toSentenceCase(n.title)}
                        </span>
                        {!isRead && (
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-white shrink-0"
                            title="Unread"
                          />
                        )}
                      </div>

                      <p className="font-sans text-[13px] text-white/65 leading-relaxed mt-0.5 truncate">
                        {n.type === 'order' && n.customerName ? (
                          <>
                            <button
                              type="button"
                              onClick={(e) => handleCustomerNameClick(e, n)}
                              title="Open customer conversation in Inbox"
                              className="text-white hover:underline underline-offset-2 cursor-pointer font-semibold transition-colors"
                            >
                              {n.customerName}
                            </button>
                            {' '}{n.body}
                          </>
                        ) : (
                          n.body
                        )}
                      </p>

                      {/* Mobile metadata row */}
                      <div className="flex sm:hidden items-center gap-2 mt-1.5 text-[11.5px] text-white/50">
                        <span className="capitalize">{n.platform}</span>
                        {n.type === 'order' && n.orderId && (
                          <>
                            <span className="text-white/25">·</span>
                            <span className="font-mono">#{n.orderId.slice(-8).toUpperCase()}</span>
                          </>
                        )}
                        {n.time && (
                          <>
                            <span className="text-white/25">·</span>
                            <span className="font-mono">{formatRelativeTime(n.time)}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Desktop right-aligned metadata column */}
                    <div className="hidden sm:flex items-center gap-4 shrink-0 ml-4">
                      <div className="flex items-center gap-2 text-[12px] text-white/50">
                        <span className="capitalize">{n.platform}</span>
                        {n.type === 'order' && n.orderId && (
                          <>
                            <span className="text-white/25">·</span>
                            <span className="font-mono text-white/55">
                              #{n.orderId.slice(-8).toUpperCase()}
                            </span>
                          </>
                        )}
                      </div>

                      {n.time && (
                        <div className="flex items-center gap-1.5 text-white/50 min-w-[64px] justify-end">
                          <Clock className="h-3 w-3 shrink-0" />
                          <span className="text-[12px] font-mono tabular-nums">
                            {formatRelativeTime(n.time)}
                          </span>
                        </div>
                      )}

                      <ArrowUpRight className="h-4 w-4 text-white/35 group-hover:text-white/80 transition-colors" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
