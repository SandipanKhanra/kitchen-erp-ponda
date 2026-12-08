import React, { useMemo, useState } from 'react';
import { useKitchen } from '../../context/KitchenContext';
import { useToast } from '../../context/ToastContext';
import { useModalClose } from '../../hooks/useModalClose';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { calculateMultiPlanRequirements, getPlanTimingStatus } from '../../core/menuPlanUtils';
import {
  Download,
  ShoppingBag,
  Calendar,
  DollarSign,
  PackageCheck,
  Layers,
  Search,
  ChevronDown,
  ChevronUp,
  Utensils,
  Eye,
  EyeOff,
  CheckCircle2,
  RotateCcw,
  X,
} from 'lucide-react';
import { MealSlotKey } from '../../types/menu';
import { Pagination } from '../common/Pagination';
import { NumericInput } from '../common/NumericInput';
import { ModalShell } from '../common/ModalShell';
import { formatDateDDMMYYYY } from '../../utils/formatters';

export const DaywiseAndShoppingView: React.FC = () => {
  const {
    menuPlans,
    activeMenuPlan,
    selectMenuPlan,
    requisitionSummary,
    recipeMap,
    stockMap,
    programs,
    confirmMealStockUsage,
    revertMealStockUsage,
    revertDayStockUsage,
  } = useKitchen();
  const { showToast } = useToast();
  const [subView, setSubView] = useState<'shopping' | 'daywise'>('shopping');
  const [scopeMode, setScopeMode] = useState<'single' | 'multi'>('single');
  const [selectedPlanIds, setSelectedPlanIds] = useState<string[]>(() =>
    menuPlans.map((p) => p.id)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [shoppingPage, setShoppingPage] = useState(1);
  const [shoppingPageSize, setShoppingPageSize] = useState(10);
  const [dayPage, setDayPage] = useState(1);
  const [dayPageSize, setDayPageSize] = useState(5);
  const [focusedDayMobile, setFocusedDayMobile] = useState<string | null>(null);

  const effectiveSelectedPlans = useMemo(() => {
    if (scopeMode === 'single') return [activeMenuPlan];
    const matched = menuPlans.filter((p) => selectedPlanIds.includes(p.id));
    return matched.length > 0 ? matched : [activeMenuPlan];
  }, [scopeMode, menuPlans, selectedPlanIds, activeMenuPlan]);

  const activeSummary = useMemo(() => {
    if (scopeMode === 'single') return requisitionSummary;
    return calculateMultiPlanRequirements(effectiveSelectedPlans, recipeMap, stockMap, programs);
  }, [scopeMode, requisitionSummary, effectiveSelectedPlans, recipeMap, stockMap, programs]);

  const toggleMultiPlanId = (planId: string) => {
    setSelectedPlanIds((prev) =>
      prev.includes(planId) ? prev.filter((id) => id !== planId) : [...prev, planId]
    );
    setShoppingPage(1);
    setDayPage(1);
  };

  // Confirm Meal Usage modal state
  const [usageModalTarget, setUsageModalTarget] = useState<{
    dayNumber: number;
    mealKey: MealSlotKey;
    label: string;
  } | null>(null);
  const [usageEdits, setUsageEdits] = useState<
    Array<{ ingredientId: string; name: string; unit: string; unitPrice: number; currentStock: number; actualQty: number }>
  >([]);
  const [isConfirmingUsage, setIsConfirmingUsage] = useState(false);

  useModalClose(usageModalTarget !== null, () => setUsageModalTarget(null));

  const MEAL_SLOT_ORDER: Array<{ key: MealSlotKey; label: string }> = [
    { key: 'breakfast', label: 'Breakfast' },
    { key: 'brahmacariBreakfast', label: 'Ashram Breakfast' },
    { key: 'lunch', label: 'Lunch' },
    { key: 'brahmacariLunch', label: 'Ashram Lunch' },
    { key: 'dinner', label: 'Dinner' },
  ];

  const openConfirmMealUsageModal = (dayNum: number, mealKey: MealSlotKey, label: string) => {
    const dayReq = activeSummary.dailyRequirements.find((d) => d.dayNumber === dayNum);
    const mealReq = dayReq?.meals?.[mealKey];
    if (!mealReq || mealReq.ingredients.length === 0) {
      showToast(`No ingredients calculated for ${label} on Day ${dayNum} yet.`, 'warning');
      return;
    }
    setUsageEdits(
      mealReq.ingredients.map((ing) => {
        const stock = stockMap.get(ing.ingredientId);
        return {
          ingredientId: ing.ingredientId,
          name: ing.name,
          unit: stock?.measureIndex || ing.measureIndex,
          unitPrice: stock?.price ?? ing.unitPrice,
          currentStock: stock?.currentStock ?? 0,
          actualQty: ing.requiredQty,
        };
      })
    );
    setUsageModalTarget({ dayNumber: dayNum, mealKey, label });
  };

  const handleConfirmUsage = async () => {
    if (!usageModalTarget) return;
    setIsConfirmingUsage(true);
    try {
      await confirmMealStockUsage(
        usageModalTarget.dayNumber,
        usageModalTarget.mealKey,
        usageEdits.map((u) => ({ ingredientId: u.ingredientId, actualQty: u.actualQty }))
      );
      showToast(
        `Day ${usageModalTarget.dayNumber} • ${usageModalTarget.label} stock usage confirmed & deducted!`,
        'success'
      );
      setUsageModalTarget(null);
    } catch {
      showToast('Failed to confirm meal stock usage. Please try again.', 'error');
    } finally {
      setIsConfirmingUsage(false);
    }
  };

  const handleRevertMealUsage = async (dayNum: number, mealKey: MealSlotKey, label: string) => {
    if (!window.confirm(`Revert stock deduction for Day ${dayNum} (${label})? Deducted quantities will be restored to stock.`)) {
      return;
    }
    try {
      await revertMealStockUsage(dayNum, mealKey);
      showToast(`Reverted Day ${dayNum} (${label}) stock deduction.`, 'info');
    } catch {
      showToast('Failed to revert meal usage.', 'error');
    }
  };

  const handleRevertUsage = async (dayNum: number) => {
    if (!window.confirm(`Revert legacy full-day stock deduction for Day ${dayNum}? All deducted quantities will be restored to stock.`)) {
      return;
    }
    try {
      await revertDayStockUsage(dayNum);
      showToast(`Reverted Day ${dayNum} stock deduction.`, 'info');
    } catch {
      showToast('Failed to revert day usage.', 'error');
    }
  };

  // Expanded individual item cost breakdown per recipe
  const [expandedRecipeIds, setExpandedRecipeIds] = useState<Record<string, boolean>>({});
  // Per-day view mode: 'recipes' (per-recipe cost breakdown) or 'items' (consolidated all items cost)
  const [dayViewMode, setDayViewMode] = useState<Record<number, 'recipes' | 'items'>>({});

  const toggleRecipeExpand = (key: string) => {
    setExpandedRecipeIds((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const setDayMode = (dayNum: number, mode: 'recipes' | 'items') => {
    setDayViewMode((prev) => ({
      ...prev,
      [dayNum]: mode,
    }));
  };

  /**
   * Export the procurement / purchase order sheet for the market or vendors.
   * As requested: strictly excludes total need, current stock, unit price, and estimated cost.
   * Only includes essential purchase procurement columns: S.No., Category, Item Name, Brand, Quantity to Purchase, Unit.
   */
  const handleExportCSV = () => {
    const headers = ['S.No.,Category,Item Name,Brand,Quantity to Purchase,Unit'];
    const itemsToPurchase = activeSummary.shoppingList.filter((item) => item.netToPurchase > 0);
    const exportList = itemsToPurchase.length > 0 ? itemsToPurchase : activeSummary.shoppingList;

    const rows = exportList.map((item, idx) =>
      `"${idx + 1}","${item.category}","${item.name}","${item.brand || '-'}",${item.netToPurchase},"${item.measureIndex}"`
    );

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `ponda_kitchen_purchase_order_${activeSummary.startDate}_to_${activeSummary.endDate}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredShopping = activeSummary.shoppingList.filter(
    (item) =>
      !searchQuery.trim() ||
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.brand.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.category.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const paginatedShopping = filteredShopping.slice(
    (shoppingPage - 1) * shoppingPageSize,
    shoppingPage * shoppingPageSize
  );

  const paginatedDays = activeSummary.dailyRequirements.slice(
    (dayPage - 1) * dayPageSize,
    dayPage * dayPageSize
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Day-Wise Demand & Consolidated Shopping Requisition
          </h1>
        </div>

        <div className="toolbar-btn-row">
          <div className="toolbar-pill-group text-xs font-bold">
            <button
              onClick={() => {
                setSubView('shopping');
                setSearchQuery('');
              }}
              className={`px-3.5 py-1.5 rounded-lg transition-all ${
                subView === 'shopping'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Shopping List ({activeSummary.shoppingList.length})
            </button>
            <button
              onClick={() => {
                setSubView('daywise');
                setSearchQuery('');
              }}
              className={`px-3.5 py-1.5 rounded-lg transition-all ${
                subView === 'daywise'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Daily Usage & Costs ({activeSummary.dailyRequirements.length} Days)
            </button>
          </div>

          <button
            onClick={handleExportCSV}
            className="flex items-center space-x-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white px-4 py-2 rounded-xl text-xs font-bold border-t border-t-white/30 border-b-2 border-b-emerald-900/50 shadow-md shadow-emerald-600/20 transition"
            title="Download purchase order list without internal stocks and prices"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export Purchase Order (CSV)</span>
          </button>
        </div>
      </div>

      {/* Multi-Plan Procurement Selector Bar */}
      <div className="modern-card p-4 rounded-2xl space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs">
            <Calendar className="w-4 h-4 text-orange-500 flex-shrink-0" />
            <span className="font-extrabold text-slate-800 dark:text-white">
              Menu Cycle Scope ({menuPlans.length} Scheduled):
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl font-bold">
              <button
                type="button"
                onClick={() => {
                  setScopeMode('single');
                  setShoppingPage(1);
                  setDayPage(1);
                }}
                className={`px-3 py-1 rounded-lg transition ${
                  scopeMode === 'single'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Single 15-Day Plan
              </button>
              <button
                type="button"
                onClick={() => {
                  setScopeMode('multi');
                  setSelectedPlanIds((prev) =>
                    prev.length > 0 ? prev : menuPlans.map((p) => p.id)
                  );
                  setShoppingPage(1);
                  setDayPage(1);
                }}
                className={`px-3 py-1 rounded-lg transition ${
                  scopeMode === 'multi'
                    ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Combine Multiple Plans
              </button>
            </div>

            {scopeMode === 'multi' && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlanIds(
                      menuPlans
                        .filter((p) => getPlanTimingStatus(p) !== 'past')
                        .map((p) => p.id)
                    );
                    setShoppingPage(1);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-bold text-slate-700 dark:text-slate-200"
                >
                  All Upcoming
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlanIds(
                      menuPlans.filter((p) => p.status === 'approved').map((p) => p.id)
                    );
                    setShoppingPage(1);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 font-bold text-emerald-700 dark:text-emerald-300"
                >
                  Approved Only
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {menuPlans.map((plan) => {
            const timing = getPlanTimingStatus(plan);
            const isSelected =
              scopeMode === 'single'
                ? plan.id === activeMenuPlan.id
                : selectedPlanIds.includes(plan.id);
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => {
                  if (scopeMode === 'single') {
                    selectMenuPlan(plan.id);
                    setShoppingPage(1);
                    setDayPage(1);
                  } else {
                    toggleMultiPlanId(plan.id);
                  }
                }}
                className={`flex-shrink-0 text-left px-3 py-2 rounded-xl border text-xs transition ${
                  isSelected
                    ? 'bg-orange-50/90 dark:bg-orange-950/40 border-orange-400 dark:border-orange-600 ring-1 ring-orange-400/50'
                    : 'bg-white/80 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 hover:border-orange-300'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  {scopeMode === 'multi' && (
                    <input
                      type="checkbox"
                      checked={isSelected}
                      readOnly
                      className="accent-orange-500 rounded pointer-events-none"
                    />
                  )}
                  <span
                    className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                      timing === 'current'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/70 dark:text-emerald-300'
                        : timing === 'upcoming'
                        ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-300'
                        : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {timing === 'current' ? 'LIVE' : timing === 'upcoming' ? 'UPCOMING' : 'PAST'}
                  </span>
                  <span
                    className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                      plan.status === 'approved'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                        : plan.status === 'pending_approval'
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {plan.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="font-extrabold text-slate-900 dark:text-white mt-1 truncate max-w-[180px]">
                  {plan.title}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  {formatDateDDMMYYYY(plan.startDate)} → {formatDateDDMMYYYY(plan.endDate)}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <div className="modern-card p-4 sm:p-5 rounded-2xl">
          <span className="text-[10px] font-bold text-slate-400 uppercase">Total Menu Cost</span>
          <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
            ₹{activeSummary.totalMenuCost.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {scopeMode === 'multi'
              ? `Across ${effectiveSelectedPlans.length} plan(s)`
              : 'Gross 15-day value'}
          </span>
        </div>

        <div className="bg-white/85 dark:bg-slate-900/80 backdrop-blur-md p-4 sm:p-5 rounded-2xl border-x border-slate-200/60 dark:border-slate-800/70 border-t-2 border-t-emerald-500/75 border-b-2 border-b-teal-500/40 shadow-sm">
          <span className="text-[10px] font-bold text-slate-400 uppercase">Net To Procure</span>
          <div className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
            ₹{activeSummary.totalNetProcurementCost.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">After deducting stock</span>
        </div>

        <div className="bg-white/85 dark:bg-slate-900/80 backdrop-blur-md p-4 sm:p-5 rounded-2xl border-x border-slate-200/60 dark:border-slate-800/70 border-t-2 border-t-amber-500/75 border-b-2 border-b-rose-500/40 shadow-sm">
          <span className="text-[10px] font-bold text-slate-400 uppercase">Items To Purchase</span>
          <div className="text-xl sm:text-2xl font-black text-orange-600 dark:text-orange-400 mt-1">
            {activeSummary.shoppingList.filter((i) => i.netToPurchase > 0).length} of{' '}
            {activeSummary.shoppingList.length}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">In Shopping Sheet</span>
        </div>

        <div className="bg-white/85 dark:bg-slate-900/80 backdrop-blur-md p-4 sm:p-5 rounded-2xl border-x border-slate-200/60 dark:border-slate-800/70 border-t-2 border-t-indigo-500/75 border-b-2 border-b-purple-500/40 shadow-sm">
          <span className="text-[10px] font-bold text-slate-400 uppercase">Operational Span</span>
          <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
            {activeSummary.dailyRequirements.length || 15} Days
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {formatDateDDMMYYYY(activeSummary.startDate)} to {formatDateDDMMYYYY(activeSummary.endDate)}
          </span>
        </div>
      </div>

      {/* SubView 1: Shopping Requisition Sheet (Stock Deducted) */}
      {subView === 'shopping' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Showing {filteredShopping.length} items
            </span>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search shopping list..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShoppingPage(1);
                }}
                className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900 dark:text-white placeholder-slate-400"
              />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
            <div className="overflow-x-auto pb-1">
              <table className="w-full text-left text-xs min-w-[700px]">
                <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 font-bold uppercase border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="px-6 py-4">Category</th>
                    <th className="px-6 py-4">Item Name</th>
                    <th className="px-6 py-4">Brand</th>
                    <th className="px-6 py-4">Total Period Demand</th>
                    <th className="px-6 py-4">Current Stock</th>
                    <th className="px-6 py-4">Net To Purchase</th>
                    <th className="px-6 py-4">Unit Rate</th>
                    <th className="px-6 py-4">Estimated Purchase Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {paginatedShopping.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-10 text-center text-slate-400">
                        No shopping items found matching your search.
                      </td>
                    </tr>
                  ) : (
                    paginatedShopping.map((item) => (
                      <tr key={item.ingredientId} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/30">
                        <td className="px-6 py-3.5">
                          <span className="bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded text-[10px] font-bold">
                            {item.category}
                          </span>
                        </td>
                        <td className="px-6 py-3.5 font-bold text-slate-900 dark:text-white">{item.name}</td>
                        <td className="px-6 py-3.5 text-slate-500 dark:text-slate-400">{item.brand}</td>
                        <td className="px-6 py-3.5 text-slate-700 dark:text-slate-300 font-medium">
                          {item.totalPeriodDemand} {item.measureIndex}
                        </td>
                        <td className="px-6 py-3.5 text-slate-500 dark:text-slate-400 font-medium">
                          {item.currentStock} {item.measureIndex}
                        </td>
                        <td className="px-6 py-3.5">
                          {item.netToPurchase > 0 ? (
                            <span className="font-extrabold text-orange-600 dark:text-orange-400">
                              {item.netToPurchase} {item.measureIndex}
                            </span>
                          ) : (
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">Covered in Stock</span>
                          )}
                        </td>
                        <td className="px-6 py-3.5 font-mono text-slate-500 dark:text-slate-400">₹{item.currentPrice.toFixed(2)}</td>
                        <td className="px-6 py-3.5 font-extrabold text-slate-900 dark:text-white">
                          {item.estimatedPurchaseCost > 0 ? `₹${item.estimatedPurchaseCost.toFixed(2)}` : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <Pagination
            currentPage={shoppingPage}
            totalItems={filteredShopping.length}
            pageSize={shoppingPageSize}
            onPageChange={setShoppingPage}
            onPageSizeChange={(size) => {
              setShoppingPageSize(size);
              setShoppingPage(1);
            }}
            pageSizeOptions={[5, 10, 20]}
          />
        </div>
      )}

      {/* SubView 2: Day-by-Day Itemized Usage & Cost Breakdown */}
      {subView === 'daywise' && (
        <div className="space-y-5">
          {scopeMode === 'multi' && (
            <div className="px-4 py-2.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-800 dark:text-indigo-200 font-semibold">
              Showing combined daily breakdown across {effectiveSelectedPlans.length} plan(s). Switch to &ldquo;Single 15-Day Plan&rdquo; above to confirm or revert daily stock deductions.
            </div>
          )}
          {paginatedDays.map((day, idx) => {
            const currentMode = dayViewMode[day.dayNumber] || 'recipes';
            const daySchedule = scopeMode === 'single' ? activeMenuPlan.days[day.dayNumber] : undefined;
            const isDeducted = Boolean(daySchedule?.stockDeducted);
            const dayKey = `${day.date}-${day.dayNumber}`;
            const isMobileExpanded =
              focusedDayMobile === dayKey || (focusedDayMobile === null && idx === 0);

            return (
              <div
                key={dayKey}
                className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 p-4 sm:p-6 shadow-sm space-y-4"
              >
                {/* Day Header with Cost Summary and View Switcher */}
                <div
                  onClick={() => setFocusedDayMobile(dayKey)}
                  className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-slate-100 dark:border-slate-700/80 pb-3 sm:pb-4 gap-3 cursor-pointer desk:cursor-default"
                >
                  <div className="w-full sm:w-auto flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                        <span className="bg-orange-100 dark:bg-orange-950 text-orange-700 dark:text-orange-400 text-xs font-black px-2.5 py-1 rounded-md">
                          DAY {day.dayNumber}
                        </span>
                        <span className="font-extrabold text-slate-900 dark:text-white text-base">
                          {formatDateDDMMYYYY(day.date)}
                        </span>
                        {day.isEkadashi && (
                          <span className="bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 text-xs font-bold px-2.5 py-0.5 rounded-full border border-purple-300">
                            ✨ {day.occasionName || 'Ekadashi Fasting'}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 mt-1 flex items-center flex-wrap gap-x-2 gap-y-0.5">
                        <span>{day.totalHeadcount} Total Meals Served</span>
                        {day.programDinnerCount && day.programDinnerCount > 0 && (
                          <span className="text-purple-600 dark:text-purple-400 font-semibold">
                            (incl. +{day.programDinnerCount} Program: {day.programDinnerNames?.join(', ')})
                          </span>
                        )}
                        <span>&bull;</span>
                        <span>Avg ₹{(day.costPerPerson || 0).toFixed(2)} / meal portion</span>
                      </div>
                    </div>
                    <div className="desk:hidden flex items-center gap-2 flex-shrink-0">
                      <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                        ₹{day.dayTotalCost.toFixed(0)}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 transition-transform ${
                          isMobileExpanded ? 'rotate-180 text-orange-500' : ''
                        }`}
                      />
                    </div>
                  </div>

                  <div
                    onClick={(e) => e.stopPropagation()}
                    className={`${isMobileExpanded ? 'flex' : 'hidden desk:flex'} flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end`}
                  >
                    {/* Legacy full-day revert if previously confirmed before per-meal tracking */}
                    {scopeMode === 'single' && isDeducted && (
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Full Day Deducted</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRevertUsage(day.dayNumber)}
                          className="h-8 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1 transition"
                          title="Restore deducted stock for this day"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Revert</span>
                        </button>
                      </div>
                    )}

                    {/* View Switcher: Per-Menu Cost vs Consolidated All Items Cost */}
                    <div className="flex bg-slate-100 dark:bg-slate-700/60 p-1 rounded-xl text-xs font-bold">
                      <button
                        onClick={() => setDayMode(day.dayNumber, 'recipes')}
                        className={`px-3 py-1.5 rounded-lg transition-all ${
                          currentMode === 'recipes'
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Per-Menu Cost ({day.recipes?.length || 0})
                      </button>
                      <button
                        onClick={() => setDayMode(day.dayNumber, 'items')}
                        className={`px-3 py-1.5 rounded-lg transition-all ${
                          currentMode === 'items'
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        All Items Cost ({day.ingredients.length})
                      </button>
                    </div>

                    <div className="text-right">
                      <div className="text-[10px] text-slate-400 font-bold uppercase">Day Cost</div>
                      <div className="text-base sm:text-lg font-black text-emerald-600 dark:text-emerald-400">
                        ₹{day.dayTotalCost.toFixed(2)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Mode 1: Per-Menu Cost + Per-Meal Confirmation */}
                <div className={`${isMobileExpanded ? 'block' : 'hidden desk:block'} space-y-4`}>
                {scopeMode === 'single' && !isDeducted && (
                  <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2">
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Meal-Wise Confirmation (Confirm each meal to deduct its stock)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {MEAL_SLOT_ORDER.map(({ key, label }) => {
                        const mealSummary = day.meals?.[key];
                        const mealDeducted = Boolean(daySchedule?.mealStockDeductions?.[key]?.deducted);
                        const hasDemand = Boolean(
                          mealSummary && mealSummary.headcount > 0 && mealSummary.ingredients.length > 0
                        );
                        if (!hasDemand && !mealDeducted) return null;

                        if (mealDeducted) {
                          return (
                            <div
                              key={key}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{label}: Deducted</span>
                              <button
                                type="button"
                                onClick={() => handleRevertMealUsage(day.dayNumber, key, label)}
                                className="ml-1 px-1.5 py-0.5 rounded-lg bg-white/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-rose-600 text-[10px] font-bold inline-flex items-center gap-0.5 transition"
                                title={`Revert stock deduction for ${label}`}
                              >
                                <RotateCcw className="w-2.5 h-2.5" />
                                <span>Revert</span>
                              </button>
                            </div>
                          );
                        }

                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => openConfirmMealUsageModal(day.dayNumber, key, label)}
                            className="h-8 px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 bg-gradient-to-b from-emerald-500 to-emerald-600 text-white border border-emerald-600/80 shadow-sm hover:brightness-105 transition cursor-pointer"
                            title={`Confirm & deduct stock used for ${label}`}
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                            <span>
                              Confirm {label} ({mealSummary?.headcount || 0} Pax)
                            </span>
                          </button>
                        );
                      })}
                      {MEAL_SLOT_ORDER.every(({ key }) => {
                        const mealSummary = day.meals?.[key];
                        const mealDeducted = Boolean(daySchedule?.mealStockDeductions?.[key]?.deducted);
                        return !mealDeducted && !(mealSummary && mealSummary.headcount > 0 && mealSummary.ingredients.length > 0);
                      }) && (
                        <span className="text-[11px] text-slate-400">
                          Assign menus with headcount in the 15-Day Menu Planner to enable meal confirmation.
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {currentMode === 'recipes' && (
                  <div className="space-y-3">
                    {(!day.recipes || day.recipes.length === 0) ? (
                      <div className="py-8 text-center text-slate-400 text-xs">
                        No menus assigned for Day {day.dayNumber}. Use the 15-Day Menu Planner to assign dishes.
                      </div>
                    ) : (
                      day.recipes.map((rec, rIdx) => {
                        const recipeKey = `d${day.dayNumber}_r${rIdx}_${rec.recipeId}`;
                        const isExpanded = !!expandedRecipeIds[recipeKey];

                        return (
                          <div
                            key={recipeKey}
                            className="bg-slate-50/80 dark:bg-slate-900/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 p-3.5 sm:p-4 space-y-3 transition"
                          >
                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                              <div className="flex items-center space-x-2">
                                <span
                                  className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${
                                    rec.mealType.includes('Brahmacari') || rec.isAshram
                                      ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-200 border border-amber-300 dark:border-amber-800'
                                      : rec.mealType === 'Breakfast'
                                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                                      : rec.mealType === 'Lunch'
                                      ? 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300'
                                      : 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                                  }`}
                                >
                                  {rec.mealType.includes('Brahmacari') ? `🕉️ ${rec.mealType}` : rec.mealType}
                                </span>
                                <h4 className="font-extrabold text-slate-900 dark:text-white text-sm">
                                  {rec.recipeName}
                                </h4>
                                <span className="text-[11px] text-slate-400 font-semibold">
                                  ({rec.headcount} Pax)
                                </span>
                              </div>

                              <div className="flex items-center space-x-3 w-full sm:w-auto justify-between sm:justify-end">
                                <div className="text-right">
                                  <span className="text-xs font-black text-slate-900 dark:text-white">
                                    ₹{rec.recipeTotalCost.toFixed(2)}
                                  </span>
                                  <span className="text-[10px] text-slate-400 block font-medium">
                                    ₹{rec.costPerPerson.toFixed(2)} / plate
                                  </span>
                                </div>

                                {/* Option to see individual item cost */}
                                <button
                                  onClick={() => toggleRecipeExpand(recipeKey)}
                                  className="flex items-center space-x-1 px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 transition shadow-sm"
                                  title="View individual ingredients and cost breakdown for this menu"
                                >
                                  <span>{isExpanded ? 'Hide Item Costs' : `View Item Costs (${rec.items.length})`}</span>
                                  {isExpanded ? (
                                    <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                                  )}
                                </button>
                              </div>
                            </div>

                            {/* Individual Item Cost Breakdown (Expanded View) */}
                            {isExpanded && (
                              <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60 animate-fade-in">
                                <div className="text-[10px] font-bold text-slate-400 uppercase mb-2">
                                  Itemized Ingredient Costs for {rec.recipeName} ({rec.headcount} Pax):
                                </div>
                                <div className="overflow-x-auto">
                                  <table className="w-full text-left text-xs">
                                    <thead className="text-[10px] uppercase font-bold text-slate-400 bg-slate-100/70 dark:bg-slate-800/60">
                                      <tr>
                                        <th className="px-3 py-1.5 rounded-l-lg">Ingredient</th>
                                        <th className="px-3 py-1.5">Category</th>
                                        <th className="px-3 py-1.5">Quantity Used</th>
                                        <th className="px-3 py-1.5">Unit Rate (₹)</th>
                                        <th className="px-3 py-1.5 text-right rounded-r-lg">Total Cost (₹)</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                      {rec.items.map((ing) => (
                                        <tr key={ing.ingredientId} className="hover:bg-white/60 dark:hover:bg-slate-800/40">
                                          <td className="px-3 py-1.5 font-bold text-slate-800 dark:text-slate-200">
                                            {ing.name}
                                          </td>
                                          <td className="px-3 py-1.5 text-[10px] text-slate-400">
                                            {ing.category}
                                          </td>
                                          <td className="px-3 py-1.5 font-medium text-slate-700 dark:text-slate-300">
                                            {ing.requiredQty} {ing.measureIndex}
                                          </td>
                                          <td className="px-3 py-1.5 font-mono text-slate-500 dark:text-slate-400">
                                            ₹{ing.unitPrice.toFixed(2)} / {ing.measureIndex}
                                          </td>
                                          <td className="px-3 py-1.5 font-bold text-slate-900 dark:text-white text-right">
                                            ₹{ing.cost.toFixed(2)}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {/* Mode 2: Consolidated All Items Cost for the Day */}
                {currentMode === 'items' && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs min-w-[500px]">
                      <thead className="text-[10px] uppercase font-bold text-slate-400 bg-slate-100/70 dark:bg-slate-800/60">
                        <tr>
                          <th className="px-3 py-2 rounded-l-lg">Ingredient</th>
                          <th className="px-3 py-2">Category</th>
                          <th className="px-3 py-2">Total Day Quantity</th>
                          <th className="px-3 py-2">Unit Rate (₹)</th>
                          <th className="px-3 py-2 text-right rounded-r-lg">Day Cost (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {day.ingredients.map((ing) => (
                          <tr key={ing.ingredientId} className="hover:bg-slate-50/60 dark:hover:bg-slate-700/30">
                            <td className="px-3 py-2 font-bold text-slate-800 dark:text-slate-200">
                              {ing.name}
                            </td>
                            <td className="px-3 py-2 text-[10px] text-slate-400">
                              {ing.category}
                            </td>
                            <td className="px-3 py-2 font-medium text-slate-700 dark:text-slate-300">
                              {ing.requiredQty} {ing.measureIndex}
                            </td>
                            <td className="px-3 py-2 font-mono text-slate-500 dark:text-slate-400">
                              ₹{ing.unitPrice.toFixed(2)} / {ing.measureIndex}
                            </td>
                            <td className="px-3 py-2 font-extrabold text-emerald-600 dark:text-emerald-400 text-right">
                              ₹{ing.cost.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                </div>
              </div>
            );
          })}

          <Pagination
            currentPage={dayPage}
            totalItems={activeSummary.dailyRequirements.length}
            pageSize={dayPageSize}
            onPageChange={setDayPage}
            onPageSizeChange={(size) => {
              setDayPageSize(size);
              setDayPage(1);
            }}
            pageSizeOptions={[3, 5, 15]}
          />
        </div>
      )}

      {/* Confirm Meal Usage Modal */}
      {usageModalTarget !== null && (
        <ModalShell
          title={`Confirm Kitchen Usage — Day ${usageModalTarget.dayNumber} (${usageModalTarget.label})`}
          subtitle="Adjust actual quantities issued for this meal. Only this meal's stock will be deducted."
          maxWidthClass="max-w-2xl"
          onClose={() => setUsageModalTarget(null)}
          footer={
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                Total Issued Value:{' '}
                <strong className="text-slate-900 dark:text-white">
                  ₹{usageEdits.reduce((sum, r) => sum + r.actualQty * r.unitPrice, 0).toFixed(2)}
                </strong>
              </span>
              <div className="flex flex-col-reverse sm:flex-row items-center gap-2">
                <button
                  type="button"
                  onClick={() => setUsageModalTarget(null)}
                  className="w-full sm:w-auto modern-btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmUsage}
                  disabled={isConfirmingUsage}
                  className="w-full sm:w-auto modern-btn-primary bg-gradient-to-b from-emerald-500 to-emerald-600 border-emerald-600/80 text-white disabled:opacity-60"
                >
                  {isConfirmingUsage ? <LoadingSpinner size="xs" /> : <PackageCheck className="w-3.5 h-3.5" />}
                  <span>{isConfirmingUsage ? 'Deducting...' : 'Confirm & Deduct Stock'}</span>
                </button>
              </div>
            </div>
          }
        >
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {usageEdits.map((row, idx) => {
                const isShortfall = row.actualQty > row.currentStock;
                return (
                  <div key={row.ingredientId} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{row.name}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        In Stock: <strong>{row.currentStock} {row.unit}</strong> &bull; Rate: ₹{row.unitPrice.toFixed(2)}/{row.unit}
                        {isShortfall && (
                          <span className="ml-2 text-amber-600 dark:text-amber-400 font-bold">
                            (Exceeds stock — clamps to 0)
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <NumericInput
                        value={row.actualQty}
                        allowDecimal={row.unit !== 'piece'}
                        blankWhenZero={false}
                        min={0}
                        onChange={(val) => {
                          const nextVal = row.unit === 'piece' ? Math.round(val) : val;
                          setUsageEdits((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, actualQty: nextVal } : item))
                          );
                        }}
                        className="w-28 sm:w-24 h-10 sm:h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-800 font-bold text-slate-900 dark:text-white text-right text-sm sm:text-xs"
                      />
                      <span className="w-10 text-slate-500 font-semibold">{row.unit}</span>
                    </div>
                  </div>
                );
              })}
            </div>
        </ModalShell>
      )}
    </div>
  );
};
