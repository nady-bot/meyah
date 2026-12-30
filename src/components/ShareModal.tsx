import { isNative, shareFile, shareText } from '../utils/nativeAlarm';
import { useState } from 'react';
import { CalendarPlus, Check, Copy, ImageDown, Share2, X } from 'lucide-react';
import type {
  ComputedSchedule,
  IrrigationPlan,
  MaghribOverrideCache,
} from '../types/irrigation';
import {
  buildScheduleICS,
  buildWhatsAppText,
  downloadTextFile,
  generateScheduleImageBlob,
} from '../utils/shareAndExport';

interface ShareModalProps {
  plan: IrrigationPlan;
  schedule: ComputedSchedule;
  maghribCache: MaghribOverrideCache | null;
  maghribOffsetMinutes: number;
  warnBeforeEndMinutes: number;
  onClose: () => void;
}

export function ShareModal({
  plan,
  schedule,
  maghribCache,
  maghribOffsetMinutes,
  warnBeforeEndMinutes,
  onClose,
}: ShareModalProps) {
  const [copied, setCopied] = useState(false);
  const [busyImage, setBusyImage] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const text = buildWhatsAppText(plan, schedule, maghribCache, maghribOffsetMinutes);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setStatusMsg('تم نسخ الجدول بالكامل وجاهز للصق في واتساب.');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setStatusMsg('تعذّر النسخ التلقائي — يمكنك تحديد النص أدناه ونسخه.');
    }
  };

  const handleShareText = async () => {
    if (isNative) return void shareText(plan.name, text);
    if (navigator.share) {
      try {
        await navigator.share({ title: plan.name, text });
        return;
      } catch {
        // user cancelled
      }
    }
    handleCopy();
  };

  const handleDownloadImage = async () => {
    setBusyImage(true);
    setStatusMsg('');
    try {
      const blob = await generateScheduleImageBlob(
        plan,
        schedule,
        maghribCache,
        maghribOffsetMinutes
      );
      if (!blob) {
        setStatusMsg('تعذّر إنشاء الصورة على هذا المتصفح.');
        return;
      }
      const filename = `${plan.name.replace(/\s+/g, '_')}_جدول_الري.png`;
      const file = new File([blob], filename, { type: 'image/png' });

      if (isNative) {
        await shareFile(filename, blob);
        return;
      }

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ title: plan.name, files: [file] });
          return;
        } catch {
          // fallback to download
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatusMsg('تم حفظ صورة جدول الري على هاتفك بنجاح.');
    } finally {
      setBusyImage(false);
    }
  };

  const handleExportICS = () => {
    const ics = buildScheduleICS(
      plan,
      schedule,
      maghribCache,
      maghribOffsetMinutes,
      warnBeforeEndMinutes
    );
    const filename = `${plan.name.replace(/\s+/g, '_')}_منبهات_الري.ics`;
    downloadTextFile(filename, ics, 'text/calendar;charset=utf-8');
    setStatusMsg('تم تحميل ملف التقويم — افتحه لإضافة تنبيهات بداية مياه كل شخص.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#16211E] border border-[#E2E6E1] dark:border-[#24342F] shadow-2xl overflow-hidden">
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-[#CBD4CF] dark:bg-[#31453F]" />
        </div>

        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#EDF0EC] dark:border-[#20302B]">
          <h2 className="font-display text-base font-bold text-[#14201C] dark:text-[#EDF2F0]">
            مشاركة وتصدير الجدول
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

        <div className="overflow-y-auto px-5 py-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleShareText}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D6E6E] px-4 py-3 text-sm font-semibold text-white hover:bg-[#095454]"
            >
              <Share2 className="h-4 w-4" />
              <span>مشاركة عبر واتساب</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] px-4 py-3 text-sm font-semibold text-[#14201C] dark:text-[#EDF2F0] hover:bg-[#F2F5F2] dark:hover:bg-[#1F2E2A]"
            >
              {copied ? <Check className="h-4 w-4 text-[#0D6E6E]" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? 'تم النسخ' : 'نسخ النص'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadImage}
              disabled={busyImage || schedule.turns.length === 0}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E7C99E] dark:border-[#4F3B1F] bg-[#FFFBF5] dark:bg-[#1D1810] px-4 py-3 text-sm font-semibold text-[#92400E] dark:text-[#FBBF24] disabled:opacity-40"
            >
              <ImageDown className="h-4 w-4" />
              <span>{busyImage ? 'جاري الرسم...' : 'حفظ كصورة (PNG)'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportICS}
              disabled={schedule.turns.length === 0}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] px-4 py-3 text-sm font-semibold text-[#14201C] dark:text-[#EDF2F0] hover:bg-[#F2F5F2] dark:hover:bg-[#1F2E2A] disabled:opacity-40"
            >
              <CalendarPlus className="h-4 w-4 text-[#0D6E6E] dark:text-[#2DD4BF]" />
              <span>تصدير منبهات التقويم</span>
            </button>
          </div>

          {statusMsg && (
            <p className="rounded-xl bg-[#EEF8F6] dark:bg-[#132924] px-3.5 py-2.5 text-xs font-medium text-[#0D6E6E] dark:text-[#2DD4BF]">
              {statusMsg}
            </p>
          )}

          <div>
            <p className="text-xs font-semibold text-[#4C5C56] dark:text-[#A6B7B1] mb-1.5">
              معاينة رسالة واتساب
            </p>
            <textarea
              readOnly
              value={text}
              rows={9}
              className="w-full rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] bg-[#FAFBF9] dark:bg-[#101916] p-3 text-xs leading-relaxed text-[#14201C] dark:text-[#EDF2F0] focus:outline-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
