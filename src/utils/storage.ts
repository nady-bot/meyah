import type {
  AppSettings,
  IrrigationPlan,
  MaghribOverrideCache,
} from '../types/irrigation';
import { epochMsToCairoParts, epochMsToGhurubi, getGhurubiAnchorEpochMs } from './timeEngine';
import type { WeeklyStartRule } from '../types/irrigation';

const KEYS = {
  PLANS: 'meyah_eldor_plans_v1',
  ACTIVE_PLAN_ID: 'meyah_eldor_active_plan_v1',
  SETTINGS: 'meyah_eldor_settings_v1',
  MAGHRIB_CACHE: 'meyah_eldor_maghrib_cache_v1',
  FIRED_ALERTS: 'meyah_eldor_fired_alerts_v1',
};

export const DEFAULT_SETTINGS: AppSettings = {
  maghribOffsetMinutes: 0,
  theme: 'light',
  showSubEntriesByDefault: false,
  keepScreenAwake: false,
  alerts: {
    alertOnStart: true,
    alertOnSubStart: true,
    warnBeforeEndMinutes: 10,
    soundEnabled: true,
    vibrationEnabled: true,
    notificationsEnabled: true,
  },
};

export const EMPTY_MAGHRIB_CACHE: MaghribOverrideCache = {
  byDate: {},
  syncedYears: [],
  lastSyncedAt: null,
  sourceLabel: 'الجدول المدمج (الهيئة المصرية للمساحة)',
};

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createStarterPlan(): IrrigationPlan {
  const now = Date.now();
  const todayParts = epochMsToCairoParts(now);
  const startMs = getGhurubiAnchorEpochMs(todayParts.ymd, null, 0);

  return {
    id: createId('plan'),
    name: 'دورة الري الأسبوعية',
    weeklyRule: {
      weekday: todayParts.weekday,
      hour12: 12,
      minute: 0,
      period: 'night',
    },
    startEpochMs: startMs,
    createdAt: now,
    updatedAt: now,
    entries: [
      {
        id: createId('t'),
        name: 'الحاج محمود سالم',
        durationMinutes: 150, // 2h 30m
        subEntries: [],
        note: 'أرض الحوض البحري',
      },
      {
        id: createId('t'),
        name: 'مجموعة ورثة عبد الله حسن',
        durationMinutes: 210,
        note: 'مسقى رقم 2',
        subEntries: [
          {
            id: createId('s'),
            name: 'أحمد عبد الله',
            durationMinutes: 90,
          },
          {
            id: createId('s'),
            name: 'إبراهيم عبد الله',
            durationMinutes: 75,
          },
          {
            id: createId('s'),
            name: 'سعيد عبد الله',
            durationMinutes: 45,
          },
        ],
      },
      {
        id: createId('t'),
        name: 'أبو كريم الشافعي',
        durationMinutes: 105,
        subEntries: [],
      },
      {
        id: createId('t'),
        name: 'رمضان علي حسين',
        durationMinutes: 50,
        subEntries: [],
        note: 'أرض البرسيم',
      },
    ],
  };
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function deriveWeeklyRule(plan: Partial<IrrigationPlan>): WeeklyStartRule {
  if (
    plan.weeklyRule &&
    typeof plan.weeklyRule.weekday === 'number' &&
    typeof plan.weeklyRule.hour12 === 'number' &&
    typeof plan.weeklyRule.minute === 'number' &&
    (plan.weeklyRule.period === 'night' || plan.weeklyRule.period === 'day')
  ) {
    return plan.weeklyRule;
  }
  const refMs = typeof plan.startEpochMs === 'number' ? plan.startEpochMs : Date.now();
  const c = epochMsToCairoParts(refMs);
  const g = epochMsToGhurubi(refMs, null, 0);
  return {
    weekday: c.weekday,
    hour12: g.hour12,
    minute: g.minute,
    period: g.period,
  };
}

export function loadPlans(): IrrigationPlan[] {
  const parsed = safeParse<IrrigationPlan[] | null>(localStorage.getItem(KEYS.PLANS), null);
  if (Array.isArray(parsed) && parsed.length > 0) {
    return parsed.map((p) => ({
      ...p,
      weeklyRule: deriveWeeklyRule(p),
      entries: Array.isArray(p.entries)
        ? p.entries.map((e) => ({
            ...e,
            subEntries: Array.isArray(e.subEntries) ? e.subEntries : [],
          }))
        : [],
    }));
  }
  const starter = createStarterPlan();
  savePlans([starter]);
  return [starter];
}

export function savePlans(plans: IrrigationPlan[]): void {
  try {
    localStorage.setItem(KEYS.PLANS, JSON.stringify(plans));
  } catch {
    // Storage quota exceeded - ignore gracefully
  }
}

export function loadActivePlanId(plans: IrrigationPlan[]): string {
  const saved = localStorage.getItem(KEYS.ACTIVE_PLAN_ID);
  if (saved && plans.some((p) => p.id === saved)) return saved;
  return plans[0]?.id ?? '';
}

export function saveActivePlanId(id: string): void {
  try {
    localStorage.setItem(KEYS.ACTIVE_PLAN_ID, id);
  } catch {
    // ignore
  }
}

export function loadSettings(): AppSettings {
  const parsed = safeParse<Partial<AppSettings>>(localStorage.getItem(KEYS.SETTINGS), {});
  return {
    ...DEFAULT_SETTINGS,
    ...parsed,
    alerts: {
      ...DEFAULT_SETTINGS.alerts,
      ...(parsed.alerts ?? {}),
    },
  };
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function loadMaghribCache(): MaghribOverrideCache {
  const parsed = safeParse<Partial<MaghribOverrideCache>>(
    localStorage.getItem(KEYS.MAGHRIB_CACHE),
    {}
  );
  return {
    byDate: parsed.byDate && typeof parsed.byDate === 'object' ? parsed.byDate : {},
    syncedYears: Array.isArray(parsed.syncedYears) ? parsed.syncedYears : [],
    lastSyncedAt: typeof parsed.lastSyncedAt === 'number' ? parsed.lastSyncedAt : null,
    sourceLabel:
      typeof parsed.sourceLabel === 'string'
        ? parsed.sourceLabel
        : EMPTY_MAGHRIB_CACHE.sourceLabel,
  };
}

export function saveMaghribCache(cache: MaghribOverrideCache): void {
  try {
    localStorage.setItem(KEYS.MAGHRIB_CACHE, JSON.stringify(cache));
  } catch {
    // ignore
  }
}

export function loadFiredAlertKeys(): Set<string> {
  const arr = safeParse<string[]>(localStorage.getItem(KEYS.FIRED_ALERTS), []);
  return new Set(Array.isArray(arr) ? arr.slice(-200) : []);
}

export function saveFiredAlertKeys(keys: Set<string>): void {
  try {
    localStorage.setItem(KEYS.FIRED_ALERTS, JSON.stringify(Array.from(keys).slice(-200)));
  } catch {
    // ignore
  }
}

export interface FullBackupPayload {
  app: 'meyah-eldor';
  version: 1;
  exportedAt: number;
  plans: IrrigationPlan[];
  activePlanId: string;
  settings: AppSettings;
}

export function buildBackupJSON(
  plans: IrrigationPlan[],
  activePlanId: string,
  settings: AppSettings
): string {
  const payload: FullBackupPayload = {
    app: 'meyah-eldor',
    version: 1,
    exportedAt: Date.now(),
    plans,
    activePlanId,
    settings,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJSON(text: string): FullBackupPayload | null {
  try {
    const obj = JSON.parse(text) as Partial<FullBackupPayload>;
    if (!obj || !Array.isArray(obj.plans) || obj.plans.length === 0) return null;
    const validPlans = obj.plans.filter(
      (p) => p && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.startEpochMs === 'number' && Array.isArray(p.entries)
    );
    if (validPlans.length === 0) return null;
    return {
      app: 'meyah-eldor',
      version: 1,
      exportedAt: typeof obj.exportedAt === 'number' ? obj.exportedAt : Date.now(),
      plans: validPlans,
      activePlanId: typeof obj.activePlanId === 'string' ? obj.activePlanId : validPlans[0].id,
      settings: obj.settings
        ? {
            ...DEFAULT_SETTINGS,
            ...obj.settings,
            alerts: { ...DEFAULT_SETTINGS.alerts, ...(obj.settings.alerts ?? {}) },
          }
        : DEFAULT_SETTINGS,
    };
  } catch {
    return null;
  }
}
