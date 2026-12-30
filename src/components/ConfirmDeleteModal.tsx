import { AlertTriangle } from 'lucide-react';

interface ConfirmDeleteModalProps {
  title: string;
  itemName: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDeleteModal({
  title,
  itemName,
  message,
  confirmLabel = 'تأكيد الحذف',
  onConfirm,
  onCancel,
}: ConfirmDeleteModalProps) {
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#16211E] border border-[#FECACA] dark:border-[#5C2525] p-5 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF2F2] dark:bg-[#3A1B1B] text-[#B91C1C] dark:text-[#F87171]">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3
              id="confirm-delete-title"
              className="font-display text-base font-bold text-[#14201C] dark:text-[#EDF2F0]"
            >
              {title}
            </h3>
            {itemName && (
              <p className="mt-1 text-sm font-bold text-[#B91C1C] dark:text-[#FCA5A5] truncate">
                «{itemName}»
              </p>
            )}
            <p className="mt-1.5 text-xs leading-relaxed text-[#5B6B65] dark:text-[#9CB0A8]">
              {message}
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2.5">
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 min-h-[46px] rounded-xl bg-[#B91C1C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#991B1B] transition-colors"
          >
            {confirmLabel}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 min-h-[46px] rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] px-4 py-2 text-sm font-semibold text-[#14201C] dark:text-[#EDF2F0] hover:bg-[#F2F4F1] dark:hover:bg-[#1F2E2A] transition-colors"
          >
            إلغاء
          </button>
        </div>
      </div>
    </div>
  );
}
