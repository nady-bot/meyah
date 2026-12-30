import { useState } from 'react';
import { Check, Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import type { IrrigationPlan, MaghribOverrideCache } from '../types/irrigation';
import { computePlanSchedule } from '../utils/scheduler';
import {
  formatDurationMinutes,
  formatWeeklyRuleLabel,
} from '../utils/timeEngine';

interface PlansViewProps {
  plans: IrrigationPlan[];
  activePlanId: string;
  nowMs: number;
  maghribCache: MaghribOverrideCache | null;
  maghribOffsetMinutes: number;
  onSelectPlan: (id: string) => void;
  onCreatePlan: (name: string) => void;
  onRenamePlan: (id: string, name: string) => void;
  onDuplicatePlan: (id: string) => void;
  onDeletePlan: (id: string) => void;
}

export function PlansView({
  plans,
  activePlanId,
  nowMs,
  maghribCache,
  maghribOffsetMinutes,
  onSelectPlan,
  onCreatePlan,
  onRenamePlan,
  onDuplicatePlan,
  onDeletePlan,
}: PlansViewProps) {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreatePlan(trimmed);
    setNewName('');
  };

  const commitRename = (id: string) => {
    const trimmed = editingName.trim();
    if (trimmed) onRenamePlan(id, trimmed);
    setEditingId(null);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-[#16211E] border border-[#E2E6E1] dark:border-[#24342F] p-4 sm:p-5">
        <h2 className="font-display text-base font-bold text-[#14201C] dark:text-[#EDF2F0] mb-3">
          إنشاء خطة أو مجموعة ري أسبوعية جديدة
        </h2>
        <form onSubmit={handleCreate} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="مثال: دورة الحوض الشرقي أو ري الصيف"
            className="flex-1 min-h-[46px] rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] bg-[#FAFBF9] dark:bg-[#101916] px-3.5 py-2 text-sm text-[#14201C] dark:text-[#EDF2F0] focus:outline-none focus:ring-2 focus:ring-[#0D6E6E]/40"
          />
          <button
            type="submit"
            className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#0D6E6E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#095454] transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>إنشاء خطة</span>
          </button>
        </form>
      </div>

      <div className="space-y-3">
        {plans.map((p) => {
          const sched = computePlanSchedule(p, nowMs, maghribCache, maghribOffsetMinutes);
          const isCurrent = p.id === activePlanId;
          const isEditing = editingId === p.id;

          return (
            <div
              key={p.id}
              className={`rounded-2xl border p-4 transition-colors ${
                isCurrent
                  ? 'bg-[#EEF8F6] dark:bg-[#132924] border-[#0D6E6E]/50 dark:border-[#2DD4BF]/50'
                  : 'bg-white dark:bg-[#16211E] border-[#E2E6E1] dark:border-[#24342F]'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  {isEditing ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename(p.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        autoFocus
                        className="flex-1 min-h-[40px] rounded-lg border border-[#0D6E6E] bg-white dark:bg-[#101916] px-3 text-sm text-[#14201C] dark:text-[#EDF2F0]"
                      />
                      <button
                        type="button"
                        onClick={() => commitRename(p.id)}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#0D6E6E] text-white"
                        aria-label="حفظ الاسم"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <h3 className="font-display text-base font-bold text-[#14201C] dark:text-[#EDF2F0]">
                        {p.name}
                      </h3>
                      {isCurrent && (
                        <span className="text-xs font-semibold text-[#0D6E6E] dark:text-[#2DD4BF]">
                          · نشطة الآن
                        </span>
                      )}
                    </div>
                  )}

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5B6B65] dark:text-[#9CB0A8] tabular-nums">
                    <span>{p.entries.length} أدوار</span>
                    <span aria-hidden="true">·</span>
                    <span>المدة: {formatDurationMinutes(sched.totalMinutes)}</span>
                    <span aria-hidden="true">·</span>
                    <span>البداية: {formatWeeklyRuleLabel(p.weeklyRule)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {!isCurrent && (
                    <button
                      type="button"
                      onClick={() => onSelectPlan(p.id)}
                      className="min-h-[40px] rounded-xl bg-[#0D6E6E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#095454] whitespace-nowrap"
                    >
                      فتح الخطة
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(p.id);
                      setEditingName(p.name);
                    }}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#4C5C56] dark:text-[#A6B7B1] hover:bg-white/70 dark:hover:bg-[#22322D]"
                    aria-label="إعادة التسمية"
                    title="إعادة التسمية"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicatePlan(p.id)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#0D6E6E] dark:text-[#2DD4BF] hover:bg-white/70 dark:hover:bg-[#22322D]"
                    aria-label="نسخ الخطة"
                    title="إنشاء نسخة"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePlan(p.id)}
                    disabled={plans.length <= 1}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEE2E2] dark:hover:bg-[#3A1B1B] disabled:opacity-30"
                    aria-label="حذف الخطة"
                    title="حذف"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
