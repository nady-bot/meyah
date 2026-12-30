import { useRef, useState } from 'react';
import {
  Bell,
  Download,
  Minus,
  Moon,
  Plus,
  RefreshCw,
  Sun,
  Upload,
} from 'lucide-react';
import type { AppSettings, MaghribOverrideCache } from '../types/irrigation';
import { requestNotificationPermission } from '../utils/alarmEngine';
import { isNative } from '../utils/nativeAlarm';
import { AlarmToneCard } from './AlarmToneCard';
import { formatCairoDateShort, formatCairoTime12 } from '../utils/timeEngine';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  settings: AppSettings;
  maghribCache: MaghribOverrideCache;
  isOnline: boolean;
  isSyncingMaghrib: boolean;
  onUpdateSettings: (next: AppSettings) => void;
  onSyncMaghrib: () => void;
  onTestAlert: () => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => boolean;
}

export function SettingsView({
  settings,
  maghribCache,
  isOnline,
  isSyncingMaghrib,
  onUpdateSettings,
  onSyncMaghrib,
  onTestAlert,
  onExportBackup,
  onImportBackup,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [backupMsg, setBackupMsg] = useState<string>('');
  const [notifStatus, setNotifStatus] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'غير مدعومة';
    if (Notification.permission === 'granted') return 'مسموح بها';
    if (Notification.permission === 'denied') return 'محظورة من المتصفح';
    return 'غير مفعّلة بعد';
  });

  const handleRequestNotifications = async () => {
    const res = await requestNotificationPermission();
    if (res === 'granted') {
      setNotifStatus('مسموح بها');
      onUpdateSettings({
        ...settings,
        alerts: { ...settings.alerts, notificationsEnabled: true },
      });
    } else if (res === 'denied') {
      setNotifStatus('محظورة من المتصفح');
    } else {
      setNotifStatus('غير مدعومة');
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportBackup(String(reader.result ?? ''));
      setBackupMsg(
        ok ? 'تم استرجاع النسخة الاحتياطية بنجاح.' : 'ملف النسخة الاحتياطية غير صالح.'
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-4">
      {/* PWA Install card (hides automatically when installed) */}
      <PWAInstallButton />

      {/* Maghrib Table & Calibration */}
      <section className="rounded-2xl bg-white dark:bg-[#16211E] border border-[#E2E6E1] dark:border-[#24342F] p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold text-[#14201C] dark:text-[#EDF2F0]">
            مواقيت أذان المغرب وحساب التوقيت الغروبي
          </h2>
          <p className="mt-1 text-xs text-[#5B6B65] dark:text-[#9CB0A8] leading-relaxed">
            يعمل التطبيق بجدول سنوي مدمج (366 يوماً) بتوقيت القاهرة مع مراعاة التوقيت الصيفي والشتوي تلقائياً، ويتحدث عند توفر الإنترنت. الساعة 12:00 غروبي = بعد أذان المغرب بـ 5 دقائق بالضبط.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F5F7F4] dark:bg-[#111B18] p-3.5 text-xs">
          <div className="space-y-0.5">
            <div className="font-semibold text-[#14201C] dark:text-[#EDF2F0]">
              المصدر النشط: {maghribCache.sourceLabel}
            </div>
            <div className="text-[#5B6B65] dark:text-[#9CB0A8] tabular-nums">
              {maghribCache.lastSyncedAt
                ? `آخر تحديث: ${formatCairoDateShort(maghribCache.lastSyncedAt)} · ${formatCairoTime12(maghribCache.lastSyncedAt)}`
                : 'يعتمد حالياً على الجدول المدمج الدقيق'}
            </div>
          </div>

          <button
            type="button"
            onClick={onSyncMaghrib}
            disabled={!isOnline || isSyncingMaghrib}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0D6E6E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#095454] disabled:opacity-45 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncingMaghrib ? 'animate-spin' : ''}`} />
            <span>{isSyncingMaghrib ? 'جاري التحديث...' : isOnline ? 'تحديث الآن' : 'لا يوجد إنترنت'}</span>
          </button>
        </div>

        {/* Manual offset calibration */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div>
            <p className="text-sm font-semibold text-[#14201C] dark:text-[#EDF2F0]">
              تعديل يدوي لموعد المغرب (± دقائق)
            </p>
            <p className="text-xs text-[#5B6B65] dark:text-[#9CB0A8]">
              اضبط الفرق إذا كان أذان قريتك يتقدم أو يتأخر عن القاهرة بدقائق.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  maghribOffsetMinutes: Math.max(-60, settings.maghribOffsetMinutes - 1),
                })
              }
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] text-[#14201C] dark:text-[#EDF2F0] hover:bg-[#F2F5F2] dark:hover:bg-[#1E2C28]"
              aria-label="إنقاص دقيقة"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="min-w-[68px] text-center font-mono text-base font-bold text-[#B45309] dark:text-[#F59E0B] tabular-nums">
              {settings.maghribOffsetMinutes > 0
                ? `+${settings.maghribOffsetMinutes} د`
                : `${settings.maghribOffsetMinutes} د`}
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  maghribOffsetMinutes: Math.min(60, settings.maghribOffsetMinutes + 1),
                })
              }
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] text-[#14201C] dark:text-[#EDF2F0] hover:bg-[#F2F5F2] dark:hover:bg-[#1E2C28]"
              aria-label="زيادة دقيقة"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Alerts Settings */}
      <section className="rounded-2xl bg-white dark:bg-[#16211E] border border-[#E2E6E1] dark:border-[#24342F] p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-[#14201C] dark:text-[#EDF2F0]">
            التنبيهات وبداية مياه كل شخص
          </h2>
          <button
            type="button"
            onClick={onTestAlert}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D4DCD7] dark:border-[#2C3F39] px-3 py-1.5 text-xs font-semibold text-[#B45309] dark:text-[#F59E0B]"
          >
            <Bell className="h-3.5 w-3.5" />
            <span>اختبار</span>
          </button>
        </div>

        {isNative && <AlarmToneCard onChange={() => onUpdateSettings({ ...settings })} />}

        <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
          <span className="text-sm text-[#14201C] dark:text-[#EDF2F0]">
            التنبيه عند بداية مياه كل شخص رئيسي
          </span>
          <input
            type="checkbox"
            checked={settings.alerts.alertOnStart}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                alerts: { ...settings.alerts, alertOnStart: e.target.checked },
              })
            }
            className="h-5 w-5 accent-[#0D6E6E]"
          />
        </label>

        <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
          <span className="text-sm text-[#14201C] dark:text-[#EDF2F0]">
            التنبيه عند بداية كل اسم فرعي داخل المجموعة
          </span>
          <input
            type="checkbox"
            checked={settings.alerts.alertOnSubStart}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                alerts: { ...settings.alerts, alertOnSubStart: e.target.checked },
              })
            }
            className="h-5 w-5 accent-[#0D6E6E]"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 py-1.5">
          <span className="text-sm text-[#14201C] dark:text-[#EDF2F0]">
            تنبيه تحذيري قبل انتهاء الدور بـ
          </span>
          <select
            value={settings.alerts.warnBeforeEndMinutes}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                alerts: { ...settings.alerts, warnBeforeEndMinutes: Number(e.target.value) },
              })
            }
            className="min-h-[42px] rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] bg-[#FAFBF9] dark:bg-[#101916] px-3 py-1.5 text-sm font-semibold text-[#14201C] dark:text-[#EDF2F0]"
          >
            <option value={0}>معطّل</option>
            <option value={5}>5 دقائق</option>
            <option value={10}>10 دقائق</option>
            <option value={15}>15 دقيقة</option>
            <option value={30}>30 دقيقة</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <label className="flex items-center justify-between gap-2 rounded-xl bg-[#F5F7F4] dark:bg-[#111B18] px-3 py-2.5 text-sm cursor-pointer">
            <span>صوت الجرس</span>
            <input
              type="checkbox"
              checked={settings.alerts.soundEnabled}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  alerts: { ...settings.alerts, soundEnabled: e.target.checked },
                })
              }
              className="h-4 w-4 accent-[#0D6E6E]"
            />
          </label>
          <label className="flex items-center justify-between gap-2 rounded-xl bg-[#F5F7F4] dark:bg-[#111B18] px-3 py-2.5 text-sm cursor-pointer">
            <span>اهتزاز الهاتف</span>
            <input
              type="checkbox"
              checked={settings.alerts.vibrationEnabled}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  alerts: { ...settings.alerts, vibrationEnabled: e.target.checked },
                })
              }
              className="h-4 w-4 accent-[#0D6E6E]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EDF0EC] dark:border-[#20302B]">
          <div className="text-xs text-[#5B6B65] dark:text-[#9CB0A8]">
            إشعارات النظام: <strong className="text-[#14201C] dark:text-[#EDF2F0]">{notifStatus}</strong>
          </div>
          <button
            type="button"
            onClick={handleRequestNotifications}
            className="min-h-[40px] rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] px-3.5 py-2 text-xs font-semibold text-[#0D6E6E] dark:text-[#2DD4BF]"
          >
            تفعيل إذن الإشعارات
          </button>
        </div>
      </section>

      {/* Appearance & Display */}
      <section className="rounded-2xl bg-white dark:bg-[#16211E] border border-[#E2E6E1] dark:border-[#24342F] p-4 sm:p-5 space-y-3">
        <h2 className="font-display text-base font-bold text-[#14201C] dark:text-[#EDF2F0]">
          المظهر والعرض
        </h2>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onUpdateSettings({ ...settings, theme: 'light' })}
            className={`min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-colors ${
              settings.theme === 'light'
                ? 'bg-[#0D6E6E] border-[#0D6E6E] text-white'
                : 'border-[#D4DCD7] dark:border-[#2C3F39] text-[#4C5C56] dark:text-[#A6B7B1]'
            }`}
          >
            <Sun className="h-4 w-4" />
            <span>نهاري (للشمس)</span>
          </button>
          <button
            type="button"
            onClick={() => onUpdateSettings({ ...settings, theme: 'dark' })}
            className={`min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-colors ${
              settings.theme === 'dark'
                ? 'bg-[#0D6E6E] border-[#0D6E6E] text-white'
                : 'border-[#D4DCD7] dark:border-[#2C3F39] text-[#4C5C56] dark:text-[#A6B7B1]'
            }`}
          >
            <Moon className="h-4 w-4" />
            <span>ليلي (للري الليلي)</span>
          </button>
        </div>
      </section>

      {/* Offline Backup & Restore */}
      <section className="rounded-2xl bg-white dark:bg-[#16211E] border border-[#E2E6E1] dark:border-[#24342F] p-4 sm:p-5 space-y-3">
        <div>
          <h2 className="font-display text-base font-bold text-[#14201C] dark:text-[#EDF2F0]">
            النسخ الاحتياطي المحلي
          </h2>
          <p className="mt-1 text-xs text-[#5B6B65] dark:text-[#9CB0A8]">
            جميع خططك محفوظة على هاتفك دون إنترنت. يمكنك حفظ ملف نسخة احتياطية لنقل بياناتك لأي هاتف آخر.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onExportBackup}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] px-4 py-2.5 text-sm font-semibold text-[#14201C] dark:text-[#EDF2F0] hover:bg-[#F2F5F2] dark:hover:bg-[#1F2E2A]"
          >
            <Download className="h-4 w-4" />
            <span>تصدير نسخة احتياطية</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] px-4 py-2.5 text-sm font-semibold text-[#14201C] dark:text-[#EDF2F0] hover:bg-[#F2F5F2] dark:hover:bg-[#1F2E2A]"
          >
            <Upload className="h-4 w-4" />
            <span>استرجاع من ملف</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileImport}
            className="hidden"
          />
        </div>
        {backupMsg && (
          <p className="text-xs font-medium text-[#0D6E6E] dark:text-[#2DD4BF]">{backupMsg}</p>
        )}
      </section>
    </div>
  );
}
