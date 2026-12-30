import { Capacitor } from '@capacitor/core';
import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (Capacitor.isNativePlatform()) return null;
  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          compact
            ? 'inline-flex items-center gap-1.5 rounded-lg bg-[#0D6E6E] px-3 py-2 text-xs font-semibold text-white hover:bg-[#095454] transition-colors whitespace-nowrap shrink-0 min-h-[40px]'
            : 'inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D6E6E] px-4 py-3 text-sm font-semibold text-white hover:bg-[#095454] transition-colors min-h-[48px]'
        }
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>تثبيت التطبيق على الهاتف</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            compact
              ? 'inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD7] dark:border-[#2C3F39] px-3 py-2 text-xs font-medium text-[#14201C] dark:text-[#EDF2F0] hover:bg-[#EDF1ED] dark:hover:bg-[#1E2C28] transition-colors whitespace-nowrap shrink-0 min-h-[40px]'
              : 'inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#D4DCD7] dark:border-[#2C3F39] px-4 py-3 text-sm font-semibold text-[#14201C] dark:text-[#EDF2F0] hover:bg-[#EDF1ED] dark:hover:bg-[#1E2C28] transition-colors min-h-[48px]'
          }
        >
          <Download className="h-4 w-4 shrink-0" />
          <span>طريقة التثبيت</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#16211E] p-6 border border-[#E2E6E1] dark:border-[#253530] shadow-xl">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-base font-bold text-[#14201C] dark:text-[#EDF2F0]">
                  التثبيت على الشاشة الرئيسية
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#5B6B65] hover:bg-[#F2F4F1] dark:hover:bg-[#1F2E2A]"
                  aria-label="إغلاق"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="text-sm leading-relaxed text-[#42524C] dark:text-[#B9C7C1]">
                1. اضغط على زر <strong>المشاركة</strong> في شريط المتصفح.
                <br />
                2. اختر <strong>إضافة إلى الشاشة الرئيسية</strong> ليعمل التطبيق دون إنترنت.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-[#0D6E6E] py-3 text-sm font-semibold text-white min-h-[44px]"
              >
                حسناً
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
