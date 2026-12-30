import type {
  ComputedSchedule,
  ComputedSubTurn,
  ComputedTurn,
  IrrigationPlan,
  MaghribOverrideCache,
  TurnEntry,
  TurnStatus,
} from '../types/irrigation';
import { epochMsToGhurubi, resolveWeeklyCycleStartEpochMs } from './timeEngine';

/**
 * يحسب المدة الإجمالية الدقيقة لعنصر واحد.
 * إذا كان يحتوي على أسماء فرعية: الإجمالي دائماً = مجموع مدد الأسماء الفرعية بالضبط.
 */
export function getEntryTotalMinutes(entry: TurnEntry): number {
  if (entry.subEntries.length > 0) {
    return entry.subEntries.reduce((sum, sub) => sum + Math.max(0, Math.round(sub.durationMinutes)), 0);
  }
  return Math.max(0, Math.round(entry.durationMinutes));
}

export function getEntriesTotalMinutes(entries: TurnEntry[]): number {
  return entries.reduce((sum, e) => sum + getEntryTotalMinutes(e), 0);
}

function resolveStatus(nowMs: number, startMs: number, endMs: number): TurnStatus {
  if (endMs <= startMs) return nowMs >= endMs ? 'completed' : 'pending';
  if (nowMs < startMs) return 'pending';
  if (nowMs >= endMs) return 'completed';
  return 'active';
}

/**
 * محرك الجدولة النقي: يحسب بداية ونهاية الدورة الأسبوعية الحالية أو القادمة
 * وكل الأشخاص والأسماء الفرعية بدقة المللي ثانية (UTC epoch ms).
 */
export function computePlanSchedule(
  plan: IrrigationPlan,
  nowMs: number,
  cache: MaghribOverrideCache | null = null,
  maghribOffsetMinutes = 0,
  overrideEntries?: TurnEntry[]
): ComputedSchedule {
  const entries = overrideEntries ?? plan.entries;
  const totalMinutes = getEntriesTotalMinutes(entries);

  const startEpochMs = plan.weeklyRule
    ? resolveWeeklyCycleStartEpochMs(
        plan.weeklyRule,
        totalMinutes,
        nowMs,
        cache,
        maghribOffsetMinutes
      )
    : plan.startEpochMs;

  const anchorEpochMs = epochMsToGhurubi(
    startEpochMs,
    cache,
    maghribOffsetMinutes
  ).anchorEpochMs;

  let cursorMs = startEpochMs;
  const turns: ComputedTurn[] = [];
  let activeTurn: ComputedTurn | null = null;
  let activeSubTurn: ComputedSubTurn | null = null;
  let nextTurn: ComputedTurn | null = null;
  let nextSubTurn: ComputedSubTurn | null = null;

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const isGroup = entry.subEntries.length > 0;
    const entryStartMs = cursorMs;
    const subTurns: ComputedSubTurn[] = [];

    let entryMinutes = 0;
    if (isGroup) {
      let subCursor = entryStartMs;
      for (let j = 0; j < entry.subEntries.length; j++) {
        const sub = entry.subEntries[j];
        const durMin = Math.max(0, Math.round(sub.durationMinutes));
        const subStart = subCursor;
        const subEnd = subStart + durMin * 60000;
        const subStatus = resolveStatus(nowMs, subStart, subEnd);
        subTurns.push({
          id: sub.id,
          parentId: entry.id,
          index: j,
          name: sub.name,
          note: sub.note,
          durationMinutes: durMin,
          startEpochMs: subStart,
          endEpochMs: subEnd,
          status: subStatus,
        });
        subCursor = subEnd;
        entryMinutes += durMin;
      }
    } else {
      entryMinutes = Math.max(0, Math.round(entry.durationMinutes));
    }

    const entryEndMs = entryStartMs + entryMinutes * 60000;
    const status = resolveStatus(nowMs, entryStartMs, entryEndMs);

    const computedTurn: ComputedTurn = {
      id: entry.id,
      index: i,
      name: entry.name,
      note: entry.note,
      isGroup,
      durationMinutes: entryMinutes,
      startEpochMs: entryStartMs,
      endEpochMs: entryEndMs,
      status,
      subTurns,
    };

    turns.push(computedTurn);
    cursorMs = entryEndMs;

    if (status === 'active' && !activeTurn) {
      activeTurn = computedTurn;
      if (isGroup) {
        activeSubTurn = subTurns.find((s) => s.status === 'active') ?? null;
      }
    }
  }

  if (activeTurn) {
    if (activeTurn.isGroup && activeSubTurn) {
      const nextSubInSame = activeTurn.subTurns[activeSubTurn.index + 1];
      if (nextSubInSame) {
        nextSubTurn = nextSubInSame;
        nextTurn = turns[activeTurn.index + 1] ?? null;
      } else {
        const following = turns[activeTurn.index + 1] ?? null;
        nextTurn = following;
        nextSubTurn = following?.isGroup ? following.subTurns[0] ?? null : null;
      }
    } else {
      const following = turns[activeTurn.index + 1] ?? null;
      nextTurn = following;
      nextSubTurn = following?.isGroup ? following.subTurns[0] ?? null : null;
    }
  } else {
    const firstPending = turns.find((t) => t.status === 'pending') ?? null;
    nextTurn = firstPending;
    nextSubTurn = firstPending?.isGroup ? firstPending.subTurns[0] ?? null : null;
  }

  const endEpochMs = cursorMs;
  const totalMs = Math.max(0, endEpochMs - startEpochMs);
  const state = resolveStatus(nowMs, startEpochMs, endEpochMs);

  let progressPercent = 0;
  let totalRemainingMs = 0;
  if (totalMs > 0) {
    if (state === 'completed') {
      progressPercent = 100;
      totalRemainingMs = 0;
    } else if (state === 'active') {
      progressPercent = Math.max(0, Math.min(100, ((nowMs - startEpochMs) / totalMs) * 100));
      totalRemainingMs = Math.max(0, endEpochMs - nowMs);
    } else {
      progressPercent = 0;
      totalRemainingMs = 0;
    }
  }

  return {
    planId: plan.id,
    anchorEpochMs,
    startEpochMs,
    endEpochMs,
    totalMinutes,
    turns,
    activeTurn,
    activeSubTurn,
    nextTurn,
    nextSubTurn,
    progressPercent,
    state,
    totalRemainingMs,
  };
}
