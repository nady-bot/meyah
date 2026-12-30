import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Bell,
  Clock,
  FolderKanban,
  Settings,
  Share2,
  UserPlus,
  X,
} from 'lucide-react';
import { CairoTimeModal } from './components/CairoTimeModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { EntryModal } from './components/EntryModal';
import { HomeView } from './components/HomeView';
import { OrderView } from './components/OrderView';
import { PeopleView } from './components/PeopleView';
import { PlansView } from './components/PlansView';
import { SettingsView } from './components/SettingsView';
import { ShareModal } from './components/ShareModal';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import type {
  AppSettings,
  CairoPopupTarget,
  IrrigationPlan,
  MaghribOverrideCache,
  NavTab,
  TurnEntry,
  WeeklyStartRule,
} from './types/irrigation';
import {
  acquireWakeLock,
  fireWaterAlert,
  unlockAudio,
  type WakeLockController,
} from './utils/alarmEngine';
import { computePlanSchedule } from './utils/scheduler';
import { isNative, syncAlarms, testAlarm } from './utils/nativeAlarm';
import { buildScheduleICS, downloadTextFile } from './utils/shareAndExport';
import {
  buildBackupJSON,
  createId,
  loadActivePlanId,
  loadFiredAlertKeys,
  loadMaghribCache,
  loadPlans,
  loadSettings,
  parseBackupJSON,
  saveActivePlanId,
  saveFiredAlertKeys,
  saveMaghribCache,
  savePlans,
  saveSettings,
} from './utils/storage';
import {
  epochMsToCairoParts,
  fetchCairoMaghribYear,
  formatGhurubiFromAnchor,
  getGhurubiAnchorEpochMs,
} from './utils/timeEngine';

interface AlertToast {
  id: string;
  title: string;
  body: string;
}

const NAV_ITEMS: { id: NavTab; label: string; Icon: typeof Clock }[] = [
  { id: 'home', label: 'الرئيسية', Icon: Clock },
  { id: 'people', label: 'الإضافة', Icon: UserPlus },
  { id: 'order', label: 'الترتيب', Icon: ArrowUpDown },
  { id: 'plans', label: 'الخطط', Icon: FolderKanban },
  { id: 'settings', label: 'الإعدادات', Icon: Settings },
];

export default function App() {
  const isOnline = useOnlineStatus();

  const [plans, setPlans] = useState<IrrigationPlan[]>(() => loadPlans());
  const [activePlanId, setActivePlanId] = useState<string>(() => {
    const initialPlans = loadPlans();
    return loadActivePlanId(initialPlans);
  });
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [maghribCache, setMaghribCache] = useState<MaghribOverrideCache>(() =>
    loadMaghribCache()
  );
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isSyncingMaghrib, setIsSyncingMaghrib] = useState(false);

  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TurnEntry | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [cairoTarget, setCairoTarget] = useState<CairoPopupTarget | null>(null);
  const [alertToast, setAlertToast] = useState<AlertToast | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<
    | { kind: 'entry'; id: string; name: string }
    | { kind: 'plan'; id: string; name: string }
    | null
  >(null);

  const firedAlertsRef = useRef<Set<string>>(loadFiredAlertKeys());
  const wakeLockRef = useRef<WakeLockController | null>(null);

  const activePlan = useMemo(
    () => plans.find((p) => p.id === activePlanId) ?? plans[0],
    [plans, activePlanId]
  );

  const schedule = useMemo(
    () =>
      computePlanSchedule(
        activePlan,
        nowMs,
        maghribCache,
        settings.maghribOffsetMinutes
      ),
    [activePlan, nowMs, maghribCache, settings.maghribOffsetMinutes]
  );

  // Unlock Web Audio on first user interaction
  useEffect(() => {
    const onFirstTouch = () => {
      unlockAudio();
      window.removeEventListener('pointerdown', onFirstTouch);
    };
    window.addEventListener('pointerdown', onFirstTouch, { passive: true });
    return () => window.removeEventListener('pointerdown', onFirstTouch);
  }, []);

  // Live 1-second tick for exact Ghurubi clock & countdown
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Sync theme class & browser theme-color
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', settings.theme === 'dark' ? '#0E1513' : '#0D6E6E');
    }
  }, [settings.theme]);

  // Persist offline
  useEffect(() => {
    savePlans(plans);
  }, [plans]);

  useEffect(() => {
    saveActivePlanId(activePlanId);
  }, [activePlanId]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveMaghribCache(maghribCache);
  }, [maghribCache]);

  // Manage Screen Wake Lock
  useEffect(() => {
    let cancelled = false;
    const syncWakeLock = async () => {
      if (settings.keepScreenAwake) {
        if (!wakeLockRef.current) {
          const lock = await acquireWakeLock();
          if (!cancelled) wakeLockRef.current = lock;
          else lock?.release().catch(() => {});
        }
      } else if (wakeLockRef.current) {
        await wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
    syncWakeLock();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && settings.keepScreenAwake) {
        wakeLockRef.current = null;
        syncWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [settings.keepScreenAwake]);

  // Auto-sync Cairo Maghrib times from official Egyptian Survey Authority (AlAdhan method=5) when online
  const syncMaghribYear = useCallback(async (force = false) => {
    if (!navigator.onLine) return;
    const currentCairo = epochMsToCairoParts(Date.now());
    const yearsToCheck =
      currentCairo.month >= 11
        ? [currentCairo.year, currentCairo.year + 1]
        : [currentCairo.year];

    const missing = force
      ? yearsToCheck
      : yearsToCheck.filter((y) => !maghribCache.syncedYears.includes(y));

    if (missing.length === 0) return;

    setIsSyncingMaghrib(true);
    try {
      const mergedDates: Record<string, number> = { ...maghribCache.byDate };
      const syncedSet = new Set(maghribCache.syncedYears);
      let updatedAny = false;

      for (const year of missing) {
        const fetched = await fetchCairoMaghribYear(year);
        if (fetched) {
          Object.assign(mergedDates, fetched);
          syncedSet.add(year);
          updatedAny = true;
        }
      }

      if (updatedAny) {
        setMaghribCache({
          byDate: mergedDates,
          syncedYears: Array.from(syncedSet).sort(),
          lastSyncedAt: Date.now(),
          sourceLabel: 'محدّث من الهيئة المصرية للمساحة',
        });
      }
    } finally {
      setIsSyncingMaghrib(false);
    }
  }, [maghribCache.byDate, maghribCache.syncedYears]);

  useEffect(() => {
    if (isOnline) syncMaghribYear(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  // Android: the system alarm clock rings even when the app is closed
  useEffect(() => {
    const sync = () => {
      if (document.visibilityState === 'visible') syncAlarms(activePlan, maghribCache, settings);
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [activePlan, maghribCache, settings]);

  // Exact start-of-water & pre-end warning alerts (Ghurubi message)
  useEffect(() => {
    // inside the Android app the native alarm does the ringing
    const alertCfg = isNative
      ? { ...settings.alerts, soundEnabled: false, vibrationEnabled: false }
      : settings.alerts;
    const offset = settings.maghribOffsetMinutes;

    const triggerOnce = (
      key: string,
      kind: 'start' | 'warning',
      title: string,
      body: string
    ) => {
      if (firedAlertsRef.current.has(key)) return;
      firedAlertsRef.current.add(key);
      saveFiredAlertKeys(firedAlertsRef.current);
      fireWaterAlert(alertCfg, kind, title, body);
      setAlertToast({ id: key, title, body });
    };

    for (const turn of schedule.turns) {
      if (
        alertCfg.alertOnStart &&
        nowMs >= turn.startEpochMs &&
        nowMs - turn.startEpochMs < 60000
      ) {
        const key = `start:${activePlan.id}:${turn.id}:${turn.startEpochMs}`;
        triggerOnce(
          key,
          'start',
          `بداية مياه: ${turn.name}`,
          `الساعة ${formatGhurubiFromAnchor(turn.startEpochMs, schedule.anchorEpochMs)}`
        );
      }

      if (alertCfg.alertOnSubStart && turn.subTurns.length > 0) {
        for (const sub of turn.subTurns) {
          if (nowMs >= sub.startEpochMs && nowMs - sub.startEpochMs < 60000) {
            const key = `sub:${activePlan.id}:${sub.id}:${sub.startEpochMs}`;
            triggerOnce(
              key,
              'start',
              `بداية مياه: ${sub.name}`,
              `ضمن مجموعة ${turn.name} · الساعة ${formatGhurubiFromAnchor(sub.startEpochMs, schedule.anchorEpochMs)}`
            );
          }
        }
      }

      if (alertCfg.warnBeforeEndMinutes > 0 && turn.status === 'active') {
        const warnMs = alertCfg.warnBeforeEndMinutes * 60000;
        const remaining = turn.endEpochMs - nowMs;
        if (remaining > 0 && remaining <= warnMs && turn.endEpochMs - turn.startEpochMs > warnMs) {
          const key = `warn:${activePlan.id}:${turn.id}:${turn.endEpochMs}:${alertCfg.warnBeforeEndMinutes}`;
          triggerOnce(
            key,
            'warning',
            `قرب انتهاء دور: ${turn.name}`,
            `متبقي ${alertCfg.warnBeforeEndMinutes} دقائق على نهاية المياه.`
          );
        }
      }
    }
  }, [nowMs, schedule.turns, activePlan.id, settings.alerts, settings.maghribOffsetMinutes, maghribCache]);

  // --- Handlers ---
  const updateActivePlan = (updater: (plan: IrrigationPlan) => IrrigationPlan) => {
    setPlans((prev) =>
      prev.map((p) =>
        p.id === activePlan.id ? { ...updater(p), updatedAt: Date.now() } : p
      )
    );
  };

  const handleUpdateWeeklyRule = (rule: WeeklyStartRule) => {
    updateActivePlan((p) => ({
      ...p,
      weeklyRule: rule,
    }));
  };

  const handleSaveEntry = (entry: TurnEntry) => {
    updateActivePlan((p) => {
      const exists = p.entries.some((e) => e.id === entry.id);
      return {
        ...p,
        entries: exists
          ? p.entries.map((e) => (e.id === entry.id ? entry : e))
          : [...p.entries, entry],
      };
    });
    setEntryModalOpen(false);
    setEditingEntry(null);
  };

  const handleSaveOrder = (newEntries: TurnEntry[]) => {
    updateActivePlan((p) => ({
      ...p,
      entries: newEntries,
    }));
  };

  const requestDeleteEntry = (entryId: string) => {
    const entry = activePlan.entries.find((e) => e.id === entryId);
    if (!entry) return;
    setDeleteConfirm({ kind: 'entry', id: entry.id, name: entry.name });
  };

  const requestDeletePlan = (planId: string) => {
    if (plans.length <= 1) return;
    const plan = plans.find((p) => p.id === planId);
    if (!plan) return;
    setDeleteConfirm({ kind: 'plan', id: plan.id, name: plan.name });
  };

  const executeConfirmedDelete = () => {
    if (!deleteConfirm) return;
    if (deleteConfirm.kind === 'entry') {
      updateActivePlan((p) => ({
        ...p,
        entries: p.entries.filter((e) => e.id !== deleteConfirm.id),
      }));
    } else if (deleteConfirm.kind === 'plan' && plans.length > 1) {
      const remaining = plans.filter((p) => p.id !== deleteConfirm.id);
      setPlans(remaining);
      if (activePlanId === deleteConfirm.id) setActivePlanId(remaining[0].id);
    }
    setDeleteConfirm(null);
  };

  const handleCreatePlan = (name: string) => {
    const todayParts = epochMsToCairoParts(Date.now());
    const anchor = getGhurubiAnchorEpochMs(
      todayParts.ymd,
      maghribCache,
      settings.maghribOffsetMinutes
    );
    const created: IrrigationPlan = {
      id: createId('plan'),
      name,
      weeklyRule: {
        weekday: todayParts.weekday,
        hour12: 12,
        minute: 0,
        period: 'night',
      },
      startEpochMs: anchor,
      entries: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setPlans((prev) => [created, ...prev]);
    setActivePlanId(created.id);
    setActiveTab('home');
  };

  const handleDuplicatePlan = (id: string) => {
    const source = plans.find((p) => p.id === id);
    if (!source) return;
    const copy: IrrigationPlan = {
      ...source,
      id: createId('plan'),
      name: `${source.name} (نسخة)`,
      weeklyRule: { ...source.weeklyRule },
      entries: source.entries.map((e) => ({
        ...e,
        id: createId('t'),
        subEntries: e.subEntries.map((s) => ({ ...s, id: createId('s') })),
      })),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setPlans((prev) => [copy, ...prev]);
    setActivePlanId(copy.id);
  };

  const handleRenamePlan = (id: string, name: string) => {
    setPlans((prev) =>
      prev.map((p) => (p.id === id ? { ...p, name, updatedAt: Date.now() } : p))
    );
  };

  const handleTestAlert = () => {
    if (isNative) {
      const show = (body: string) => setAlertToast({ id: `test_${Date.now()}`, title: 'تجربة المنبه', body });
      testAlarm().then(show).catch((e) => show(`تعذّر تسجيل المنبه: ${e?.message ?? e}`));
      return;
    }
    unlockAudio();
    fireWaterAlert(
      settings.alerts,
      'start',
      'اختبار تنبيه بداية المياه',
      'التنبيه الصوتي والاهتزاز يعملان بشكل سليم.'
    );
    setAlertToast({
      id: `test_${Date.now()}`,
      title: 'اختبار تنبيه بداية المياه',
      body: 'التنبيه الصوتي والاهتزاز يعملان بشكل سليم.',
    });
  };

  const handleExportICS = () => {
    const ics = buildScheduleICS(
      activePlan,
      schedule,
      maghribCache,
      settings.maghribOffsetMinutes,
      settings.alerts.warnBeforeEndMinutes
    );
    downloadTextFile(
      `${activePlan.name.replace(/\s+/g, '_')}_منبهات_الري.ics`,
      ics,
      'text/calendar;charset=utf-8'
    );
  };

  const handleExportBackup = () => {
    const json = buildBackupJSON(plans, activePlanId, settings);
    downloadTextFile('meyah-eldor-backup.json', json, 'application/json;charset=utf-8');
  };

  const handleImportBackup = (text: string): boolean => {
    const parsed = parseBackupJSON(text);
    if (!parsed) return false;
    setPlans(parsed.plans);
    setActivePlanId(
      parsed.plans.some((p) => p.id === parsed.activePlanId)
        ? parsed.activePlanId
        : parsed.plans[0].id
    );
    setSettings(parsed.settings);
    return true;
  };

  return (
    <div className="min-h-screen bg-[#F7F8F6] dark:bg-[#0E1513] text-[#14201C] dark:text-[#EDF2F0] flex flex-col">
      {/* Clean 3-zone Top Header */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-[#121B18]/95 backdrop-blur-md border-b border-[#E2E6E1] dark:border-[#21302B] pt-safe">
        <div className="max-w-5xl mx-auto h-full px-4 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="font-display text-lg font-bold tracking-tight text-[#0D6E6E] dark:text-[#2DD4BF] whitespace-nowrap shrink-0"
          >
            مياه الدور
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {NAV_ITEMS.map(({ id, label }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    active
                      ? 'border-[#0D6E6E] dark:border-[#2DD4BF] text-[#14201C] dark:text-white font-semibold'
                      : 'border-transparent text-[#5B6B65] dark:text-[#9CB0A8] hover:text-[#14201C] dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D6E6E] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#095454] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Share2 className="h-4 w-4 shrink-0" />
              <span>مشاركة</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-3.5 sm:px-6 pt-4 pb-24 md:pb-10 space-y-4">
        {/* In-app alert toast */}
        {alertToast && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-2xl bg-[#FFF7ED] dark:bg-[#291F11] border border-[#F59E0B]/50 px-4 py-3 text-sm"
          >
            <div className="flex items-start gap-2.5">
              <Bell className="h-5 w-5 text-[#B45309] dark:text-[#F59E0B] shrink-0 mt-0.5" />
              <div>
                <p className="font-display font-bold text-[#78350F] dark:text-[#FEF3C7]">
                  {alertToast.title}
                </p>
                <p className="text-xs text-[#92400E] dark:text-[#FCD34D] mt-0.5 tabular-nums">
                  {alertToast.body}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAlertToast(null)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#92400E] dark:text-[#FCD34D] hover:bg-[#FDE68A]/40 shrink-0"
              aria-label="إغلاق التنبيه"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Active Plan Title Row on home/people/order tabs */}
        {(activeTab === 'home' || activeTab === 'people' || activeTab === 'order') && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <span className="font-display text-sm sm:text-base font-bold text-[#31423C] dark:text-[#C5D3CD] truncate">
              {activePlan.name}
            </span>
            {plans.length > 1 && (
              <button
                type="button"
                onClick={() => setActiveTab('plans')}
                className="text-xs font-semibold text-[#0D6E6E] dark:text-[#2DD4BF] hover:underline whitespace-nowrap"
              >
                تبديل الخطة ({plans.length})
              </button>
            )}
          </div>
        )}

        {activeTab === 'home' && (
          <HomeView
            plan={activePlan}
            schedule={schedule}
            nowMs={nowMs}
            settings={settings}
            maghribCache={maghribCache}
            onUpdateWeeklyRule={handleUpdateWeeklyRule}
            onShowCairoTime={setCairoTarget}
            onToggleWakeLock={() =>
              setSettings((prev) => ({
                ...prev,
                keepScreenAwake: !prev.keepScreenAwake,
              }))
            }
            onTestAlert={handleTestAlert}
            onExportICS={handleExportICS}
          />
        )}

        {activeTab === 'people' && (
          <PeopleView
            plan={activePlan}
            schedule={schedule}
            onAddEntry={() => {
              setEditingEntry(null);
              setEntryModalOpen(true);
            }}
            onEditEntry={(entry) => {
              setEditingEntry(entry);
              setEntryModalOpen(true);
            }}
            onDeleteEntry={requestDeleteEntry}
            onShowCairoTime={setCairoTarget}
          />
        )}

        {activeTab === 'order' && (
          <OrderView
            plan={activePlan}
            nowMs={nowMs}
            maghribCache={maghribCache}
            maghribOffsetMinutes={settings.maghribOffsetMinutes}
            onSaveOrder={handleSaveOrder}
            onShowCairoTime={setCairoTarget}
          />
        )}

        {activeTab === 'plans' && (
          <PlansView
            plans={plans}
            activePlanId={activePlan.id}
            nowMs={nowMs}
            maghribCache={maghribCache}
            maghribOffsetMinutes={settings.maghribOffsetMinutes}
            onSelectPlan={(id) => {
              setActivePlanId(id);
              setActiveTab('home');
            }}
            onCreatePlan={handleCreatePlan}
            onRenamePlan={handleRenamePlan}
            onDuplicatePlan={handleDuplicatePlan}
            onDeletePlan={requestDeletePlan}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            maghribCache={maghribCache}
            isOnline={isOnline}
            isSyncingMaghrib={isSyncingMaghrib}
            onUpdateSettings={setSettings}
            onSyncMaghrib={() => syncMaghribYear(true)}
            onTestAlert={handleTestAlert}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (5 thumb-friendly tabs) */}
      <nav
        aria-label="التنقل الرئيسي"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#121B18]/95 backdrop-blur-md border-t border-[#E2E6E1] dark:border-[#21302B] pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center h-full gap-1 transition-colors ${
                  active
                    ? 'text-[#0D6E6E] dark:text-[#2DD4BF] font-bold'
                    : 'text-[#5B6B65] dark:text-[#8CA098]'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[11px] leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Non-intrusive offline indicator */}
      {!isOnline && (
        <div className="fixed bottom-20 md:bottom-4 left-3 z-40 rounded-lg bg-[#92400E] px-3 py-1.5 text-[11px] font-semibold text-white shadow-md">
          وضع عدم الاتصال — يعمل التطبيق بالكامل دون إنترنت
        </div>
      )}

      {/* Per-person Cairo Time Popup */}
      {cairoTarget && (
        <CairoTimeModal
          target={cairoTarget}
          maghribCache={maghribCache}
          maghribOffsetMinutes={settings.maghribOffsetMinutes}
          onClose={() => setCairoTarget(null)}
        />
      )}

      {/* Entry Add/Edit Modal */}
      {entryModalOpen && (
        <EntryModal
          initialEntry={editingEntry}
          onSave={handleSaveEntry}
          onClose={() => {
            setEntryModalOpen(false);
            setEditingEntry(null);
          }}
        />
      )}

      {/* Share & Export Modal */}
      {shareModalOpen && (
        <ShareModal
          plan={activePlan}
          schedule={schedule}
          maghribCache={maghribCache}
          maghribOffsetMinutes={settings.maghribOffsetMinutes}
          warnBeforeEndMinutes={settings.alerts.warnBeforeEndMinutes}
          onClose={() => setShareModalOpen(false)}
        />
      )}

      {/* Warning Confirmation Modal for ALL deletes */}
      {deleteConfirm && (
        <ConfirmDeleteModal
          title={
            deleteConfirm.kind === 'plan'
              ? 'تحذير: حذف خطة ري بالكامل'
              : 'تحذير: حذف دور ري'
          }
          itemName={deleteConfirm.name}
          message={
            deleteConfirm.kind === 'plan'
              ? 'سيتم حذف هذه الخطة وجميع الأسماء والمواعيد المسجلة بداخلها نهائياً ولا يمكن التراجع عن ذلك.'
              : 'سيتم حذف هذا الشخص وجميع الأسماء الفرعية التابعة له (إن وجدت)، وإعادة حساب مواعيد باقي الدورة تلقائياً.'
          }
          onConfirm={executeConfirmedDelete}
          onCancel={() => setDeleteConfirm(null)}
        />
      )}
    </div>
  );
}
