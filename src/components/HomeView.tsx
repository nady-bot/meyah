import { useState } from 'react';
import {
  Bell,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  Clock,
  Pencil,
  SunMedium,
} from 'lucide-react';
import type {
  AppSettings,
  CairoPopupTarget,
  ComputedSchedule,
  GhurubiPeriod,
  IrrigationPlan,
  MaghribOverrideCache,
  WeeklyStartRule,
} from '../types/irrigation';
import {
  ARABIC_WEEKDAYS_ORDER,
  formatCairoDateFull,
  formatCairoDateShort,
  formatCountdownMs,
  formatDurationMinutes,
  formatDurationVerbose,
  formatGhurubiDigits,
  formatGhurubiFromAnchor,
  formatWeeklyRuleLabel,
} from '../utils/timeEngine';

interface HomeViewProps {
  plan: IrrigationPlan;
  schedule: ComputedSchedule;
  nowMs: number;
  settings: AppSettings;
  maghribCache: MaghribOverrideCache | null;
  onUpdateWeeklyRule: (rule: WeeklyStartRule) => void;
  onShowCairoTime: (target: CairoPopupTarget) => void;
  onToggleWakeLock: () => void;
  onTestAlert: () => void;
  onExportICS: () => void;
}

function pad2(n: number): string {
  return String(Math.floor(Math.abs(n))).padStart(2, '0');
}

export function HomeView({
  plan,
  schedule,
  nowMs,
  settings,
  maghribCache,
  onUpdateWeeklyRule,
  onShowCairoTime,
  onToggleWakeLock,
  onTestAlert,
  onExportICS,
}: HomeViewProps) {
  const offset = settings.maghribOffsetMinutes;
  const [editingStart, setEditingStart] = useState(false);
  // Always collapsed by default — user expands any group with its arrow button
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const ghurubiNow = formatGhurubiDigits(nowMs, maghribCache, offset);
  const active = schedule.activeTurn;
  const activeSub = schedule.activeSubTurn;
  const currentFocus = activeSub ?? active;
  const nextFocus = schedule.nextSubTurn ?? schedule.nextTurn;
  const isActive = schedule.state === 'active';

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-4">
      {/* Primary Hero: Clean single surface — Ghurubi Clock + Total Remaining Countdown */}
      <section className="rounded-2xl bg-white dark:bg-[#16211E] border border-[#E2E6E1] dark:border-[#24342F] overflow-hidden">
        {/* Subtle top date bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-[#EDF0EC] dark:border-[#20302B] text-xs text-[#5B6B65] dark:text-[#9CB0A8]">
          <span className="font-display font-semibold text-[#14201C] dark:text-[#EDF2F0]">
            {formatCairoDateFull(nowMs)}
          </span>
          <span className="tabular-nums">
            المتبقي على 12:00 ليلاً: {ghurubiNow.remainingText}
          </span>
        </div>

        {/* Focal Live Ghurubi Clock */}
        <div className="px-5 pt-7 pb-6 text-center">
          <div className="text-xs font-semibold text-[#92400E] dark:text-[#FBBF24]">
            الساعة الآن · {ghurubiNow.periodLabel}
          </div>
          <div
            dir="ltr"
            className="mt-2 inline-flex items-baseline gap-1.5 font-mono tabular-nums text-[#14201C] dark:text-[#FEF3C7]"
          >
            <span className="text-6xl sm:text-7xl font-bold tracking-tight leading-none">
              {ghurubiNow.time}
            </span>
            <span className="text-2xl sm:text-3xl font-semibold text-[#B45309] dark:text-[#F59E0B]">
              :{ghurubiNow.seconds}
            </span>
          </div>
        </div>

        {/* Integrated Group Total Remaining Countdown (no nested card border) */}
        <div className="px-5 py-4 bg-[#F6F9F8] dark:bg-[#111C19] border-t border-[#E6EDE9] dark:border-[#20302B]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-center sm:text-right">
            <div>
              <p className="text-xs font-semibold text-[#0D6E6E] dark:text-[#2DD4BF]">
                المتبقي للمجموعة كلها لنخلص
              </p>
              <p className="text-[11px] text-[#5B6B65] dark:text-[#9CB0A8] mt-0.5">
                {isActive
                  ? `الدورة شغالة الآن · اكتمل ${Math.round(schedule.progressPercent)}%`
                  : schedule.state === 'pending'
                  ? 'الدورة لم تبدأ بعد'
                  : 'انتهت الدورة'}
              </p>
            </div>
            <div
              dir="ltr"
              className={`font-mono text-3xl sm:text-4xl font-bold tracking-tight tabular-nums leading-none ${
                isActive
                  ? 'text-[#0D6E6E] dark:text-[#2DD4BF]'
                  : 'text-[#84948D] dark:text-[#5F736B]'
              }`}
            >
              {formatCountdownMs(schedule.totalRemainingMs, true)}
            </div>
          </div>

          {isActive && (
            <div className="mt-3 h-2 w-full rounded-full bg-[#DCE6E2] dark:bg-[#20322C] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#0D6E6E] dark:bg-[#2DD4BF] transition-[width] duration-300"
                style={{ width: `${schedule.progressPercent}%` }}
              />
            </div>
          )}
        </div>

        {/* Unified 3-column hairline summary strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-[#EDF0EC] dark:divide-[#20302B] border-t border-[#EDF0EC] dark:border-[#20302B]">
          {/* Total Hours & Minutes */}
          <div className="px-5 py-3.5 flex sm:flex-col items-center sm:items-start justify-between gap-2">
            <span className="text-xs text-[#5B6B65] dark:text-[#9CB0A8]">العدد الكلي</span>
            <div className="text-left sm:text-right">
              <div className="font-display text-sm sm:text-base font-bold text-[#14201C] dark:text-[#EDF2F0] tabular-nums">
                {formatDurationVerbose(schedule.totalMinutes)}
              </div>
              <div className="text-[11px] text-[#6A7B74] dark:text-[#8CA098] tabular-nums">
                {schedule.turns.length} أدوار
              </div>
            </div>
          </div>

          {/* Weekly Start Rule */}
          <div className="px-5 py-3.5 flex sm:flex-col items-center sm:items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#5B6B65] dark:text-[#9CB0A8]">البداية</span>
              <button
                type="button"
                onClick={() => setEditingStart((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#92400E] dark:text-[#FBBF24] hover:underline"
              >
                <Pencil className="h-3 w-3" />
                <span>{editingStart ? 'إغلاق' : 'تعديل'}</span>
              </button>
            </div>
            <div className="text-left sm:text-right">
              <div className="font-display text-sm sm:text-base font-bold text-[#92400E] dark:text-[#FBBF24] tabular-nums">
                {formatWeeklyRuleLabel(plan.weeklyRule)}
              </div>
              <div className="text-[11px] text-[#6A7B74] dark:text-[#8CA098] tabular-nums">
                {formatCairoDateShort(schedule.startEpochMs)}
              </div>
            </div>
          </div>

          {/* Expected End */}
          <div className="px-5 py-3.5 flex sm:flex-col items-center sm:items-start justify-between gap-2">
            <span className="text-xs text-[#5B6B65] dark:text-[#9CB0A8]">النهاية المتوقعة</span>
            <div className="text-left sm:text-right">
              <div className="font-mono text-sm sm:text-base font-bold text-[#0D6E6E] dark:text-[#2DD4BF] tabular-nums">
                {schedule.turns.length > 0
                  ? formatGhurubiFromAnchor(schedule.endEpochMs, schedule.anchorEpochMs)
                  : '—'}
              </div>
              <div className="text-[11px] text-[#6A7B74] dark:text-[#8CA098] tabular-nums">
                {schedule.turns.length > 0 ? formatCairoDateShort(schedule.endEpochMs) : '—'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Collapsible Weekly Start Editor */}
      {editingStart && (
        <section className="rounded-2xl bg-white dark:bg-[#16211E] border border-[#E7C99E] dark:border-[#4F3B1F] p-4 sm:p-5 space-y-3">
          <h2 className="font-display text-sm font-bold text-[#14201C] dark:text-[#EDF2F0]">
            ضبط بداية الدورة الأسبوعية
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-[#5B6B65] dark:text-[#9CB0A8] mb-1">اليوم</label>
              <select
                value={plan.weeklyRule.weekday}
                onChange={(e) =>
                  onUpdateWeeklyRule({ ...plan.weeklyRule, weekday: Number(e.target.value) })
                }
                className="w-full min-h-[44px] rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] bg-[#FAFBF9] dark:bg-[#101916] px-3 py-2 text-sm font-semibold text-[#14201C] dark:text-[#EDF2F0]"
              >
                {ARABIC_WEEKDAYS_ORDER.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#5B6B65] dark:text-[#9CB0A8] mb-1">الساعة</label>
              <select
                value={plan.weeklyRule.hour12}
                onChange={(e) =>
                  onUpdateWeeklyRule({ ...plan.weeklyRule, hour12: Number(e.target.value) })
                }
                className="w-full min-h-[44px] rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] bg-[#FAFBF9] dark:bg-[#101916] px-3 py-2 text-sm font-mono tabular-nums text-[#14201C] dark:text-[#EDF2F0]"
              >
                {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((h) => (
                  <option key={h} value={h}>
                    {pad2(h)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#5B6B65] dark:text-[#9CB0A8] mb-1">الدقيقة</label>
              <input
                type="number"
                min={0}
                max={59}
                inputMode="numeric"
                value={plan.weeklyRule.minute}
                onChange={(e) =>
                  onUpdateWeeklyRule({
                    ...plan.weeklyRule,
                    minute: Math.max(0, Math.min(59, Number(e.target.value) || 0)),
                  })
                }
                className="w-full min-h-[44px] rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] bg-[#FAFBF9] dark:bg-[#101916] px-3 py-2 text-sm font-mono tabular-nums text-[#14201C] dark:text-[#EDF2F0]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#5B6B65] dark:text-[#9CB0A8] mb-1">الفترة</label>
              <select
                value={plan.weeklyRule.period}
                onChange={(e) =>
                  onUpdateWeeklyRule({
                    ...plan.weeklyRule,
                    period: e.target.value as GhurubiPeriod,
                  })
                }
                className="w-full min-h-[44px] rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] bg-[#FAFBF9] dark:bg-[#101916] px-3 py-2 text-sm font-semibold text-[#14201C] dark:text-[#EDF2F0]"
              >
                <option value="night">ليلاً</option>
                <option value="day">نهاراً</option>
              </select>
            </div>
          </div>
          <p className="text-xs text-[#7A5B36] dark:text-[#C4A882]">
            12:00 ليلاً = بعد أذان المغرب بـ 5 دقائق (الـ 12 ساعة الأولى ليلاً، والتالية نهاراً).
          </p>
        </section>
      )}

      {/* Active Turn Card (shown only while watering is live) */}
      {isActive && currentFocus && (
        <section className="rounded-2xl bg-[#EEF8F6] dark:bg-[#132924] border border-[#0D6E6E]/35 dark:border-[#2DD4BF]/35 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#0D6E6E] dark:text-[#2DD4BF]">
                يسقي الآن
              </p>
              <div className="mt-0.5 flex items-center gap-1.5">
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#14201C] dark:text-[#EDF2F0] truncate">
                  {active ? active.name : currentFocus.name}
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    onShowCairoTime({
                      name: active ? active.name : currentFocus.name,
                      durationMinutes: active ? active.durationMinutes : currentFocus.durationMinutes,
                      startEpochMs: active ? active.startEpochMs : currentFocus.startEpochMs,
                      endEpochMs: active ? active.endEpochMs : currentFocus.endEpochMs,
                      anchorEpochMs: schedule.anchorEpochMs,
                    })
                  }
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#0D6E6E] dark:text-[#2DD4BF] hover:bg-white/60 dark:hover:bg-[#1B3A33]"
                  aria-label="عرض بتوقيت القاهرة"
                  title="عرض بتوقيت القاهرة"
                >
                  <Clock className="h-4 w-4" />
                </button>
              </div>
              {nextFocus && (
                <p className="text-xs text-[#43605B] dark:text-[#9CBAB4] mt-0.5">
                  التالي: <strong className="text-[#14201C] dark:text-[#EDF2F0]">{schedule.nextTurn?.name ?? nextFocus.name}</strong>
                </p>
              )}
            </div>

            <div className="text-left">
              <p className="text-[11px] text-[#43605B] dark:text-[#9CBAB4]">متبقي لهذا الدور</p>
              <div
                dir="ltr"
                className="font-mono text-2xl sm:text-3xl font-bold text-[#0D6E6E] dark:text-[#2DD4BF] tabular-nums"
              >
                {formatCountdownMs(Math.max(0, (active ?? currentFocus).endEpochMs - nowMs), true)}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Clean Schedule Overview List (sub-entries collapsed behind arrow button) */}
      {schedule.turns.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-[#16211E] border border-[#E2E6E1] dark:border-[#24342F] overflow-hidden">
          <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-[#EDF0EC] dark:border-[#20302B]">
            <h2 className="font-display text-sm font-bold text-[#14201C] dark:text-[#EDF2F0]">
              مواعيد الدورة
            </h2>
            <span className="text-[11px] text-[#6A7B74] dark:text-[#8CA098]">
              أيقونة الساعة لعرض توقيت القاهرة
            </span>
          </div>

          <div className="divide-y divide-[#EDF0EC] dark:divide-[#20302B]">
            {schedule.turns.map((turn, idx) => {
              const startDay = formatCairoDateShort(turn.startEpochMs);
              const endDay = formatCairoDateShort(turn.endEpochMs);
              const expanded = Boolean(expandedGroups[turn.id]);
              const turnActive = turn.status === 'active';

              return (
                <div
                  key={turn.id}
                  className={turnActive ? 'bg-[#EEF8F6]/70 dark:bg-[#132924]/70' : ''}
                >
                  <div className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold tabular-nums ${
                          turnActive
                            ? 'bg-[#0D6E6E] text-white'
                            : 'bg-[#EEF2EE] dark:bg-[#1E2E2A] text-[#31423C] dark:text-[#C5D3CD]'
                        }`}
                      >
                        {idx + 1}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 min-w-0">
                          <span className="font-display text-sm font-bold text-[#14201C] dark:text-[#EDF2F0] truncate">
                            {turn.name}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onShowCairoTime({
                                name: turn.name,
                                durationMinutes: turn.durationMinutes,
                                startEpochMs: turn.startEpochMs,
                                endEpochMs: turn.endEpochMs,
                                anchorEpochMs: schedule.anchorEpochMs,
                              })
                            }
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#0D6E6E] dark:text-[#2DD4BF] hover:bg-[#E6F4F1] dark:hover:bg-[#19302B]"
                            aria-label={`عرض موعد ${turn.name} بتوقيت القاهرة`}
                            title="عرض بتوقيت القاهرة"
                          >
                            <Clock className="h-4 w-4" />
                          </button>
                          {turn.isGroup && (
                            <button
                              type="button"
                              onClick={() => toggleGroup(turn.id)}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#5B6B65] dark:text-[#9CB0A8] hover:bg-[#EDF1ED] dark:hover:bg-[#22322D]"
                              aria-label={expanded ? 'إخفاء الأسماء الفرعية' : 'عرض الأسماء الفرعية'}
                              title={expanded ? 'إخفاء الأسماء الفرعية' : 'عرض الأسماء الفرعية'}
                            >
                              {expanded ? (
                                <ChevronUp className="h-4 w-4" />
                              ) : (
                                <ChevronDown className="h-4 w-4" />
                              )}
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#5B6B65] dark:text-[#9CB0A8] tabular-nums">
                          <span>{startDay === endDay ? startDay : `${startDay} ← ${endDay}`}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDurationMinutes(turn.durationMinutes)}</span>
                          {turn.isGroup && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{turn.subTurns.length} أسماء</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-left shrink-0 tabular-nums">
                      <div className="font-mono text-sm font-bold text-[#92400E] dark:text-[#FBBF24]">
                        {formatGhurubiFromAnchor(turn.startEpochMs, schedule.anchorEpochMs)}
                      </div>
                      <div className="font-mono text-xs text-[#7A5B36] dark:text-[#C4A882]">
                        إلى {formatGhurubiFromAnchor(turn.endEpochMs, schedule.anchorEpochMs)}
                      </div>
                    </div>
                  </div>

                  {/* Collapsed by default; shown only when user clicks the arrow */}
                  {turn.isGroup && expanded && (
                    <div className="bg-[#F6F8F5] dark:bg-[#111B18] border-t border-[#EDF0EC] dark:border-[#20302B] divide-y divide-[#E9EDE8] dark:divide-[#1C2A25]">
                      {turn.subTurns.map((sub) => (
                        <div
                          key={sub.id}
                          className="pr-14 pl-4 sm:pl-5 py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-semibold text-[#1E2E28] dark:text-[#DCE6E2] truncate">
                              {sub.name}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onShowCairoTime({
                                  name: sub.name,
                                  parentName: turn.name,
                                  durationMinutes: sub.durationMinutes,
                                  startEpochMs: sub.startEpochMs,
                                  endEpochMs: sub.endEpochMs,
                                  anchorEpochMs: schedule.anchorEpochMs,
                                })
                              }
                              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#0D6E6E] dark:text-[#2DD4BF] hover:bg-white dark:hover:bg-[#1E2E2A]"
                              aria-label={`عرض موعد ${sub.name} بتوقيت القاهرة`}
                              title="عرض بتوقيت القاهرة"
                            >
                              <Clock className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <span className="font-semibold text-[#4C5C56] dark:text-[#A6B7B1] tabular-nums shrink-0">
                            {formatDurationMinutes(sub.durationMinutes)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Compact quick actions */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={onToggleWakeLock}
          className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold transition-colors ${
            settings.keepScreenAwake
              ? 'bg-[#0D6E6E] border-[#0D6E6E] text-white'
              : 'bg-white dark:bg-[#16211E] border-[#D4DCD7] dark:border-[#2C3F39] text-[#14201C] dark:text-[#EDF2F0]'
          }`}
        >
          <SunMedium className="h-4 w-4 shrink-0" />
          <span className="truncate">{settings.keepScreenAwake ? 'مضاءة دائماً' : 'إبقاء الشاشة'}</span>
        </button>

        <button
          type="button"
          onClick={onTestAlert}
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] bg-white dark:bg-[#16211E] px-2 py-2 text-xs font-semibold text-[#14201C] dark:text-[#EDF2F0]"
        >
          <Bell className="h-4 w-4 shrink-0 text-[#B45309] dark:text-[#F59E0B]" />
          <span className="truncate">تجربة الجرس</span>
        </button>

        <button
          type="button"
          onClick={onExportICS}
          disabled={schedule.turns.length === 0}
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] bg-white dark:bg-[#16211E] px-2 py-2 text-xs font-semibold text-[#14201C] dark:text-[#EDF2F0] disabled:opacity-40"
        >
          <CalendarPlus className="h-4 w-4 shrink-0 text-[#0D6E6E] dark:text-[#2DD4BF]" />
          <span className="truncate">منبه التقويم</span>
        </button>
      </div>
    </div>
  );
}
