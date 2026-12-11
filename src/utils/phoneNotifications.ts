import { isFinancialReminderItem, LiveReminderItem } from './financeEngine';
import { ReminderSettings } from '../types';
import { toPersianDigits } from '../utils';

const SENT_NOTIF_STORAGE_KEY = 'minadent_sent_notif_log';
const COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6 hours per reminder item

export interface PhoneNotificationStatus {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  isIos: boolean;
  isStandalone: boolean;
  isCapacitorNative: boolean;
  canShowDirectly: boolean;
  statusText: string;
  statusLabel: string;
  hint: string;
}

export function getPhoneNotificationStatus(): PhoneNotificationStatus {
  if (typeof window === 'undefined') {
    return {
      supported: false,
      permission: 'unsupported',
      isIos: false,
      isStandalone: false,
      isCapacitorNative: false,
      canShowDirectly: false,
      statusText: 'محیط غیرمرورگر',
      statusLabel: 'غیرفعال',
      hint: 'در محیط سرور امکان نمایش اعلان گوشی وجود ندارد.',
    };
  }

  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone =
    Boolean((navigator as any).standalone) ||
    Boolean(window.matchMedia?.('(display-mode: standalone)').matches);
  const isCapacitorNative = Boolean((window as any).Capacitor?.isNativePlatform?.());
  const supported = 'Notification' in window;
  const permission: NotificationPermission | 'unsupported' = supported
    ? Notification.permission
    : 'unsupported';

  let statusText = 'آماده فعال‌سازی روی گوشی و دسکتاپ';
  let statusLabel = 'آماده اتصال';
  let hint = 'برای دریافت اعلان‌های زنده نوبت، لابراتوار و یادآوری‌ها دکمه فعال‌سازی یا تست را بزنید.';

  if (!supported && isIos && !isStandalone) {
    statusText = 'برای اعلان روی آیفون، ابتدا گزینه Add to Home Screen را بزنید';
    statusLabel = 'نیازمند نصب PWA در آیفون';
    hint = statusText;
  } else if (!supported) {
    statusText = 'این مرورگر از اعلان سیستمی پشتیبانی نمی‌کند';
    statusLabel = 'پشتیبانی نشده';
    hint = 'برای اعلان گوشی، برنامه را از طریق سافاری (Add to Home Screen) یا کروم باز کنید.';
  } else if (permission === 'denied') {
    statusText = 'مجوز اعلان در تنظیمات مرورگر یا گوشی مسدود شده است';
    statusLabel = 'مسدود شده';
    hint = 'در تنظیمات مرورگر یا گوشی مجوز Notifications را برای مینادنتال روی Allow قرار دهید.';
  } else if (permission === 'granted') {
    statusText = isStandalone || isCapacitorNative
      ? 'متصل به نوتیفیکیشن بومی گوشی (PWA / اپلیکیشن)'
      : 'متصل به نوتیفیکیشن سیستم و مرورگر';
    statusLabel = isStandalone || isCapacitorNative ? 'متصل به گوشی' : 'متصل';
    hint = 'اعلان‌های فوری بر اساس زمان‌بندی هوشمند و رعایت ساعت سکوت به دستگاه ارسال می‌شوند.';
  } else if (isIos && !isStandalone) {
    statusText = 'در آیفون برای دریافت نوتیفیکیشن، برنامه را به صفحه اصلی اضافه کنید (PWA)';
    statusLabel = 'نیازمند Add to Home Screen';
    hint = statusText;
  }

  return {
    supported,
    permission,
    isIos,
    isStandalone,
    isCapacitorNative,
    canShowDirectly: supported && permission === 'granted',
    statusText,
    statusLabel,
    hint,
  };
}

export function isWithinQuietHours(settings: ReminderSettings, nowDate = new Date()): boolean {
  if (!settings.quietHoursEnabled) return false;
  const start = Math.max(0, Math.min(23, Number(settings.quietStartHour ?? 22)));
  const end = Math.max(0, Math.min(23, Number(settings.quietEndHour ?? 8)));
  if (start === end) return false;
  const hour = nowDate.getHours();
  if (start < end) {
    return hour >= start && hour < end;
  }
  // Overnight quiet window (e.g. 22:00 -> 08:00)
  return hour >= start || hour < end;
}

export async function syncAppBadgeCount(count: number): Promise<void> {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as any;
  try {
    if (count > 0 && typeof nav.setAppBadge === 'function') {
      await nav.setAppBadge(count);
    } else if (count <= 0 && typeof nav.clearAppBadge === 'function') {
      await nav.clearAppBadge();
    }
  } catch {
    // Ignore unsupported badge API errors gracefully
  }
}

export async function sendPhoneNotificationPayload(payload: {
  title: string;
  body: string;
  tag?: string;
  url?: string;
  soundAndVibrateEnabled?: boolean;
}): Promise<'SW' | 'WEB' | 'NONE'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'NONE';
  if (Notification.permission !== 'granted') return 'NONE';

  if (payload.soundAndVibrateEnabled !== false && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate([120, 50, 120]);
    } catch {
      // Ignore vibration errors on unsupported devices
    }
  }

  const options: NotificationOptions & { vibrate?: number[]; renotify?: boolean; data?: any } = {
    body: payload.body,
    tag: payload.tag || 'minadental-reminder',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    dir: 'rtl',
    lang: 'fa-IR',
    silent: payload.soundAndVibrateEnabled === false,
    vibrate: payload.soundAndVibrateEnabled !== false ? [140, 60, 140] : undefined,
    data: { url: payload.url || '/reminders' },
  };

  try {
    if ('serviceWorker' in navigator && navigator.serviceWorker?.controller) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 800)),
      ]);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(payload.title, options);
        return 'SW';
      }
    }
  } catch {
    // Fallback to Web Notification below
  }

  try {
    const notif = new Notification(payload.title, options);
    notif.onclick = () => {
      try {
        window.focus();
        if (payload.url && window.location.pathname !== payload.url) {
          window.history.pushState({}, '', payload.url);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }
      } catch {
        // ignore
      }
      notif.close();
    };
    return 'WEB';
  } catch {
    return 'NONE';
  }
}

function readSentLog(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SENT_NOTIF_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSentLog(log: Record<string, number>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SENT_NOTIF_STORAGE_KEY, JSON.stringify(log));
  } catch {
    // ignore storage quota issues
  }
}

export async function dispatchSmartPhoneNotifications(params: {
  reminders: LiveReminderItem[];
  settings: ReminderSettings;
  canViewFinance: boolean;
  nowMs?: number;
}): Promise<number> {
  const { reminders, settings, canViewFinance, nowMs = Date.now() } = params;

  const visibleReminders = canViewFinance
    ? reminders
    : reminders.filter((r) => !isFinancialReminderItem(r));

  const urgentCount = visibleReminders.filter((r) => r.severity === 'URGENT').length;
  await syncAppBadgeCount(urgentCount || visibleReminders.length);

  if (!settings.browserNotificationsEnabled) return 0;
  if (typeof window === 'undefined' || !('Notification' in window)) return 0;
  if (Notification.permission !== 'granted') return 0;
  if (isWithinQuietHours(settings, new Date(nowMs))) return 0;

  const sentLog = readSentLog();
  // Prune expired log entries
  const prunedLog: Record<string, number> = {};
  for (const [k, ts] of Object.entries(sentLog)) {
    if (typeof ts === 'number' && nowMs - ts < COOLDOWN_MS) {
      prunedLog[k] = ts;
    }
  }

  const dueCandidates = visibleReminders.filter(
    (r) => (r.severity === 'URGENT' || r.daysDiff <= 0) && !prunedLog[r.id]
  );

  if (dueCandidates.length === 0) {
    writeSentLog(prunedLog);
    return 0;
  }

  let dispatched = 0;
  const topBatch = dueCandidates.slice(0, 3);
  for (const item of topBatch) {
    const channel = await sendPhoneNotificationPayload({
      title: `مینادنتال • ${item.title}`,
      body: `${item.subtitle} (${item.badgeText})`,
      tag: `md-rem-${item.id}`,
      url: item.actionRoute || '/reminders',
      soundAndVibrateEnabled: settings.soundAndVibrateEnabled,
    });
    if (channel !== 'NONE') {
      prunedLog[item.id] = nowMs;
      dispatched += 1;
    }
  }

  // Mark remaining due items in batch if digest is enabled so user isn't flooded
  if (dueCandidates.length > 3 && settings.digestEnabled !== false) {
    for (const extra of dueCandidates.slice(3)) {
      prunedLog[extra.id] = nowMs;
    }
  }

  writeSentLog(prunedLog);
  return dispatched;
}

export async function sendTestPhoneNotification(
  urgentCount: number,
  soundAndVibrateEnabled = true
): Promise<{ ok: boolean; channel: 'SW' | 'WEB' | 'NONE'; message: string }> {
  const status = getPhoneNotificationStatus();
  if (!status.supported) {
    return { ok: false, channel: 'NONE', message: status.statusText };
  }
  let perm = Notification.permission;
  if (perm === 'default') {
    perm = await Notification.requestPermission();
  }
  if (perm !== 'granted') {
    return {
      ok: false,
      channel: 'NONE',
      message: 'لطفاً دسترسی نوتیفیکیشن را در مرورگر یا تنظیمات گوشی تایید کنید.',
    };
  }
  const channel = await sendPhoneNotificationPayload({
    title: 'تست اعلان هوشمند مینادنتال',
    body:
      urgentCount > 0
        ? `سیستم اعلان گوشی متصل است · ${toPersianDigits(urgentCount)} مورد فوری آماده پیگیری دارید.`
        : 'اتصال نوتیفیکیشن گوشی و سرویس‌ورکر با موفقیت تایید شد.',
    tag: `md-test-${Date.now()}`,
    url: '/reminders',
    soundAndVibrateEnabled,
  });
  return channel !== 'NONE'
    ? { ok: true, channel, message: 'اعلان آزمایشی با موفقیت به دستگاه ارسال شد.' }
    : { ok: false, channel: 'NONE', message: 'ارسال اعلان در این مرورگر مسدود شده است.' };
}
