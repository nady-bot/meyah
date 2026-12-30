import { X } from 'lucide-react';
import type { CairoPopupTarget, MaghribOverrideCache } from '../types/irrigation';
import {
  formatCairoDateFull,
  formatCairoDateShort,
  formatCairoTime12,
  formatDurationVerbose,
  formatGhurubiFromAnchor,
  formatGhurubiTime12,
} from '../utils/timeEngine';

interface CairoTimeModalProps {
  target: CairoPopupTarget;
  maghribCache: MaghribOverrideCache | null;
  maghribOffsetMinutes: number;
  onClose: () => void;
}

export function CairoTimeModal({
  target,
  maghribCache,
  maghribOffsetMinutes,
  onClose,
}: CairoTimeModalProps) {
  const startDay = formatCairoDateShort(target.startEpochMs);
  const endDay = formatCairoDateShort(target.endEpochMs);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#16211E] border border-[#E2E6E1] dark:border-[#24342F] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#EDF0EC] dark:border-[#20302B]">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#0D6E6E] dark:text-[#2DD4BF]">
              موعد الدور بتوقيت القاهرة
            </p>
            <h3 className="mt-0.5 font-display text-lg font-bold text-[#14201C] dark:text-[#EDF2F0] truncate">
              {target.name}
            </h3>
            {target.parentName && (
              <p className="text-xs text-[#5B6B65] dark:text-[#9CB0A8]">
                ضمن مجموعة: {target.parentName}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#5B6B65] hover:bg-[#F2F4F1] dark:hover:bg-[#1F2E2A] shrink-0"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3 tabular-nums">
          <div className="rounded-xl bg-[#F4F9F8] dark:bg-[#12201D] border border-[#CCE2DE] dark:border-[#20403A] p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs text-[#43605B] dark:text-[#9CBAB4]">
              <span>بداية المياه (القاهرة)</span>
              <span>{startDay}</span>
            </div>
            <p className="font-mono text-2xl font-bold text-[#0F2928] dark:text-[#E6F4F1]">
              {formatCairoTime12(target.startEpochMs)}
            </p>
            <div className="pt-2 border-t border-[#DCEAE7] dark:border-[#1E3631] flex items-center justify-between text-xs text-[#43605B] dark:text-[#9CBAB4]">
              <span>نهاية المياه (القاهرة)</span>
              <span>{endDay}</span>
            </div>
            <p className="font-mono text-xl font-bold text-[#0D6E6E] dark:text-[#2DD4BF]">
              {formatCairoTime12(target.endEpochMs)}
            </p>
          </div>

          <div className="rounded-xl bg-[#FFFBF5] dark:bg-[#1D1810] border border-[#EAD4B3] dark:border-[#49371E] px-3.5 py-2.5 text-xs text-[#7A5B36] dark:text-[#C4A882] space-y-1">
            <div className="flex items-center justify-between">
              <span>المقابل بالتوقيت الغروبي:</span>
              <span className="font-mono font-bold text-[#92400E] dark:text-[#FBBF24]">
                {target.anchorEpochMs !== undefined
                  ? `${formatGhurubiFromAnchor(target.startEpochMs, target.anchorEpochMs)} ← ${formatGhurubiFromAnchor(target.endEpochMs, target.anchorEpochMs)}`
                  : `${formatGhurubiTime12(target.startEpochMs, maghribCache, maghribOffsetMinutes)} ← ${formatGhurubiTime12(target.endEpochMs, maghribCache, maghribOffsetMinutes)}`}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>إجمالي المدة:</span>
              <span className="font-semibold text-[#14201C] dark:text-[#EDF2F0]">
                {formatDurationVerbose(target.durationMinutes)}
              </span>
            </div>
            <p className="pt-1 text-[11px] opacity-85">
              التاريخ: {formatCairoDateFull(target.startEpochMs)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full min-h-[44px] rounded-xl bg-[#0D6E6E] text-sm font-semibold text-white hover:bg-[#095454]"
        >
          إغلاق
        </button>
      </div>
    </div>
  );
}
