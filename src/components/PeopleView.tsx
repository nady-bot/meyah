import { useState } from 'react';
import { ChevronDown, ChevronUp, Clock, Pencil, Plus, Trash2 } from 'lucide-react';
import type {
  CairoPopupTarget,
  ComputedSchedule,
  IrrigationPlan,
  TurnEntry,
} from '../types/irrigation';
import { formatDurationMinutes, formatDurationVerbose } from '../utils/timeEngine';

interface PeopleViewProps {
  plan: IrrigationPlan;
  schedule: ComputedSchedule;
  onAddEntry: () => void;
  onEditEntry: (entry: TurnEntry) => void;
  onDeleteEntry: (entryId: string) => void;
  onShowCairoTime: (target: CairoPopupTarget) => void;
}

export function PeopleView({
  plan,
  schedule,
  onAddEntry,
  onEditEntry,
  onDeleteEntry,
  onShowCairoTime,
}: PeopleViewProps) {
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-lg sm:text-xl font-bold text-[#14201C] dark:text-[#EDF2F0]">
            جميع الأشخاص والمجموعات
          </h1>
          <p className="text-xs text-[#5B6B65] dark:text-[#9CB0A8] tabular-nums">
            {schedule.turns.length} أسماء رئيسية · الإجمالي الكلي:{' '}
            <strong className="text-[#14201C] dark:text-[#EDF2F0]">
              {formatDurationVerbose(schedule.totalMinutes)}
            </strong>
          </p>
        </div>

        <button
          type="button"
          onClick={onAddEntry}
          className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl bg-[#0D6E6E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#095454] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>إضافة شخص / مجموعة</span>
        </button>
      </div>

      {schedule.turns.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#16211E] border border-dashed border-[#CBD4CF] dark:border-[#2C3F39] p-10 text-center">
          <p className="font-display text-base font-bold text-[#14201C] dark:text-[#EDF2F0]">
            لم تُضف أي أسماء بعد
          </p>
          <p className="mt-1.5 text-sm text-[#5B6B65] dark:text-[#9CB0A8]">
            اضغط «إضافة شخص / مجموعة» لتسجيل كل واحد بوقته (ساعات ودقائق أو دقائق فقط).
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#16211E] border border-[#E2E6E1] dark:border-[#24342F] overflow-hidden divide-y divide-[#EDF0EC] dark:divide-[#20302B]">
          {schedule.turns.map((turn, idx) => {
            const rawEntry = plan.entries[idx];
            const expanded = Boolean(expandedGroups[turn.id]);

            return (
              <div key={turn.id}>
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1 min-w-0">
                      <h2 className="font-display text-sm sm:text-base font-bold text-[#14201C] dark:text-[#EDF2F0] truncate">
                        {turn.name}
                      </h2>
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
                    <p className="text-xs text-[#5B6B65] dark:text-[#9CB0A8] tabular-nums">
                      المدة: <strong className="text-[#14201C] dark:text-[#EDF2F0]">{formatDurationMinutes(turn.durationMinutes)}</strong>
                      {turn.isGroup && ` · ${turn.subTurns.length} أسماء فرعية`}
                      {turn.note && ` · ${turn.note}`}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditEntry(rawEntry)}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#0D6E6E] dark:text-[#2DD4BF] hover:bg-[#E6F4F1] dark:hover:bg-[#19302B]"
                      aria-label="تعديل"
                      title="تعديل"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(turn.id)}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEE2E2] dark:hover:bg-[#3A1B1B]"
                      aria-label="حذف"
                      title="حذف"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Collapsed by default — open with arrow button */}
                {turn.isGroup && expanded && (
                  <div className="bg-[#F6F8F5] dark:bg-[#111B18] border-t border-[#EDF0EC] dark:border-[#20302B] divide-y divide-[#E9EDE8] dark:divide-[#1C2A25]">
                    {turn.subTurns.map((sub) => (
                      <div
                        key={sub.id}
                        className="pr-8 pl-4 py-2.5 flex items-center justify-between gap-2 text-xs text-[#3D4F49] dark:text-[#B5C4BE]"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="truncate font-semibold">{sub.name}</span>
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
                        <span className="tabular-nums font-semibold shrink-0">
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
      )}
    </div>
  );
}
