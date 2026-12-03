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
      <div className="relative w-full max-w-md bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-3xl shadow-2xl border-x border-slate-200/80 dark:border-slate-800 border-t-2 border-t-orange-500/80 border-b-2 border-b-indigo-500/45 p-6 sm:p-8 transition-all">
        {/* Glow Ambient Effect */}
        <div className="absolute -top-24 -left-24 w-48 h-48 bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Top Actions */}
        <div className="absolute top-4 right-4 z-20 flex items-center space-x-1.5">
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

        <div className="text-center space-y-3">
          <div className="inline-flex items-center justify-center mb-1">
            <AppLogo variant="badge" className="w-12 h-12 drop-shadow-md" />
          </div>

          <div
            className={`mx-auto w-12 h-12 rounded-2xl flex items-center justify-center border ${
              isRejected
                ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400'
                : 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400'
            }`}
          >
            {isRejected ? <ShieldAlert className="w-6 h-6" /> : <Clock className="w-6 h-6" />}
          </div>

          <p className="text-xs font-bold text-orange-600 dark:text-orange-400 uppercase tracking-wider">
            Hare Krishna, {currentUser.name || 'Devotee'}
          </p>

          <h1 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
            {isRejected ? 'Access Request Declined' : 'Awaiting Center Admin Approval'}
          </h1>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {isRejected
              ? `An Admin for ${centerLabel} declined your access request. Please contact your center coordinator if you believe this was a mistake.`
              : `Your registration is verified. An Admin of ${centerLabel} must approve your account before you can access the app and create menu plans.`}
          </p>
        </div>

        {/* Account & Center Summary */}
        <div className="mt-5 p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-orange-500" />
              <span>Center</span>
            </span>
            <span className="font-bold text-slate-900 dark:text-white truncate">{centerLabel}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-slate-400" />
              <span>Email</span>
            </span>
            <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">{currentUser.email}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Status</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                isRejected
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
              }`}
            >
              {isRejected ? 'Rejected' : 'Pending Approval'}
            </span>
          </div>
          {isRejected && currentUser.rejectionReason && (
            <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700 text-[11px] text-rose-600 dark:text-rose-400 font-medium">
              Reason: {currentUser.rejectionReason}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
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
