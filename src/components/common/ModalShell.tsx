import React, { useId } from 'react';
import { X } from 'lucide-react';

interface ModalShellProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  onClose: () => void;
  maxWidthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  asForm?: boolean;
  onSubmit?: (e: React.FormEvent) => void;
}

/**
 * Responsive accessible modal shell:
 * - Renders as a thumb-friendly bottom sheet on compact screens (`< sm`)
 *   and a centered dialog card on tablets/desktop (`sm:+`).
 * - Features a sticky header with Close button, scrollable body, and sticky safe-area footer.
 */
export const ModalShell: React.FC<ModalShellProps> = ({
  title,
  subtitle,
  icon,
  onClose,
  maxWidthClass = 'max-w-lg',
  children,
  footer,
  asForm = false,
  onSubmit,
}) => {
  const titleId = useId();

  const cardClasses = `relative w-full ${maxWidthClass} bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-slate-200/90 dark:border-slate-700/90 max-h-[92dvh] sm:max-h-[90vh] flex flex-col overflow-hidden animate-fade-in`;

  const inner = (
    <>
      {/* Mobile sheet grab handle */}
      <div className="sm:hidden flex justify-center pt-2.5 pb-1 flex-shrink-0">
        <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
      </div>

      {/* Sticky Header */}
      <div className="flex items-start justify-between gap-3 px-4 sm:px-6 pt-2 sm:pt-5 pb-3 border-b border-slate-100 dark:border-slate-800 flex-shrink-0">
        <div className="flex items-start gap-3 min-w-0">
          {icon && <div className="flex-shrink-0">{icon}</div>}
          <div className="min-w-0">
            <h3
              id={titleId}
              className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-snug"
            >
              {title}
            </h3>
            {subtitle && (
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                {subtitle}
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="w-9 h-9 -mr-1 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center flex-shrink-0 transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-4">
        {children}
      </div>

      {/* Sticky Safe-Area Footer */}
      {footer && (
        <div className="flex-shrink-0 px-4 sm:px-6 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/95">
          {footer}
        </div>
      )}
    </>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-contain"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      {asForm ? (
        <form
          onSubmit={onSubmit}
          onClick={(e) => e.stopPropagation()}
          className={cardClasses}
        >
          {inner}
        </form>
      ) : (
        <div onClick={(e) => e.stopPropagation()} className={cardClasses}>
          {inner}
        </div>
      )}
    </div>
  );
};
