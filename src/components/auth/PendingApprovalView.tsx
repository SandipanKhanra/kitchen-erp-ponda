import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useKitchen } from '../../context/KitchenContext';
import { useToast } from '../../context/ToastContext';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { AppLogo } from '../common/AppLogo';
import {
  Clock,
  ShieldAlert,
  Building2,
  LogOut,
  RefreshCw,
  Sun,
  Moon,
  Mail,
} from 'lucide-react';

export const PendingApprovalView: React.FC = () => {
  const {
    currentUser,
    currentCenter,
    refreshCurrentUserProfile,
    logout,
  } = useAuth();
  const { theme, toggleTheme } = useKitchen();
  const { showToast } = useToast();
  const [checking, setChecking] = useState(false);

  const isRejected = currentUser.approvalStatus === 'rejected';
  const centerLabel = currentUser.centerName || currentCenter.name || 'your selected center';

  const handleCheckStatus = async () => {
    setChecking(true);
    try {
      const updated = await refreshCurrentUserProfile();
      if (!updated || updated.approvalStatus === 'pending_approval') {
        showToast(
          `Still waiting for an Admin of ${centerLabel} to approve your access.`,
          'info'
        );
      } else if (updated.approvalStatus === 'rejected') {
        showToast('Your access request was declined by the Center Admin.', 'error');
      } else {
        showToast(`Approved! Welcome to ${centerLabel}.`, 'success');
      }
    } catch {
      showToast('Could not check approval status right now. Please try again.', 'error');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="w-full flex items-center justify-center py-6 sm:py-10 px-3 sm:px-4">
      <div className="relative w-full max-w-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-3xl shadow-2xl border-x border-slate-200/80 dark:border-slate-800 border-t-2 border-t-orange-500/80 border-b-2 border-b-indigo-500/45 p-5 sm:p-7 space-y-5">
        {/* Top Bar: Identity + Status + Quick Controls */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <AppLogo variant="badge" className="w-10 h-10 flex-shrink-0 drop-shadow-sm" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-orange-600 dark:text-orange-400 uppercase tracking-wider truncate">
                Hare Krishna, {currentUser.name || 'Devotee'}
              </p>
              <span
                className={`inline-flex items-center gap-1 mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                  isRejected
                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                }`}
              >
                {isRejected ? <ShieldAlert className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                <span>{isRejected ? 'Rejected' : 'Pending Approval'}</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="Toggle Dark / Light Theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-600" />
              )}
            </button>
            <button
              type="button"
              onClick={logout}
              className="p-2 rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Message */}
        <div className="space-y-1.5">
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            {isRejected ? 'Access Request Declined' : 'Awaiting Center Admin Approval'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {isRejected
              ? `An Admin for ${centerLabel} declined your request. Please contact your center coordinator if needed.`
              : `Your account is verified. A Center Admin of ${centerLabel} must approve your access before you can enter.`}
          </p>
        </div>

        {/* Flexible 2-Column Info Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5 text-orange-500" />
              <span>Center</span>
            </span>
            <div className="font-extrabold text-slate-900 dark:text-white text-sm truncate">
              {centerLabel}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1">
              <Mail className="w-3.5 h-3.5 text-slate-400" />
              <span>Registered Email</span>
            </span>
            <div className="font-bold text-slate-700 dark:text-slate-200 text-xs sm:text-sm truncate">
              {currentUser.email}
            </div>
          </div>
        </div>

        {isRejected && currentUser.rejectionReason && (
          <div className="p-3.5 rounded-2xl bg-rose-50/90 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 font-medium">
            <strong>Reason:</strong> {currentUser.rejectionReason}
          </div>
        )}

        {/* Actions */}
        <div className="pt-1 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={handleCheckStatus}
            disabled={checking}
            className="flex-1 py-2.5 px-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-xl font-bold text-xs shadow-lg shadow-orange-500/20 flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
          >
            {checking ? (
              <>
                <LoadingSpinner size="xs" />
                <span>Checking...</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Check Approval Status</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={logout}
            className="py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
};
