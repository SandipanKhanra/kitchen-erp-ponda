import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Building2, Search, BarChart3, Users, CheckCircle2, XCircle, Clock } from 'lucide-react';
import { Pagination } from '../common/Pagination';
import { formatUserRole } from '../../utils/formatters';
import { CenterCostAnalytics } from './CenterCostAnalytics';
import { useModalClose } from '../../hooks/useModalClose';
import { ModalShell } from '../common/ModalShell';

export const AdminUserManagement: React.FC = () => {
  const {
    currentCenter,
    centerUsers,
    currentUser,
    assignUserRole,
    approveUserForCenter,
    rejectUserForCenter,
    raiseCenterRequest,
    isSAdmin,
  } = useAuth();
  const { showToast } = useToast();

  const [adminSubTab, setAdminSubTab] = useState<'analytics' | 'users'>('analytics');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);

  const [rejectTargetUid, setRejectTargetUid] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  useModalClose(Boolean(rejectTargetUid), () => {
    setRejectTargetUid(null);
    setRejectReason('');
  });

  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  useModalClose(isRequestModalOpen, () => setIsRequestModalOpen(false));
  const [centerName, setCenterName] = useState('');
  const [centerCode, setCenterCode] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [country] = useState('India');

  const pendingApprovalUsers = centerUsers.filter(
    (u) => u.approvalStatus === 'pending_approval'
  );

  const statusOrder: Record<string, number> = {
    pending_approval: 0,
    rejected: 1,
    approved: 2,
  };

  const filteredUsers = centerUsers
    .filter(
      (u) =>
        !searchQuery.trim() ||
        u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.role.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (u.approvalStatus || 'approved').toLowerCase().includes(searchQuery.toLowerCase())
    )
    .sort((a, b) => {
      const aRank = statusOrder[a.approvalStatus || 'approved'] ?? 2;
      const bRank = statusOrder[b.approvalStatus || 'approved'] ?? 2;
      if (aRank !== bRank) return aRank - bRank;
      return (a.name || '').localeCompare(b.name || '');
    });

  const paginatedUsers = filteredUsers.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const handleRaiseRequest = async () => {
    if (!centerName || !centerCode || !city) {
      showToast('Please fill in Center Name, Center Code, and City.', 'warning');
      return;
    }

    await raiseCenterRequest({
      name: centerName,
      code: centerCode,
      city,
      state,
      country,
    });

    showToast(`Center request for "${centerName}" submitted for Super Admin approval!`, 'success');
    setIsRequestModalOpen(false);
    setCenterName('');
    setCenterCode('');
    setCity('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col desk:flex-row justify-between items-start desk:items-center gap-4">
        <div className="flex items-center flex-wrap gap-2">
          <span className="bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-400 text-[10px] sm:text-xs font-black px-2.5 py-1 rounded-md border border-orange-200 dark:border-orange-900">
            CENTER ADMINISTRATION
          </span>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            {currentCenter.name} &bull; Devotee Management
          </h1>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full desk:w-auto">
          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 text-xs font-bold w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setAdminSubTab('analytics')}
              className={`flex items-center justify-center space-x-1.5 px-3 py-1.5 rounded-lg transition-all whitespace-nowrap ${
                adminSubTab === 'analytics'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-orange-500" />
              <span>Cost Analytics</span>
            </button>
            <button
              type="button"
              onClick={() => setAdminSubTab('users')}
              className={`flex items-center justify-center space-x-1.5 px-3 py-1.5 rounded-lg transition-all whitespace-nowrap ${
                adminSubTab === 'users'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-indigo-500" />
              <span>Devotees ({centerUsers.length})</span>
              {pendingApprovalUsers.length > 0 && (
                <span className="ml-1 px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-black animate-pulse">
                  {pendingApprovalUsers.length}
                </span>
              )}
            </button>
          </div>

          {/* Admin can raise request to add a new center (hidden for sadmin) */}
          {!isSAdmin && (
            <button
              type="button"
              onClick={() => setIsRequestModalOpen(true)}
              title="Request New Center (SAdmin Approval)"
              className="w-full sm:w-auto bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white modern-btn-primary shadow-orange-500/20"
            >
              <Building2 className="w-4 h-4" />
              <span>Request New Center</span>
            </button>
          )}
        </div>
      </div>

      {pendingApprovalUsers.length > 0 && (
        <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-300/90 dark:border-amber-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
              <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
              <span className="font-extrabold text-xs sm:text-sm">
                Pending Devotee Approvals ({pendingApprovalUsers.length})
              </span>
            </div>
            <span className="text-[11px] font-semibold text-amber-800/80 dark:text-amber-300/80">
              {currentCenter.name}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {pendingApprovalUsers.map((u) => (
              <div
                key={u.uid}
                className="bg-white/95 dark:bg-slate-900/90 p-3 rounded-xl border border-amber-200/80 dark:border-amber-900/70 flex flex-wrap items-center justify-between gap-2.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-slate-900 dark:text-white truncate">
                    {u.name || 'Unnamed Devotee'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {u.email}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => approveUserForCenter(u.uid)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1 transition"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRejectTargetUid(u.uid);
                      setRejectReason('');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 font-bold inline-flex items-center gap-1 transition"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {adminSubTab === 'analytics' ? (
        <CenterCostAnalytics />
      ) : (
        /* Feature d: Admin can only assign new admin from the existing users of a center */
        <div className="modern-card rounded-2xl overflow-hidden space-y-4 p-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-sm">
              Registered Devotees in {currentCenter.name}
            </h3>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by devotee name or email..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900 dark:text-white placeholder-slate-400"
            />
          </div>
        </div>

        {/* Mobile & Tablet Stacked Devotee Cards */}
        <div className="desk:hidden divide-y divide-slate-100 dark:divide-slate-700 rounded-xl border border-slate-100 dark:border-slate-700/60">
          {paginatedUsers.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-slate-400">
              No devotees found.
            </div>
          ) : (
            paginatedUsers.map((u) => {
              const isSelf = u.uid === currentUser.uid;
              const isPendingApproval = u.approvalStatus === 'pending_approval';
              const isRejected = u.approvalStatus === 'rejected';
              return (
                <div key={u.uid} className="p-4 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white flex items-center space-x-1.5">
                        <span className="truncate">{u.name}</span>
                        {isSelf && (
                          <span className="text-[10px] bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded font-normal flex-shrink-0">
                            You
                          </span>
                        )}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 truncate">{u.email}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold text-[10px] flex-shrink-0 ${
                        u.role === 'sadmin'
                          ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                          : u.role === 'admin'
                          ? 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {formatUserRole(u.role)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                    {isPendingApproval ? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold text-[10px]">
                        Pending Approval
                      </span>
                    ) : isRejected ? (
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 font-bold text-[10px]">
                        Rejected
                      </span>
                    ) : (
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold text-[11px]">
                        Approved &bull; {currentCenter.code}
                      </span>
                    )}
                    {u.role === 'sadmin' ? (
                      <span className="text-slate-400 font-bold text-xs">—</span>
                    ) : isPendingApproval || isRejected ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => approveUserForCenter(u.uid)}
                          className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Approve</span>
                        </button>
                        {isPendingApproval && (
                          <button
                            type="button"
                            onClick={() => {
                              setRejectTargetUid(u.uid);
                              setRejectReason('');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 font-bold inline-flex items-center gap-1"
                          >
                            <XCircle className="w-3 h-3" />
                            <span>Reject</span>
                          </button>
                        )}
                      </div>
                    ) : u.role === 'admin' ? (
                      <button
                        onClick={() => assignUserRole(u.uid, 'user')}
                        disabled={isSelf}
                        className="px-3 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 font-bold disabled:opacity-40"
                      >
                        Demote to User
                      </button>
                    ) : (
                      <button
                        onClick={() => assignUserRole(u.uid, 'admin')}
                        className="px-3 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 font-bold"
                      >
                        Promote to Admin
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden desk:block overflow-x-auto rounded-xl border border-slate-100 dark:border-slate-700/60 pb-1">
          <table className="w-full text-left text-xs min-w-[550px]">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 font-bold uppercase border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="px-6 py-3.5">Devotee Name</th>
                <th className="px-6 py-3.5">Email</th>
                <th className="px-6 py-3.5">Role</th>
                <th className="px-6 py-3.5">Access Status</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {paginatedUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-slate-400">
                    No devotees found.
                  </td>
                </tr>
              ) : (
                paginatedUsers.map((u) => {
                  const isSelf = u.uid === currentUser.uid;
                  const isPendingApproval = u.approvalStatus === 'pending_approval';
                  const isRejected = u.approvalStatus === 'rejected';
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/30">
                      <td className="px-6 py-3.5 font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                        <span>{u.name}</span>
                        {isSelf && (
                          <span className="text-[10px] bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded font-normal">
                            You
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-3.5 text-slate-500 dark:text-slate-400">{u.email}</td>
                      <td className="px-6 py-3.5">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                            u.role === 'sadmin'
                              ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                              : u.role === 'admin'
                              ? 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {formatUserRole(u.role)}
                        </span>
                      </td>
                      <td className="px-6 py-3.5">
                        {isPendingApproval ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold text-[10px]">
                            Pending Approval
                          </span>
                        ) : isRejected ? (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 font-bold text-[10px]">
                            Rejected
                          </span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            Approved ({currentCenter.code})
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-3.5 text-right space-x-2">
                        {u.role === 'sadmin' ? (
                          <span className="text-slate-400 font-bold text-xs" title="Super Admin role cannot be modified">
                            —
                          </span>
                        ) : isPendingApproval || isRejected ? (
                          <>
                            <button
                              type="button"
                              onClick={() => approveUserForCenter(u.uid)}
                              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1 transition"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            {isPendingApproval && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectTargetUid(u.uid);
                                  setRejectReason('');
                                }}
                                className="px-3 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50 font-bold inline-flex items-center gap-1 transition"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            )}
                          </>
                        ) : u.role === 'admin' ? (
                          <button
                            type="button"
                            onClick={() => assignUserRole(u.uid, 'user')}
                            disabled={isSelf}
                            className="px-3 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50 font-bold disabled:opacity-40 transition"
                            title={isSelf ? 'Cannot demote yourself' : 'Remove Admin role'}
                          >
                            Demote to User
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => assignUserRole(u.uid, 'admin')}
                            className="px-3 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 font-bold transition"
                          >
                            Promote to Admin
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          currentPage={currentPage}
          totalItems={filteredUsers.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setCurrentPage(1);
          }}
          pageSizeOptions={[4, 6, 12]}
        />
      </div>
      )}

      {/* Modal: Reject User Access */}
      {rejectTargetUid && (
        <ModalShell
          title="Decline Devotee Access"
          subtitle={`Provide an optional reason why this account cannot access ${currentCenter.name}.`}
          maxWidthClass="max-w-md"
          onClose={() => {
            setRejectTargetUid(null);
            setRejectReason('');
          }}
          footer={
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRejectTargetUid(null);
                  setRejectReason('');
                }}
                className="w-full sm:w-auto px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await rejectUserForCenter(rejectTargetUid, rejectReason);
                  setRejectTargetUid(null);
                  setRejectReason('');
                }}
                className="w-full sm:w-auto px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold"
              >
                Decline Access
              </button>
            </div>
          }
        >
          <input
            type="text"
            placeholder="e.g. Please confirm with your center coordinator"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm sm:text-xs dark:bg-slate-800 dark:text-white"
          />
        </ModalShell>
      )}

      {/* Modal: Raise Center Addition Request (Feature c) */}
      {isRequestModalOpen && (
        <ModalShell
          title="Request New Center Addition"
          subtitle={
            <>
              As an Admin, your request will be forwarded to the <strong>Super Admin</strong>. Once approved, the center will be created and open for user registration.
            </>
          }
          maxWidthClass="max-w-md"
          onClose={() => setIsRequestModalOpen(false)}
          footer={
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsRequestModalOpen(false)}
                className="w-full sm:w-auto px-4 py-2.5 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRaiseRequest}
                className="w-full sm:w-auto px-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20 transition"
              >
                Submit Request to SAdmin
              </button>
            </div>
          }
        >
          <div className="space-y-3 text-xs">
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300">Center Name</label>
              <input
                type="text"
                placeholder="e.g. ISKCON Bangalore Center"
                value={centerName}
                onChange={(e) => setCenterName(e.target.value)}
                className="w-full mt-1 p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 dark:text-white text-sm sm:text-xs"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300">Unique Code</label>
              <input
                type="text"
                placeholder="e.g. ISKCON-BLR"
                value={centerCode}
                onChange={(e) => setCenterCode(e.target.value)}
                className="w-full mt-1 p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 dark:text-white text-sm sm:text-xs"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">City</label>
                <input
                  type="text"
                  placeholder="e.g. Bangalore"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full mt-1 p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 dark:text-white text-sm sm:text-xs"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">State</label>
                <input
                  type="text"
                  placeholder="e.g. Karnataka"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full mt-1 p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 dark:text-white text-sm sm:text-xs"
                />
              </div>
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  );
};
