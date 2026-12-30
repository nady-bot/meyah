export type GhurubiPeriod = 'night' | 'day'; // night = ليلاً (بعد المغرب+5 بـ 12 ساعة), day = نهاراً (الـ 12 ساعة التالية)
export type TurnStatus = 'pending' | 'active' | 'completed';
export type ThemeMode = 'light' | 'dark';
export type NavTab = 'home' | 'people' | 'order' | 'plans' | 'settings';

export interface WeeklyStartRule {
  /** 0 = الأحد ... 6 = السبت */
  weekday: number;
  /** 1..12 (12 عند المغرب+5 لليلي، و12 بعده بـ 12 ساعة للنهاري) */
  hour12: number;
  /** 0..59 */
  minute: number;
  /** 'night' = ليلاً | 'day' = نهاراً */
  period: GhurubiPeriod;
}

export interface SubEntry {
  id: string;
  name: string;
  durationMinutes: number; // exact integer minutes > 0
  note?: string;
}

export interface TurnEntry {
  id: string;
  name: string;
  /** Used when subEntries is empty */
  durationMinutes: number;
  /** When non-empty, total duration is ALWAYS computed as the exact sum of subEntries */
  subEntries: SubEntry[];
  note?: string;
}

export interface IrrigationPlan {
  id: string;
  name: string;
  /** Weekly repeating Ghurubi start rule */
  weeklyRule: WeeklyStartRule;
  /** Last resolved/legacy start epoch ms (kept for backup compatibility) */
  startEpochMs: number;
  entries: TurnEntry[];
  createdAt: number;
  updatedAt: number;
}

export interface ComputedSubTurn {
  id: string;
  parentId: string;
  index: number;
  name: string;
  note?: string;
  durationMinutes: number;
  startEpochMs: number;
  endEpochMs: number;
  status: TurnStatus;
}

export interface ComputedTurn {
  id: string;
  index: number;
  name: string;
  note?: string;
  isGroup: boolean;
  durationMinutes: number;
  startEpochMs: number;
  endEpochMs: number;
  status: TurnStatus;
  subTurns: ComputedSubTurn[];
}

export interface ComputedSchedule {
  planId: string;
  /** Exact UTC epoch ms of the cycle start's Maghrib+5 anchor (12:00 ليلاً reference for the whole schedule) */
  anchorEpochMs: number;
  startEpochMs: number;
  endEpochMs: number;
  totalMinutes: number;
  turns: ComputedTurn[];
  activeTurn: ComputedTurn | null;
  activeSubTurn: ComputedSubTurn | null;
  nextTurn: ComputedTurn | null;
  nextSubTurn: ComputedSubTurn | null;
  progressPercent: number;
  state: TurnStatus;
  /** Exact remaining ms until the entire group finishes when active; 0 when pending or completed */
  totalRemainingMs: number;
}

export interface MaghribOverrideCache {
  /** Map of YYYY-MM-DD -> UTC epoch ms of Maghrib adhan */
  byDate: Record<string, number>;
  syncedYears: number[];
  lastSyncedAt: number | null;
  sourceLabel: string;
}

export interface AlertSettings {
  alertOnStart: boolean;
  alertOnSubStart: boolean;
  warnBeforeEndMinutes: number;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  notificationsEnabled: boolean;
}

export interface AppSettings {
  maghribOffsetMinutes: number;
  theme: ThemeMode;
  alerts: AlertSettings;
  showSubEntriesByDefault: boolean;
  keepScreenAwake: boolean;
}

export interface CairoDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
  ymd: string;
  md: string;
  isDST: boolean;
}

export interface GhurubiTimeParts {
  hour12: number;
  hour24: number;
  minute: number;
  second: number;
  period: GhurubiPeriod;
  periodLabel: string;
  anchorEpochMs: number;
  nextAnchorEpochMs: number;
  remainingToNextAnchorMs: number;
  cairoDate: CairoDateParts;
}

export interface CairoPopupTarget {
  name: string;
  parentName?: string;
  durationMinutes: number;
  startEpochMs: number;
  endEpochMs: number;
  anchorEpochMs?: number;
}
