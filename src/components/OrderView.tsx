import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  GripVertical,
  Lock,
  Unlock,
  X,
} from 'lucide-react';
import type {
  CairoPopupTarget,
  IrrigationPlan,
  MaghribOverrideCache,
  TurnEntry,
} from '../types/irrigation';
import { computePlanSchedule } from '../utils/scheduler';
import {
  formatCairoDateShort,
  formatDurationMinutes,
  formatGhurubiFromAnchor,
} from '../utils/timeEngine';

interface OrderViewProps {
  plan: IrrigationPlan;
  nowMs: number;
  maghribCache: MaghribOverrideCache | null;
  maghribOffsetMinutes: number;
  onSaveOrder: (newEntries: TurnEntry[]) => void;
  onShowCairoTime: (target: CairoPopupTarget) => void;
}

export function OrderView({
  plan,
  nowMs,
  maghribCache,
  maghribOffsetMinutes,
  onSaveOrder,
  onShowCairoTime,
}: OrderViewProps) {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [draftEntries, setDraftEntries] = useState<TurnEntry[]>(plan.entries);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const displayedEntries = isUnlocked ? draftEntries : plan.entries;
  const previewSchedule = computePlanSchedule(
    plan,
    nowMs,
    maghribCache,
    maghribOffsetMinutes,
    displayedEntries
  );

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const startReorder = () => {
    setDraftEntries(plan.entries.map((e) => ({ ...e, subEntries: [...e.subEntries] })));
    setSavedNotice(false);
    setIsUnlocked(true);
  };

  const cancelReorder = () => {
    setIsUnlocked(false);
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const saveReorder = () => {
    onSaveOrder(draftEntries);
    setIsUnlocked(false);
    setDragIndex(null);
    setDragOverIndex(null);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const moveMain = (fromIdx: number, toIdx: number) => {
    if (!isUnlocked || toIdx < 0 || toIdx >= draftEntries.length || fromIdx === toIdx) return;
    setDraftEntries((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
  };

  return (
    <div className="space-y-4">
      {/* Header with Lock / Reorder / Save / Cancel bar */}
      <div className="rounded-2xl bg-white dark:bg-[#16211E] border border-[#E2E6E1] dark:border-[#24342F] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            {isUnlocked ? (
              <Unlock className="h-4 w-4 text-[#B45309] dark:text-[#F59E0B]" />
            ) : (
              <Lock className="h-4 w-4 text-[#0D6E6E] dark:text-[#2DD4BF]" />
            )}
            <h1 className="font-display text-base sm:text-lg font-bold text-[#14201C] dark:text-[#EDF2F0]">
              {isUnlocked ? 'وضع إعادة الترتيب مفتوح' : 'الترتيب محفوظ ومقفول'}
            </h1>
          </div>
          <p className="mt-0.5 text-xs text-[#5B6B65] dark:text-[#9CB0A8]">
            {isUnlocked
              ? 'رتّب الأسماء الرئيسية بالأسهم أو السحب ثم اضغط «حفظ الترتيب».'
              : 'الترتيب مقفول لحمايته من اللمس الخطأ. اضغط «إعادة ترتيب» للتعديل.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isUnlocked ? (
            <button
              type="button"
              onClick={startReorder}
              disabled={plan.entries.length < 2}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0D6E6E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#095454] disabled:opacity-40 whitespace-nowrap"
            >
              <Unlock className="h-4 w-4" />
              <span>إعادة ترتيب</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={saveReorder}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0D6E6E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#095454] whitespace-nowrap"
              >
                <Check className="h-4 w-4" />
                <span>حفظ الترتيب</span>
              </button>
              <button
                type="button"
                onClick={cancelReorder}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] px-3.5 py-2 text-sm font-semibold text-[#4C5C56] dark:text-[#A6B7B1] whitespace-nowrap"
              >
                <X className="h-4 w-4" />
                <span>إلغاء</span>
              </button>
            </>
          )}
        </div>
      </div>

      {savedNotice && (
        <div className="rounded-xl bg-[#EEF8F6] dark:bg-[#132924] border border-[#0D6E6E]/40 px-4 py-2.5 text-xs font-semibold text-[#0D6E6E] dark:text-[#2DD4BF]">
          تم حفظ الترتيب وتثبيته بنجاح.
        </div>
      )}

      {/* Handover Chain List (main entries only; sub-entries collapsed with arrow toggle, no internal ordering) */}
      {previewSchedule.turns.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#16211E] border border-dashed border-[#CBD4CF] dark:border-[#2C3F39] p-10 text-center">
          <p className="font-display text-base font-bold text-[#14201C] dark:text-[#EDF2F0]">
            لا توجد أدوار للترتيب بعد
          </p>
          <p className="mt-1 text-sm text-[#5B6B65] dark:text-[#9CB0A8]">
            أضف الأشخاص أولاً من تابة «الإضافة».
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#16211E] border border-[#E2E6E1] dark:border-[#24342F] overflow-hidden divide-y divide-[#EDF0EC] dark:divide-[#20302B]">
          {previewSchedule.turns.map((turn, idx) => {
            const startDay = formatCairoDateShort(turn.startEpochMs);
            const endDay = formatCairoDateShort(turn.endEpochMs);
            const nextPerson = previewSchedule.turns[idx + 1];
            const expanded = Boolean(expandedGroups[turn.id]);

            return (
              <div
                key={turn.id}
                draggable={isUnlocked}
                onDragStart={() => isUnlocked && setDragIndex(idx)}
                onDragOver={(e) => {
                  if (!isUnlocked) return;
                  e.preventDefault();
                  if (dragOverIndex !== idx) setDragOverIndex(idx);
                }}
                onDragLeave={() => {
                  if (dragOverIndex === idx) setDragOverIndex(null);
                }}
                onDrop={() => {
                  if (!isUnlocked) return;
                  if (dragIndex !== null && dragIndex !== idx) {
                    moveMain(dragIndex, idx);
                  }
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                className={`${
                  dragOverIndex === idx ? 'ring-2 ring-inset ring-[#B45309]/70' : ''
                } ${isUnlocked ? 'bg-[#FFFDF9] dark:bg-[#1A1A15]' : ''}`}
              >
                <div className="px-3.5 py-3.5 sm:px-4 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    {isUnlocked && (
                      <GripVertical
                        className="h-5 w-5 text-[#9AA8A2] cursor-grab shrink-0 mt-1.5"
                        aria-hidden="true"
                      />
                    )}
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0D6E6E] text-white font-mono text-sm font-bold tabular-nums">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="font-display text-sm sm:text-base font-bold text-[#14201C] dark:text-[#EDF2F0] truncate">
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
                              anchorEpochMs: previewSchedule.anchorEpochMs,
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
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5B6B65] dark:text-[#9CB0A8] tabular-nums">
                        <span>{formatDurationMinutes(turn.durationMinutes)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{startDay === endDay ? startDay : `${startDay} ← ${endDay}`}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-[#92400E] dark:text-[#FBBF24]">
                          {formatGhurubiFromAnchor(turn.startEpochMs, previewSchedule.anchorEpochMs)} ←{' '}
                          {formatGhurubiFromAnchor(turn.endEpochMs, previewSchedule.anchorEpochMs)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#6A7B74] dark:text-[#8CA098]">
                        {nextPerson
                          ? `يسلّم المياه إلى: ${nextPerson.name}`
                          : 'آخر دور — وتُستكمل الدائرة في الأسبوع التالي'}
                      </p>
                    </div>
                  </div>

                  {isUnlocked && (
                    <div className="flex flex-col sm:flex-row items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveMain(idx, idx - 1)}
                        disabled={idx === 0}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E6E1] dark:border-[#2C3F39] bg-white dark:bg-[#16211E] text-[#14201C] dark:text-[#EDF2F0] disabled:opacity-30"
                        aria-label="تقديم لأعلى"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveMain(idx, idx + 1)}
                        disabled={idx === previewSchedule.turns.length - 1}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E6E1] dark:border-[#2C3F39] bg-white dark:bg-[#16211E] text-[#14201C] dark:text-[#EDF2F0] disabled:opacity-30"
                        aria-label="تأخير لأسفل"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Read-only sub-entries list (collapsed by default, no internal ordering arrows) */}
                {turn.isGroup && expanded && (
                  <div className="bg-[#F6F8F5] dark:bg-[#111B18] border-t border-[#EDF0EC] dark:border-[#20302B] divide-y divide-[#E9EDE8] dark:divide-[#1C2A25]">
                    {turn.subTurns.map((sub) => (
                      <div
                        key={sub.id}
                        className="pr-14 pl-4 py-2 flex items-center justify-between gap-2 text-xs text-[#3D4F49] dark:text-[#B5C4BE]"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-semibold truncate">{sub.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              onShowCairoTime({
                                name: sub.name,
                                parentName: turn.name,
                                durationMinutes: sub.durationMinutes,
                                startEpochMs: sub.startEpochMs,
                                endEpochMs: sub.endEpochMs,
                                anchorEpochMs: previewSchedule.anchorEpochMs,
                              })
                            }
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#0D6E6E] dark:text-[#2DD4BF] hover:bg-white dark:hover:bg-[#1E2E2A]"
                            aria-label={`عرض موعد ${sub.name} بتوقيت القاهرة`}
                            title="عرض بتوقيت القاهرة"
                          >
                            <Clock className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <span className="font-semibold tabular-nums shrink-0">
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
