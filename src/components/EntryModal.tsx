import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { SubEntry, TurnEntry } from '../types/irrigation';
import { createId } from '../utils/storage';
import { formatDurationVerbose } from '../utils/timeEngine';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';

interface EntryModalProps {
  initialEntry: TurnEntry | null;
  onSave: (entry: TurnEntry) => void;
  onClose: () => void;
}

interface SubDraft {
  id: string;
  name: string;
  hours: string;
  minutes: string;
}

export function EntryModal({ initialEntry, onSave, onClose }: EntryModalProps) {
  const [name, setName] = useState(initialEntry?.name ?? '');
  const [note, setNote] = useState(initialEntry?.note ?? '');
  const [isGroup, setIsGroup] = useState((initialEntry?.subEntries?.length ?? 0) > 0);
  const [hours, setHours] = useState(
    initialEntry && initialEntry.subEntries.length === 0
      ? String(Math.floor(initialEntry.durationMinutes / 60))
      : '1'
  );
  const [minutes, setMinutes] = useState(
    initialEntry && initialEntry.subEntries.length === 0
      ? String(initialEntry.durationMinutes % 60)
      : '0'
  );
  const [subDrafts, setSubDrafts] = useState<SubDraft[]>(() => {
    if (initialEntry && initialEntry.subEntries.length > 0) {
      return initialEntry.subEntries.map((s) => ({
        id: s.id,
        name: s.name,
        hours: String(Math.floor(s.durationMinutes / 60)),
        minutes: String(s.durationMinutes % 60),
      }));
    }
    return [
      { id: createId('s'), name: '', hours: '0', minutes: '45' },
      { id: createId('s'), name: '', hours: '0', minutes: '45' },
    ];
  });
  const [error, setError] = useState('');
  const [pendingDeleteSub, setPendingDeleteSub] = useState<SubDraft | null>(null);

  const parseSubTotal = (s: SubDraft) => {
    const h = Math.max(0, Math.floor(Number(s.hours) || 0));
    const m = Math.max(0, Math.floor(Number(s.minutes) || 0));
    return h * 60 + m;
  };

  const directTotalMinutes =
    Math.max(0, Math.floor(Number(hours) || 0)) * 60 +
    Math.max(0, Math.floor(Number(minutes) || 0));

  const groupTotalMinutes = subDrafts.reduce((sum, s) => sum + parseSubTotal(s), 0);

  const addSub = () => {
    setSubDrafts((prev) => [
      ...prev,
      { id: createId('s'), name: '', hours: '0', minutes: '30' },
    ]);
  };

  const updateSub = (id: string, field: keyof SubDraft, value: string) => {
    setSubDrafts((prev) =>
      prev.map((s) => (s.id === id ? { ...s, [field]: value } : s))
    );
  };

  const confirmRemoveSub = () => {
    if (!pendingDeleteSub) return;
    setSubDrafts((prev) => prev.filter((s) => s.id !== pendingDeleteSub.id));
    setPendingDeleteSub(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('يرجى إدخال اسم الشخص أو المجموعة.');
      return;
    }

    if (isGroup) {
      const validSubs: SubEntry[] = [];
      for (const s of subDrafts) {
        const subName = s.name.trim();
        const dur = parseSubTotal(s);
        if (!subName) {
          setError('يرجى إدخال اسم كل شخص فرعي أو حذف السطر الفارغ.');
          return;
        }
        if (dur <= 0) {
          setError(`مدة "${subName}" يجب أن تكون دقيقة واحدة على الأقل.`);
          return;
        }
        validSubs.push({ id: s.id, name: subName, durationMinutes: dur });
      }
      if (validSubs.length === 0) {
        setError('أضف اسماً فرعياً واحداً على الأقل أو اختر "شخص فردي".');
        return;
      }
      const total = validSubs.reduce((sum, s) => sum + s.durationMinutes, 0);
      onSave({
        id: initialEntry?.id ?? createId('t'),
        name: trimmedName,
        durationMinutes: total,
        subEntries: validSubs,
        note: note.trim() || undefined,
      });
    } else {
      if (directTotalMinutes <= 0) {
        setError('المدة يجب أن تكون دقيقة واحدة على الأقل.');
        return;
      }
      onSave({
        id: initialEntry?.id ?? createId('t'),
        name: trimmedName,
        durationMinutes: directTotalMinutes,
        subEntries: [],
        note: note.trim() || undefined,
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#16211E] border border-[#E2E6E1] dark:border-[#24342F] shadow-2xl overflow-hidden"
      >
        {/* Handle bar on mobile */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-[#CBD4CF] dark:bg-[#31453F]" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#EDF0EC] dark:border-[#20302B]">
          <h2 className="font-display text-base font-bold text-[#14201C] dark:text-[#EDF2F0]">
            {initialEntry ? 'تعديل دور الري' : 'إضافة دور ري جديد'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#5B6B65] hover:bg-[#F2F4F1] dark:hover:bg-[#1F2E2A]"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto px-5 py-4 space-y-4">
          {/* Type selector */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#EEF2EE] dark:bg-[#0F1815] p-1">
            <button
              type="button"
              onClick={() => setIsGroup(false)}
              className={`min-h-[42px] rounded-lg text-xs font-semibold transition-colors ${
                !isGroup
                  ? 'bg-white dark:bg-[#1E2E2A] text-[#0D6E6E] dark:text-[#2DD4BF] shadow-sm'
                  : 'text-[#4C5C56] dark:text-[#9CB0A8]'
              }`}
            >
              شخص فردي
            </button>
            <button
              type="button"
              onClick={() => setIsGroup(true)}
              className={`min-h-[42px] rounded-lg text-xs font-semibold transition-colors ${
                isGroup
                  ? 'bg-white dark:bg-[#1E2E2A] text-[#0D6E6E] dark:text-[#2DD4BF] shadow-sm'
                  : 'text-[#4C5C56] dark:text-[#9CB0A8]'
              }`}
            >
              مجموعة (أسماء فرعية)
            </button>
          </div>

          {/* Main Name */}
          <div>
            <label className="block text-xs font-semibold text-[#31423C] dark:text-[#C5D3CD] mb-1.5">
              {isGroup ? 'اسم الشخص الرئيسي / المجموعة' : 'اسم الشخص'}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder={isGroup ? 'مثال: ورثة عبد الله حسن' : 'مثال: الحاج محمود سالم'}
              className="w-full min-h-[46px] rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] bg-[#FAFBF9] dark:bg-[#101916] px-3.5 py-2.5 text-sm text-[#14201C] dark:text-[#EDF2F0] focus:outline-none focus:ring-2 focus:ring-[#0D6E6E]/40"
              autoFocus
            />
          </div>

          {!isGroup ? (
            <div>
              <label className="block text-xs font-semibold text-[#31423C] dark:text-[#C5D3CD] mb-1.5">
                مدة الري (يمكنك إدخال دقائق فقط وترك الساعات 0)
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-[11px] text-[#5B6B65] dark:text-[#9CB0A8] mb-1">
                    عدد الساعات
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    inputMode="numeric"
                    value={hours}
                    onChange={(e) => {
                      setHours(e.target.value);
                      setError('');
                    }}
                    className="w-full min-h-[46px] rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] bg-[#FAFBF9] dark:bg-[#101916] px-3.5 py-2 text-base font-mono tabular-nums text-[#14201C] dark:text-[#EDF2F0] focus:outline-none focus:ring-2 focus:ring-[#0D6E6E]/40"
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-[#5B6B65] dark:text-[#9CB0A8] mb-1">
                    عدد الدقائق
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    inputMode="numeric"
                    value={minutes}
                    onChange={(e) => {
                      setMinutes(e.target.value);
                      setError('');
                    }}
                    className="w-full min-h-[46px] rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] bg-[#FAFBF9] dark:bg-[#101916] px-3.5 py-2 text-base font-mono tabular-nums text-[#14201C] dark:text-[#EDF2F0] focus:outline-none focus:ring-2 focus:ring-[#0D6E6E]/40"
                  />
                </div>
              </div>
              <p className="mt-2 text-xs text-[#0D6E6E] dark:text-[#2DD4BF] font-medium tabular-nums">
                الإجمالي: {formatDurationVerbose(directTotalMinutes)} ({directTotalMinutes} دقيقة)
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#31423C] dark:text-[#C5D3CD]">
                  الأسماء الفرعية (تُجمع مدتها تلقائياً)
                </span>
                <span className="text-xs font-bold text-[#0D6E6E] dark:text-[#2DD4BF] tabular-nums">
                  الإجمالي: {formatDurationVerbose(groupTotalMinutes)}
                </span>
              </div>

              <div className="space-y-2.5">
                {subDrafts.map((sub, idx) => (
                  <div
                    key={sub.id}
                    className="rounded-xl bg-[#F5F7F4] dark:bg-[#101A17] border border-[#E2E6E1] dark:border-[#23332E] p-3 space-y-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-[#5B6B65] dark:text-[#8CA098] w-5 text-center tabular-nums">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        value={sub.name}
                        onChange={(e) => {
                          updateSub(sub.id, 'name', e.target.value);
                          setError('');
                        }}
                        placeholder="اسم الشخص الفرعي"
                        className="flex-1 min-h-[42px] rounded-lg border border-[#D4DCD7] dark:border-[#2C3F39] bg-white dark:bg-[#16211E] px-3 py-1.5 text-sm text-[#14201C] dark:text-[#EDF2F0] focus:outline-none focus:ring-2 focus:ring-[#0D6E6E]/40"
                      />
                      <button
                        type="button"
                        onClick={() => setPendingDeleteSub(sub)}
                        disabled={subDrafts.length <= 1}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEE2E2] dark:hover:bg-[#3A1B1B] disabled:opacity-30"
                        aria-label="حذف"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pr-7">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-[#5B6B65] dark:text-[#9CB0A8] whitespace-nowrap">ساعات</span>
                        <input
                          type="number"
                          min={0}
                          max={999}
                          inputMode="numeric"
                          value={sub.hours}
                          onChange={(e) => {
                            updateSub(sub.id, 'hours', e.target.value);
                            setError('');
                          }}
                          className="w-full min-h-[38px] rounded-lg border border-[#D4DCD7] dark:border-[#2C3F39] bg-white dark:bg-[#16211E] px-2.5 py-1 text-sm font-mono tabular-nums text-[#14201C] dark:text-[#EDF2F0]"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-[#5B6B65] dark:text-[#9CB0A8] whitespace-nowrap">دقائق</span>
                        <input
                          type="number"
                          min={0}
                          max={999}
                          inputMode="numeric"
                          value={sub.minutes}
                          onChange={(e) => {
                            updateSub(sub.id, 'minutes', e.target.value);
                            setError('');
                          }}
                          className="w-full min-h-[38px] rounded-lg border border-[#D4DCD7] dark:border-[#2C3F39] bg-white dark:bg-[#16211E] px-2.5 py-1 text-sm font-mono tabular-nums text-[#14201C] dark:text-[#EDF2F0]"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={addSub}
                className="inline-flex w-full min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#0D6E6E]/50 dark:border-[#2DD4BF]/40 text-xs font-semibold text-[#0D6E6E] dark:text-[#2DD4BF] hover:bg-[#F0F8F7] dark:hover:bg-[#142521] transition-colors"
              >
                <Plus className="h-4 w-4" />
                <span>إضافة اسم فرعي جديد</span>
              </button>
            </div>
          )}

          {/* Optional note */}
          <div>
            <label className="block text-xs font-semibold text-[#31423C] dark:text-[#C5D3CD] mb-1.5">
              ملاحظة اختيارية (مثل: رقم المسقى أو الحوض)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="اختياري"
              className="w-full min-h-[44px] rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] bg-[#FAFBF9] dark:bg-[#101916] px-3.5 py-2 text-sm text-[#14201C] dark:text-[#EDF2F0] focus:outline-none focus:ring-2 focus:ring-[#0D6E6E]/40"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-[#FEF2F2] dark:bg-[#331818] border border-[#FECACA] dark:border-[#5C2525] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C] dark:text-[#FCA5A5]">
              {error}
            </p>
          )}
        </div>

        {/* Sticky footer actions */}
        <div className="flex items-center gap-2.5 px-5 py-3.5 border-t border-[#EDF0EC] dark:border-[#20302B] bg-[#FAFBF9] dark:bg-[#121B18] pb-safe">
          <button
            type="submit"
            className="flex-1 min-h-[48px] rounded-xl bg-[#0D6E6E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#095454] transition-colors"
          >
            {initialEntry ? 'حفظ التعديلات' : 'إضافة للجدول'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] px-5 py-2.5 text-sm font-semibold text-[#31423C] dark:text-[#C5D3CD] hover:bg-[#EDF1ED] dark:hover:bg-[#1E2C28] transition-colors"
          >
            إلغاء
          </button>
        </div>
      </form>

      {pendingDeleteSub && (
        <ConfirmDeleteModal
          title="تحذير: حذف اسم فرعي"
          itemName={pendingDeleteSub.name.trim() || 'اسم فرعي بدون اسم'}
          message="سيتم حذف هذا الاسم الفرعي وإعادة حساب إجمالي وقت المجموعة تلقائياً."
          onConfirm={confirmRemoveSub}
          onCancel={() => setPendingDeleteSub(null)}
        />
      )}
    </div>
  );
}
