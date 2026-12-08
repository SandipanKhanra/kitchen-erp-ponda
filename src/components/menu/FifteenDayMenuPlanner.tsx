import React, { useState, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useKitchen } from '../../context/KitchenContext';
import { useToast } from '../../context/ToastContext';
import { LoadingSpinner } from '../common/LoadingSpinner';
import {
  CheckCircle2,
  AlertTriangle,
  Users,
  Calendar as CalendarIcon,
  Sparkles,
  Info,
  History,
  Plus,
  Trash2,
  X,
  Copy,
  Layers,
  RotateCcw,
  ChevronDown,
  Save,
  MessageCircle,
} from 'lucide-react';
import { MenuPattern, Occasion, PatternIntensity } from '../../types/recipe';
import { DEFAULT_MEAL_HEADCOUNTS } from '../../config/constants';
import { getProgramSummaryByMealForDate } from '../../types/program';
import { FifteenDayMenuPlan } from '../../types/menu';
import { NumericInput } from '../common/NumericInput';
import { ModalShell } from '../common/ModalShell';
import { AddMenuToSlotModal } from './AddMenuToSlotModal';
import { SchedulePatternsModal } from './SchedulePatternsModal';
import { generateAshramWeeklyRotation, generateFull15DayMenuFromStartDate, formatDateISO, addDaysISO } from '../../core/rotationEngine';
import {
  MAX_ADVANCE_PLANS,
  MAX_ADVANCE_MONTHS,
  diffDaysISO,
  findPreviousCyclePlan,
  formatCycleTitle,
  getActiveOrUpcomingPlans,
  getMaxAdvanceStartDateISO,
  getNextAvailableStartDate,
  getPlanTimingStatus,
  validatePlanSchedule,
} from '../../core/menuPlanUtils';
import {
  GeneralMealSlotKey,
  PatternScheduleTarget,
  RankedPatternSuggestion,
  RankedRecipeSuggestion,
  rankPatternsForSlot,
  rankRecipesForSlot,
  schedulePatternsByRulesForDays,
} from '../../core/stockMenuOptimizer';
import { resolveCenterLocation } from '../../core/gaurabdaCalendarEngine';
import { formatDateDDMMYYYY, formatUserRole } from '../../utils/formatters';
import { useModalClose } from '../../hooks/useModalClose';

export type MealSlotKey = 'breakfast' | 'lunch' | 'dinner' | 'brahmacariBreakfast' | 'brahmacariLunch';

const getMealSlotTitle = (key: MealSlotKey | null) => {
  if (!key) return '';
  switch (key) {
    case 'breakfast':
      return 'General Breakfast';
    case 'brahmacariBreakfast':
      return 'Brahmacari Ashram Breakfast';
    case 'lunch':
      return 'General Lunch';
    case 'brahmacariLunch':
      return 'Brahmacari Ashram Lunch';
    case 'dinner':
      return 'Dinner';
  }
};

export const FifteenDayMenuPlanner: React.FC = () => {
  const { currentUser, currentCenter, isAdmin, isSAdmin, allUsers } = useAuth();
  const { showToast } = useToast();
  const {
    menuPlans,
    activeMenuPlan,
    selectMenuPlan,
    createMenuPlan,
    deleteMenuPlan,
    saveMenuPlan,
    approveMenuPlan,
    rejectMenuPlan,
    canApproveActiveMenu,
    repetitionCheck,
    openAuditModal,
    recipes,
    recipeMap,
    patterns,
    programs,
    stockItems,
  } = useKitchen();

  const todayISO = formatDateISO(new Date());
  const maxAdvanceStartDate = useMemo(() => getMaxAdvanceStartDateISO(todayISO), [todayISO]);
  const activeUpcomingPlans = useMemo(
    () => getActiveOrUpcomingPlans(menuPlans, todayISO),
    [menuPlans, todayISO]
  );
  const pastPlans = useMemo(
    () => menuPlans.filter((p) => getPlanTimingStatus(p, todayISO) === 'past'),
    [menuPlans, todayISO]
  );
  const pendingPlans = useMemo(
    () => menuPlans.filter((p) => p.status === 'pending_approval'),
    [menuPlans]
  );

  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [showPastPlans, setShowPastPlans] = useState<boolean>(false);
  const [isScheduleExpanded, setIsScheduleExpanded] = useState<boolean>(false);
  const [isRepetitionExpanded, setIsRepetitionExpanded] = useState<boolean>(false);
  const [focusedTopSectionMobile, setFocusedTopSectionMobile] = useState<'schedule' | 'banner' | null>('banner');
  const [focusedMealMobile, setFocusedMealMobile] = useState<'breakfast' | 'lunch' | 'dinner'>('breakfast');
  const [startDateConflict, setStartDateConflict] = useState<{
    attemptedStartDate: string;
    reason: string;
    suggestedDate: string;
  } | null>(null);

  // Create Advance Plan Modal State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [newPlanStartDate, setNewPlanStartDate] = useState<string>(() =>
    getNextAvailableStartDate(menuPlans)
  );
  const [newPlanTitle, setNewPlanTitle] = useState<string>('');
  const [newPlanTitleEdited, setNewPlanTitleEdited] = useState<boolean>(false);
  const [newPlanMode, setNewPlanMode] = useState<'autofill' | 'copy' | 'blank'>('autofill');
  const [copySourcePlanId, setCopySourcePlanId] = useState<string>('');
  const [isCreatingPlan, setIsCreatingPlan] = useState<boolean>(false);
  useModalClose(isCreateModalOpen, () => setIsCreateModalOpen(false));

  // Delete Plan Modal State
  const [planToDelete, setPlanToDelete] = useState<FifteenDayMenuPlan | null>(null);
  const [isDeletingPlan, setIsDeletingPlan] = useState<boolean>(false);
  useModalClose(Boolean(planToDelete), () => setPlanToDelete(null));

  // Reject Plan Modal State
  const [isRejectModalOpen, setIsRejectModalOpen] = useState<boolean>(false);
  const [rejectReasonText, setRejectReasonText] = useState<string>('');
  useModalClose(isRejectModalOpen, () => setIsRejectModalOpen(false));

  const createValidation = useMemo(
    () =>
      validatePlanSchedule({
        startDate: newPlanStartDate,
        plans: menuPlans,
        isNewPlan: true,
        todayISO,
      }),
    [newPlanStartDate, menuPlans, todayISO]
  );

  const openCreatePlanModal = (preferredDate?: string) => {
    const suggested =
      preferredDate || getNextAvailableStartDate(menuPlans, undefined, undefined, todayISO);
    setNewPlanStartDate(suggested);
    setNewPlanTitle(formatCycleTitle(suggested));
    setNewPlanTitleEdited(false);
    setNewPlanMode('autofill');
    setCopySourcePlanId(activeMenuPlan.id);
    setIsCreateModalOpen(true);
  };

  const handleSelectPlanCard = (plan: FifteenDayMenuPlan) => {
    if (plan.id === activeMenuPlan.id) return;
    if (hasUnsavedChanges) {
      const ok = window.confirm(
        `You have unsaved changes on "${activeMenuPlan.title}". Switch plans anyway and discard unsaved local edits?`
      );
      if (!ok) return;
    }
    selectMenuPlan(plan.id);
    setHasUnsavedChanges(false);
    setStartDateConflict(null);
    // Jump to today's day number if selecting the currently live cycle, else Day 1
    if (getPlanTimingStatus(plan, todayISO) === 'current') {
      const offset = Math.min(15, Math.max(1, diffDaysISO(plan.startDate, todayISO) + 1));
      setSelectedDay(offset);
    } else {
      setSelectedDay(1);
    }
  };

  // Day Editing State
  const [addDishModalMeal, setAddDishModalMeal] = useState<MealSlotKey | null>(null);
  useModalClose(Boolean(addDishModalMeal), () => setAddDishModalMeal(null));
  const [dishModalTab, setDishModalTab] = useState<'recipes' | 'patterns'>('recipes');
  const [dishSearch, setDishSearch] = useState('');
  const [dishOccasionFilter, setDishOccasionFilter] = useState<'all' | 'Ashram' | Occasion>('all');
  const [patternIntensityFilter, setPatternIntensityFilter] = useState<'All' | PatternIntensity>('All');
  const [smartStockSort, setSmartStockSort] = useState<boolean>(true);
  const [isCopyDropdownOpen, setIsCopyDropdownOpen] = useState(false);

  // Schedule Patterns by Category (Light / Medium / Heavy) Modal State
  const [isPatternScheduleOpen, setIsPatternScheduleOpen] = useState(false);
  useModalClose(isPatternScheduleOpen, () => setIsPatternScheduleOpen(false));
  const [scheduleDays, setScheduleDays] = useState<number[]>([1]);
  const [scheduleMealConfig, setScheduleMealConfig] = useState<
    Record<GeneralMealSlotKey, { enabled: boolean; intensity: PatternIntensity }>
  >({
    breakfast: { enabled: false, intensity: 'Light' },
    lunch: { enabled: true, intensity: 'Medium' },
    dinner: { enabled: false, intensity: 'Light' },
  });

  const activeDay = activeMenuPlan.days[selectedDay] || {
    dayNumber: selectedDay,
    date: formatDateISO(new Date()),
    isEkadashi: false,
    breakfast: { recipeIds: [], headcount: DEFAULT_MEAL_HEADCOUNTS.breakfast },
    brahmacariBreakfast: { recipeIds: [], headcount: DEFAULT_MEAL_HEADCOUNTS.brahmacariBreakfast },
    lunch: { recipeIds: [], headcount: DEFAULT_MEAL_HEADCOUNTS.lunch },
    brahmacariLunch: { recipeIds: [], headcount: DEFAULT_MEAL_HEADCOUNTS.brahmacariLunch },
    dinner: { recipeIds: [], headcount: DEFAULT_MEAL_HEADCOUNTS.dinner },
  };

  const activeDayProgramsByMeal = useMemo(
    () => getProgramSummaryByMealForDate(programs, activeDay.date),
    [programs, activeDay.date]
  );

  const modalMealProgramSummary =
    addDishModalMeal === 'breakfast' || addDishModalMeal === 'lunch' || addDishModalMeal === 'dinner'
      ? activeDayProgramsByMeal[addDishModalMeal]
      : null;

  const applyMenuDraft = (updatedPlan: FifteenDayMenuPlan) => {
    saveMenuPlan(updatedPlan, { recordAudit: false });
    setHasUnsavedChanges(true);
  };

  const handleStartDateChange = (newStartDate: string, opts?: { resetHeadcounts?: boolean }) => {
    if (!newStartDate || !/^\d{4}-\d{2}-\d{2}$/.test(newStartDate)) return;
    const year = Number(newStartDate.slice(0, 4));
    if (year < 2000) return;

    // 1. If the current plan is APPROVED, keep it intact and open the "+ Plan New Cycle" flow instead
    if (isApproved && !isSAdmin) {
      openCreatePlanModal(newStartDate);
      return;
    }

    // 2. Overlap & 3-month advance guard against all other plans
    const validation = validatePlanSchedule({
      startDate: newStartDate,
      plans: menuPlans,
      excludePlanId: activeMenuPlan.id,
      isNewPlan: false,
      todayISO,
    });

    if (!validation.isValid) {
      setStartDateConflict({
        attemptedStartDate: newStartDate,
        reason: validation.reason || 'Selected dates conflict with another plan.',
        suggestedDate: validation.suggestedStartDate,
      });
      showToast(validation.reason || 'Dates overlap another scheduled cycle.', 'error');
      return;
    }

    setStartDateConflict(null);
    const centerLocation = resolveCenterLocation(currentCenter);
    const previousCyclePlan = findPreviousCyclePlan(newStartDate, menuPlans, activeMenuPlan.id);
    const generated = generateFull15DayMenuFromStartDate(
      newStartDate,
      recipes,
      activeMenuPlan,
      centerLocation,
      {
        stockItems,
        allPlans: menuPlans,
        previousCyclePlan,
        programs,
        resetHeadcounts: opts?.resetHeadcounts,
      }
    );
    const updatedWithTitle: FifteenDayMenuPlan = {
      ...generated,
      title: formatCycleTitle(generated.startDate, generated.endDate),
    };
    saveMenuPlan(updatedWithTitle, { recordAudit: false });
    setHasUnsavedChanges(true);
    showToast(
      `Calculated 2-week cycle (${formatDateDDMMYYYY(generated.startDate)} to ${formatDateDDMMYYYY(generated.endDate)}) prioritizing existing grocery stock without repetition! Click "Update" to save.`,
      'info'
    );
  };

  const handleAutoFill = () => {
    const startDate = activeMenuPlan.startDate || formatDateISO(new Date());

    if (isApproved && !isSAdmin) {
      openCreatePlanModal();
      return;
    }

    handleStartDateChange(startDate, { resetHeadcounts: true });
  };

  const handleCreateNewPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createValidation.isValid) {
      showToast(createValidation.reason || 'Cannot create plan with conflicting dates.', 'error');
      return;
    }
    setIsCreatingPlan(true);
    try {
      const res = await createMenuPlan({
        startDate: newPlanStartDate,
        title: newPlanTitle,
        mode: newPlanMode,
        sourcePlanId: newPlanMode === 'copy' ? copySourcePlanId : undefined,
      });
      if (res.success && res.plan) {
        setIsCreateModalOpen(false);
        setHasUnsavedChanges(false);
        setSelectedDay(1);
        setStartDateConflict(null);
        showToast(
          `Created "${res.plan.title}" (${formatDateDDMMYYYY(res.plan.startDate)} to ${formatDateDDMMYYYY(res.plan.endDate)}). Review dishes & click "Update" to submit for approval!`,
          'success'
        );
      } else {
        showToast(res.error || 'Could not create plan.', 'error');
      }
    } finally {
      setIsCreatingPlan(false);
    }
  };

  const handleConfirmDeletePlan = async () => {
    if (!planToDelete) return;
    setIsDeletingPlan(true);
    try {
      const res = await deleteMenuPlan(planToDelete.id);
      if (res.success) {
        showToast(`Deleted plan "${planToDelete.title}".`, 'info');
        setPlanToDelete(null);
        setHasUnsavedChanges(false);
        setSelectedDay(1);
      } else {
        showToast(res.error || 'Could not delete plan.', 'error');
      }
    } finally {
      setIsDeletingPlan(false);
    }
  };

  const handleCommitUpdate = async () => {
    const validation = validatePlanSchedule({
      startDate: activeMenuPlan.startDate,
      plans: menuPlans,
      excludePlanId: activeMenuPlan.id,
      isNewPlan: false,
      todayISO,
    });
    if (validation.conflicts.length > 0 || validation.exceedsHorizonLimit) {
      setStartDateConflict({
        attemptedStartDate: activeMenuPlan.startDate,
        reason: validation.reason || 'Date conflict detected.',
        suggestedDate: validation.suggestedStartDate,
      });
      showToast(validation.reason || 'Cannot save overlapping plan dates.', 'error');
      return;
    }

    setIsUpdating(true);
    try {
      await saveMenuPlan(activeMenuPlan, { recordAudit: true });
      setHasUnsavedChanges(false);
      setStartDateConflict(null);
      showToast('15-Day Menu Plan updated & recorded in Audit Trail!', 'success');
    } catch (err: any) {
      console.error('[FifteenDayMenuPlanner] Failed to update menu plan:', err);
      showToast(err?.message || 'Failed to save menu plan to Firestore. Please try again.', 'error');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleApprove = async () => {
    const res = await approveMenuPlan(activeMenuPlan.id);
    if (res.success) {
      showToast('15-Day Menu Plan successfully approved by Admin!', 'success');
    } else {
      showToast(res.error || 'Could not approve menu plan.', 'error');
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectReasonText.trim()) {
      showToast('Please enter a reason for rejection.', 'warning');
      return;
    }
    await rejectMenuPlan(activeMenuPlan.id, rejectReasonText.trim());
    setIsRejectModalOpen(false);
    setRejectReasonText('');
    showToast('Menu plan marked as Rejected.', 'info');
  };

  // Remove a single menu from meal slot
  const handleRemoveRecipeFromMeal = (mealKey: MealSlotKey, recipeId: string) => {
    const slot = activeDay[mealKey] || { recipeIds: [], headcount: DEFAULT_MEAL_HEADCOUNTS[mealKey] };
    const updatedPlan: FifteenDayMenuPlan = {
      ...activeMenuPlan,
      days: {
        ...activeMenuPlan.days,
        [selectedDay]: {
          ...activeDay,
          [mealKey]: {
            ...slot,
            recipeIds: (slot.recipeIds || []).filter((id) => id !== recipeId),
          },
        },
      },
    };
    applyMenuDraft(updatedPlan);
  };

  // Add a menu to meal slot
  const handleAddRecipeToMeal = (mealKey: MealSlotKey, recipeId: string) => {
    const slot = activeDay[mealKey] || { recipeIds: [], headcount: DEFAULT_MEAL_HEADCOUNTS[mealKey] };
    if ((slot.recipeIds || []).includes(recipeId)) return;

    const updatedPlan: FifteenDayMenuPlan = {
      ...activeMenuPlan,
      days: {
        ...activeMenuPlan.days,
        [selectedDay]: {
          ...activeDay,
          [mealKey]: {
            ...slot,
            recipeIds: [...(slot.recipeIds || []), recipeId],
          },
        },
      },
    };
    applyMenuDraft(updatedPlan);
  };

  // Apply a predefined pattern to meal slot
  const handleApplyPatternToMeal = (mealKey: MealSlotKey, pattern: MenuPattern) => {
    const slot = activeDay[mealKey] || { recipeIds: [], headcount: DEFAULT_MEAL_HEADCOUNTS[mealKey] };
    const combinedIds = Array.from(new Set([...(slot.recipeIds || []), ...pattern.recipeIds]));

    const updatedPlan: FifteenDayMenuPlan = {
      ...activeMenuPlan,
      days: {
        ...activeMenuPlan.days,
        [selectedDay]: {
          ...activeDay,
          [mealKey]: {
            ...slot,
            recipeIds: combinedIds,
          },
        },
      },
    };
    applyMenuDraft(updatedPlan);
    setAddDishModalMeal(null);
  };

  // Copy entire menu from another day into current day
  const handleCopyFromDay = (sourceDayNum: number) => {
    const sourceDay = activeMenuPlan.days[sourceDayNum];
    if (!sourceDay) return;

    const updatedPlan: FifteenDayMenuPlan = {
      ...activeMenuPlan,
      days: {
        ...activeMenuPlan.days,
        [selectedDay]: {
          ...activeDay,
          breakfast: { ...sourceDay.breakfast, headcount: activeDay.breakfast.headcount },
          lunch: { ...sourceDay.lunch, headcount: activeDay.lunch.headcount },
          dinner: { ...sourceDay.dinner, headcount: activeDay.dinner.headcount },
          brahmacariBreakfast: sourceDay.brahmacariBreakfast
            ? {
                ...sourceDay.brahmacariBreakfast,
                headcount: activeDay.brahmacariBreakfast?.headcount ?? sourceDay.brahmacariBreakfast.headcount,
              }
            : activeDay.brahmacariBreakfast,
          brahmacariLunch: sourceDay.brahmacariLunch
            ? {
                ...sourceDay.brahmacariLunch,
                headcount: activeDay.brahmacariLunch?.headcount ?? sourceDay.brahmacariLunch.headcount,
              }
            : activeDay.brahmacariLunch,
        },
      },
    };
    applyMenuDraft(updatedPlan);
    setIsCopyDropdownOpen(false);
  };

  // Clear all dishes for this day
  const handleClearDay = () => {
    if (!window.confirm(`Clear all dishes assigned to Day ${selectedDay}?`)) return;
    const updatedPlan: FifteenDayMenuPlan = {
      ...activeMenuPlan,
      days: {
        ...activeMenuPlan.days,
        [selectedDay]: {
          ...activeDay,
          breakfast: { ...activeDay.breakfast, recipeIds: [] },
          lunch: { ...activeDay.lunch, recipeIds: [] },
          dinner: { ...activeDay.dinner, recipeIds: [] },
          brahmacariBreakfast: activeDay.brahmacariBreakfast
            ? { ...activeDay.brahmacariBreakfast, recipeIds: [] }
            : undefined,
          brahmacariLunch: activeDay.brahmacariLunch
            ? { ...activeDay.brahmacariLunch, recipeIds: [] }
            : undefined,
        },
      },
    };
    applyMenuDraft(updatedPlan);
  };

  // Toggle Ekadashi flag for this day
  const handleToggleEkadashi = () => {
    const nextState = !activeDay.isEkadashi;
    const updatedPlan: FifteenDayMenuPlan = {
      ...activeMenuPlan,
      days: {
        ...activeMenuPlan.days,
        [selectedDay]: {
          ...activeDay,
          isEkadashi: nextState,
          occasionTitle: nextState ? 'Ekadashi Fasting Day' : undefined,
        },
      },
    };
    applyMenuDraft(updatedPlan);
  };

  // Automatically apply 7-day weekly rotation for Brahmacari Ashram meals
  const handleAutoRotateAshram = () => {
    const ashramRecipes = recipes.filter((r) => r.type === 'Ashram' || r.isAshramSpecific);
    if (ashramRecipes.length === 0) {
      showToast('No Ashram menus found. Please add Ashram menus in the Menu Patterns tab first.', 'warning');
      return;
    }

    if (!window.confirm('Apply a 7-day weekly rotation for Brahmacari Ashram meals across all 15 days?')) {
      return;
    }

    const isEkadashiMap: Record<number, boolean> = {};
    for (let d = 1; d <= 15; d++) {
      isEkadashiMap[d] = !!activeMenuPlan.days[d]?.isEkadashi;
    }

    const rotation = generateAshramWeeklyRotation(ashramRecipes, isEkadashiMap, stockItems);
    const updatedDays = { ...activeMenuPlan.days };

    for (let d = 1; d <= 15; d++) {
      const existing = updatedDays[d] || {
        dayNumber: d,
        date: formatDateISO(new Date()),
        isEkadashi: false,
        breakfast: { recipeIds: [], headcount: DEFAULT_MEAL_HEADCOUNTS.breakfast },
        lunch: { recipeIds: [], headcount: DEFAULT_MEAL_HEADCOUNTS.lunch },
        dinner: { recipeIds: [], headcount: DEFAULT_MEAL_HEADCOUNTS.dinner },
      };

      updatedDays[d] = {
        ...existing,
        brahmacariBreakfast: {
          recipeIds: rotation[d]?.breakfastRecipeIds || [],
          headcount: existing.brahmacariBreakfast?.headcount ?? DEFAULT_MEAL_HEADCOUNTS.brahmacariBreakfast,
        },
        brahmacariLunch: {
          recipeIds: rotation[d]?.lunchRecipeIds || [],
          headcount: existing.brahmacariLunch?.headcount ?? DEFAULT_MEAL_HEADCOUNTS.brahmacariLunch,
        },
      };
    }

    const updatedPlan: FifteenDayMenuPlan = {
      ...activeMenuPlan,
      days: updatedDays,
    };

    applyMenuDraft(updatedPlan);
    setHasUnsavedChanges(true);
    showToast('Applied 7-day weekly rotation for Brahmacari Ashram meals! Click "Update" to save.', 'info');
  };

  // Filter and rank menus for Add Menu dialog (prioritizing existing stock + non-repetition + Program category)
  const filteredModalRecipes = useMemo(() => {
    const requiresSpecialMeal = Boolean(modalMealProgramSummary?.hasSpecialProgram);

    return recipes.filter((r) => {
      const cat = r.menuCategory || 'General';
      if (requiresSpecialMeal) {
        if (cat !== 'Special') return false;
      } else {
        if (cat === 'Special') return false;
      }
      if (dishOccasionFilter === 'Ashram') {
        if (r.type !== 'Ashram' && !r.isAshramSpecific) return false;
      } else if (dishOccasionFilter !== 'all' && r.occasion !== dishOccasionFilter) {
        return false;
      }
      if (dishSearch.trim()) {
        const q = dishSearch.toLowerCase();
        return (
          r.name.toLowerCase().includes(q) ||
          r.type.toLowerCase().includes(q) ||
          r.occasion.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [recipes, dishOccasionFilter, dishSearch, modalMealProgramSummary?.hasSpecialProgram]);

  const previousCyclePlanForActive = useMemo(
    () => findPreviousCyclePlan(activeMenuPlan.startDate, menuPlans, activeMenuPlan.id),
    [activeMenuPlan.startDate, activeMenuPlan.id, menuPlans]
  );

  const rankedModalRecipes: RankedRecipeSuggestion[] = useMemo(() => {
    if (!addDishModalMeal || filteredModalRecipes.length === 0) return [];
    const baseHeadcount =
      activeDay[addDishModalMeal]?.headcount ?? DEFAULT_MEAL_HEADCOUNTS[addDishModalMeal];
    const slotHeadcount = baseHeadcount + (modalMealProgramSummary?.extraCount || 0);

    const ranked = rankRecipesForSlot({
      candidates: filteredModalRecipes,
      allRecipes: recipes,
      activePlan: activeMenuPlan,
      previousCyclePlan: previousCyclePlanForActive,
      dayNumber: selectedDay,
      slotKey: addDishModalMeal,
      headcount: slotHeadcount,
      stockItems,
      allPlans: menuPlans,
      programs,
    });

    if (smartStockSort) return ranked;
    const byId = new Map(ranked.map((item) => [item.recipe.id, item]));
    return filteredModalRecipes
      .map((r) => byId.get(r.id))
      .filter((x): x is RankedRecipeSuggestion => Boolean(x));
  }, [
    addDishModalMeal,
    filteredModalRecipes,
    recipes,
    activeMenuPlan,
    previousCyclePlanForActive,
    selectedDay,
    activeDay,
    stockItems,
    menuPlans,
    programs,
    modalMealProgramSummary?.extraCount,
    smartStockSort,
  ]);

  const rankedModalPatterns: RankedPatternSuggestion[] = useMemo(() => {
    if (!addDishModalMeal || patterns.length === 0) return [];
    const baseHeadcount =
      activeDay[addDishModalMeal]?.headcount ?? DEFAULT_MEAL_HEADCOUNTS[addDishModalMeal];
    const slotHeadcount = baseHeadcount + (modalMealProgramSummary?.extraCount || 0);

    return rankPatternsForSlot({
      patterns,
      allRecipes: recipes,
      activePlan: activeMenuPlan,
      previousCyclePlan: previousCyclePlanForActive,
      dayNumber: selectedDay,
      slotKey: addDishModalMeal,
      headcount: slotHeadcount,
      stockItems,
      allPlans: menuPlans,
      intensityFilter: patternIntensityFilter,
      programs,
    });
  }, [
    addDishModalMeal,
    patterns,
    recipes,
    activeMenuPlan,
    previousCyclePlanForActive,
    selectedDay,
    activeDay,
    stockItems,
    menuPlans,
    programs,
    modalMealProgramSummary?.extraCount,
    patternIntensityFilter,
  ]);

  const openPatternScheduleModal = () => {
    if (patterns.length === 0) {
      showToast('Create meal patterns in the Menu Patterns tab first.', 'warning');
      return;
    }
    setScheduleDays([selectedDay]);
    setIsPatternScheduleOpen(true);
  };

  const toggleScheduleDay = (dayNum: number) => {
    setScheduleDays((prev) =>
      prev.includes(dayNum) ? prev.filter((d) => d !== dayNum) : [...prev, dayNum].sort((a, b) => a - b)
    );
  };

  const handleApplyPatternSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (scheduleDays.length === 0) {
      showToast('Please select at least one day (1–15).', 'warning');
      return;
    }

    const slotTargets: PatternScheduleTarget[] = (['breakfast', 'lunch', 'dinner'] as const)
      .filter((k) => scheduleMealConfig[k].enabled)
      .map((k) => ({ slotKey: k, intensity: scheduleMealConfig[k].intensity }));

    if (slotTargets.length === 0) {
      showToast('Please enable at least one meal (Breakfast, Lunch, or Dinner).', 'warning');
      return;
    }

    const result = schedulePatternsByRulesForDays({
      activePlan: activeMenuPlan,
      dayNumbers: scheduleDays,
      slotTargets,
      patterns,
      allRecipes: recipes,
      stockItems,
      allPlans: menuPlans,
      previousCyclePlan: previousCyclePlanForActive,
      programs,
    });

    if (result.applied.length === 0) {
      const firstReason = result.skipped[0]?.reason || 'No matching rule-compliant pattern found.';
      showToast(firstReason, 'warning');
      return;
    }

    applyMenuDraft(result.updatedPlan);
    setHasUnsavedChanges(true);
    setIsPatternScheduleOpen(false);

    if (result.skipped.length > 0) {
      showToast(
        `Applied ${result.applied.length} pattern(s) using stock & variety rules (${result.skipped.length} slot(s) skipped: ${result.skipped[0].reason}). Click "Update" to save.`,
        'info'
      );
    } else {
      showToast(
        `Applied ${result.applied.length} pattern(s) across ${scheduleDays.length} day(s) based on stock & non-repetition rules! Click "Update" to save.`,
        'success'
      );
    }
  };

  const isPending = activeMenuPlan.status === 'pending_approval';
  const isApproved = activeMenuPlan.status === 'approved';
  const isRejected = activeMenuPlan.status === 'rejected';
  const isSelfCreated = activeMenuPlan.createdBy === currentUser.uid;
  const isLockedForUser = isApproved && !isAdmin && !isSAdmin;

  const displayApprovedByName = useMemo(() => {
    if (!activeMenuPlan.approvedByName) return '';
    const approverUid = activeMenuPlan.approvedBy;
    const approverUser =
      allUsers?.find((u) => u.uid === approverUid) ||
      (currentUser.uid === approverUid ? currentUser : null);
    if (approverUser) {
      const cleanName = activeMenuPlan.approvedByName
        .replace(/\s*\((Super Admin|Admin|Devotee|User)\)\s*$/i, '')
        .trim();
      return `${cleanName || approverUser.name} (${formatUserRole(approverUser.role)})`;
    }
    return activeMenuPlan.approvedByName;
  }, [activeMenuPlan.approvedByName, activeMenuPlan.approvedBy, allUsers, currentUser]);

  const visibleSchedulePlans = useMemo(() => {
    if (showPastPlans || getPlanTimingStatus(activeMenuPlan, todayISO) === 'past') {
      return menuPlans;
    }
    return activeUpcomingPlans.length > 0 ? activeUpcomingPlans : menuPlans;
  }, [showPastPlans, menuPlans, activeUpcomingPlans, activeMenuPlan, todayISO]);

  const horizonEndISO = useMemo(() => addDaysISO(maxAdvanceStartDate, 14), [maxAdvanceStartDate]);
  const horizonTotalDays = useMemo(
    () => Math.max(90, diffDaysISO(todayISO, horizonEndISO) + 1),
    [todayISO, horizonEndISO]
  );

  const isBannerOpenMobile = focusedTopSectionMobile === 'banner';

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Multi-Plan Advance Scheduler Bar (Compact by default; expandable timeline) */}
      <div className="modern-card p-3.5 sm:p-4 rounded-2xl space-y-3">
        <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-2.5">
          <div className="flex items-center flex-wrap gap-2">
            <select
              aria-label="Switch 15-day menu cycle"
              value={activeMenuPlan.id}
              onChange={(e) => {
                const target = menuPlans.find((p) => p.id === e.target.value);
                if (target) handleSelectPlanCard(target);
              }}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-extrabold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
            >
              {menuPlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.status.replace('_', ' ')})
                </option>
              ))}
            </select>

            <span
              className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                activeUpcomingPlans.length >= MAX_ADVANCE_PLANS
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                  : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
              }`}
            >
              {activeUpcomingPlans.length}/{MAX_ADVANCE_PLANS} Cycles
            </span>

            {pendingPlans.length > 0 && (
              <button
                type="button"
                onClick={() => handleSelectPlanCard(pendingPlans[0])}
                className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 dark:border-amber-700 transition cursor-pointer"
                title="Jump to plan awaiting approval"
              >
                {pendingPlans.length} Pending Approval
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs justify-end">
            <button
              type="button"
              onClick={() => setIsScheduleExpanded((prev) => !prev)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-100 dark:hover:bg-slate-700 transition inline-flex items-center gap-1.5"
            >
              <CalendarIcon className="w-3.5 h-3.5 text-orange-500" />
              <span>{isScheduleExpanded ? 'Hide Timeline' : 'Timeline'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${isScheduleExpanded ? 'rotate-180' : ''}`}
              />
            </button>

            {isScheduleExpanded && pastPlans.length > 0 && (
              <button
                type="button"
                onClick={() => setShowPastPlans((prev) => !prev)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-100 dark:hover:bg-slate-700 transition"
              >
                {showPastPlans ? 'Hide Completed' : `Completed (${pastPlans.length})`}
              </button>
            )}

            <button
              type="button"
              onClick={() => openCreatePlanModal()}
              disabled={activeUpcomingPlans.length >= MAX_ADVANCE_PLANS}
              className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl font-bold bg-gradient-to-r from-orange-500 via-amber-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 text-white shadow-md shadow-orange-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition"
              title={
                activeUpcomingPlans.length >= MAX_ADVANCE_PLANS
                  ? `Limit reached (${MAX_ADVANCE_PLANS} active/upcoming plans). Delete an unused draft to add another.`
                  : 'Create another 15-day plan in advance'
              }
            >
              <Plus className="w-4 h-4" />
              <span>Plan New Cycle</span>
            </button>
          </div>
        </div>

        {/* Visual 3-Month Horizon Timeline Strip + Scrollable Plan Cards (expanded on demand) */}
        {isScheduleExpanded && (
        <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div className="bg-slate-50/90 dark:bg-slate-900/60 rounded-2xl p-3 border border-slate-200/80 dark:border-slate-700/70 space-y-1.5">
          <div className="flex justify-between items-center text-[10px] font-bold text-slate-500 dark:text-slate-400">
            <span>3-Month Occupancy Timeline (Click a block to switch)</span>
            <span>
              {formatDateDDMMYYYY(todayISO)} → {formatDateDDMMYYYY(horizonEndISO)}
            </span>
          </div>
          <div className="relative h-5 bg-slate-200/75 dark:bg-slate-800 rounded-full overflow-hidden">
            {activeUpcomingPlans.map((plan) => {
              const pStart = diffDaysISO(todayISO, plan.startDate);
              const pEnd = diffDaysISO(todayISO, plan.endDate || addDaysISO(plan.startDate, 14)) + 1;
              const clippedStart = Math.max(0, pStart);
              const clippedEnd = Math.min(horizonTotalDays, pEnd);
              if (clippedEnd <= clippedStart) return null;
              const leftPct = (clippedStart / horizonTotalDays) * 100;
              const widthPct = Math.max(3, ((clippedEnd - clippedStart) / horizonTotalDays) * 100);
              const isSelected = plan.id === activeMenuPlan.id;
              const barColorByStatus: Record<string, string> = {
                approved:
                  'bg-gradient-to-r from-emerald-500 to-teal-400 ring-1 ring-inset ring-white/25 hover:shadow-[0_2px_10px_rgba(16,185,129,0.3)]',
                pending_approval:
                  'bg-gradient-to-r from-amber-500 to-orange-400 ring-1 ring-inset ring-white/25 hover:shadow-[0_2px_10px_rgba(245,158,11,0.3)]',
                rejected:
                  'bg-gradient-to-r from-rose-500 to-pink-400 ring-1 ring-inset ring-white/25 hover:shadow-[0_2px_10px_rgba(244,63,94,0.3)]',
                draft:
                  'bg-gradient-to-r from-indigo-500 to-violet-400 ring-1 ring-inset ring-white/25 hover:shadow-[0_2px_10px_rgba(99,102,241,0.3)]',
              };
              const barColor = barColorByStatus[plan.status] || barColorByStatus.draft;

              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => handleSelectPlanCard(plan)}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  title={`${plan.title} (${formatDateDDMMYYYY(plan.startDate)} → ${formatDateDDMMYYYY(plan.endDate)}) • ${plan.status.replace('_', ' ').toUpperCase()}`}
                  className={`absolute top-0.5 bottom-0.5 rounded-full transition-all duration-200 cursor-pointer ${barColor} ${
                    isSelected
                      ? 'ring-2 ring-slate-900 dark:ring-white z-10 brightness-105'
                      : 'opacity-85 hover:opacity-100'
                  }`}
                />
              );
            })}
          </div>
          <div className="flex justify-between text-[9px] font-semibold text-slate-400 dark:text-slate-500 px-0.5">
            <span>Today</span>
            <span>+1 Month</span>
            <span>+2 Months</span>
            <span>+3 Months</span>
          </div>
        </div>

        {/* Scrollable / Grid Plan Cards */}
        <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
          {visibleSchedulePlans.map((plan) => {
            const timing = getPlanTimingStatus(plan, todayISO);
            const isSelected = plan.id === activeMenuPlan.id;
            const configuredDays = Object.values(plan.days || {}).filter(
              (d) =>
                (d?.breakfast?.recipeIds?.length || 0) +
                  (d?.lunch?.recipeIds?.length || 0) +
                  (d?.dinner?.recipeIds?.length || 0) >
                0
            ).length;
            const hasStockDeducted = Object.values(plan.days || {}).some((d) => Boolean(d?.stockDeducted));
            const canDeleteThisPlan =
              !hasStockDeducted &&
              (isSAdmin ||
                isAdmin ||
                (plan.createdBy === currentUser.uid &&
                  (plan.status === 'draft' || plan.status === 'rejected')));

            return (
              <div
                key={plan.id}
                onClick={() => handleSelectPlanCard(plan)}
                className={`min-w-[215px] max-w-[240px] flex-shrink-0 p-3 rounded-2xl border transition-all cursor-pointer relative group ${
                  isSelected
                    ? 'bg-gradient-to-br from-orange-50 to-amber-50/90 dark:from-orange-950/50 dark:to-amber-950/30 border-orange-400 dark:border-orange-500 ring-2 ring-orange-400/30 shadow-sm'
                    : 'bg-white/85 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 hover:border-orange-300 dark:hover:border-orange-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1 flex-wrap">
                    <span
                      className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                        timing === 'current'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/70 dark:text-emerald-300'
                          : timing === 'upcoming'
                          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-300'
                          : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {timing === 'current' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />}
                      <span>{timing === 'current' ? 'Live Now' : timing === 'upcoming' ? 'Upcoming' : 'Past'}</span>
                    </span>
                    <span
                      className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full ${
                        plan.status === 'approved'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                          : plan.status === 'pending_approval'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                          : plan.status === 'rejected'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {plan.status.replace('_', ' ')}
                    </span>
                  </div>

                  {canDeleteThisPlan && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPlanToDelete(plan);
                      }}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition"
                      title="Delete this plan"
                      aria-label={`Delete ${plan.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="font-extrabold text-xs text-slate-900 dark:text-white mt-2 truncate">
                  {plan.title}
                </div>
                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mt-0.5">
                  {formatDateDDMMYYYY(plan.startDate)} → {formatDateDDMMYYYY(plan.endDate)}
                </div>
                <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 flex items-center justify-between">
                  <span>{configuredDays}/15 days planned</span>
                  {isSelected && <span className="text-orange-600 dark:text-orange-400 font-bold">Editing</span>}
                </div>
              </div>
            );
          })}
        </div>
        </div>
        )}
      </div>

      {/* Top Banner: Menu Approval Status */}
      <div
        className={`p-4 sm:p-5 rounded-3xl space-y-3.5 ${
          isApproved
            ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-x border-emerald-200/80 dark:border-emerald-800/70 border-t-2 border-t-emerald-500 border-b-2 border-b-teal-500/50'
            : isPending
            ? 'bg-amber-50/90 dark:bg-amber-950/40 border-x border-amber-200/80 dark:border-amber-800/70 border-t-2 border-t-amber-500 border-b-2 border-b-orange-500/50'
            : isRejected
            ? 'bg-rose-50/90 dark:bg-rose-950/40 border-x border-rose-200/80 dark:border-rose-800/70 border-t-2 border-t-rose-500 border-b-2 border-b-orange-500/50'
            : 'modern-card'
        }`}
      >
        {/* Row 1: Status + Title + Primary Edit/History Controls */}
        <div className="flex flex-col desk:flex-row desk:items-center justify-between gap-3">
          <div
            onClick={() =>
              setFocusedTopSectionMobile((prev) => (prev === 'banner' ? null : 'banner'))
            }
            className="flex items-center justify-between gap-2 cursor-pointer desk:cursor-default"
          >
            <div className="flex items-center gap-2.5 flex-wrap">
              <span
                className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full border ${
                  isApproved
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                    : isPending
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                    : isRejected
                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-900 dark:text-rose-300 border-rose-300 dark:border-rose-700'
                    : 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                }`}
              >
                {activeMenuPlan.status.replace('_', ' ').toUpperCase()}
              </span>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                {activeMenuPlan.title}
              </h2>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 desk:hidden flex-shrink-0 transition-transform ${
                isBannerOpenMobile ? 'rotate-180 text-orange-500' : ''
              }`}
            />
          </div>

          <div className={`${isBannerOpenMobile ? 'flex' : 'hidden desk:flex'} flex-wrap items-center gap-2 text-xs`}>
            {!isLockedForUser && (
              <button
                onClick={handleCommitUpdate}
                disabled={isUpdating}
                className={`flex items-center space-x-1.5 px-4 py-2 rounded-xl font-bold modern-btn-primary ${
                  hasUnsavedChanges
                    ? 'bg-gradient-to-r from-orange-500 via-amber-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 text-white shadow-orange-500/25 ring-2 ring-orange-300 dark:ring-orange-700'
                    : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white shadow-slate-900/15'
                } disabled:opacity-60`}
                title="Save changes to Firestore and record in Audit Trail"
              >
                {isUpdating ? <LoadingSpinner size="xs" /> : <Save className="w-4 h-4" />}
                <span>{isUpdating ? 'Updating...' : hasUnsavedChanges ? 'Update*' : 'Update'}</span>
              </button>
            )}

            <button
              onClick={() => openAuditModal('menu_planner')}
              className="flex items-center space-x-1.5 modern-btn-secondary text-slate-700 dark:text-slate-300 px-3.5 py-2 rounded-xl font-bold hover:bg-slate-100/90 dark:hover:bg-slate-800/90 shadow-sm"
              title="View revision and menu approval history"
            >
              <History className="w-4 h-4 text-orange-500" />
              <span>Audit History</span>
            </button>

            {isApproved && (
              <span className="flex items-center space-x-1.5 text-emerald-700 dark:text-emerald-300 font-bold bg-emerald-100 dark:bg-emerald-900/60 px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800">
                <CheckCircle2 className="w-4 h-4" />
                <span>{isLockedForUser ? 'Approved & Locked' : 'Live & Approved'}</span>
              </span>
            )}
          </div>
        </div>

        {/* Row 2: Scannable Cycle Details (Dates, Author, Auto-Fill) */}
        <div className={`${isBannerOpenMobile ? 'block' : 'hidden desk:block'} space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs pt-2.5 border-t border-slate-200/70 dark:border-slate-700/60">
            <div className="flex flex-wrap items-center gap-2">
              <div className={`flex items-center space-x-1.5 bg-white/85 dark:bg-slate-900/75 px-3 py-1.5 rounded-xl border ${isApproved && !isSAdmin ? 'border-emerald-300 dark:border-emerald-700 opacity-70' : 'border-slate-200 dark:border-slate-700'}`}>
                <CalendarIcon className="w-3.5 h-3.5 text-orange-500" />
                <label htmlFor="cycle-start-date" className="font-bold text-slate-500 dark:text-slate-400">
                  Start:
                </label>
                <input
                  id="cycle-start-date"
                  type="date"
                  max={maxAdvanceStartDate}
                  value={activeMenuPlan.startDate}
                  onChange={(e) => handleStartDateChange(e.target.value)}
                  disabled={isApproved && !isSAdmin}
                  className={`bg-transparent font-bold text-slate-900 dark:text-white focus:outline-none ${isApproved && !isSAdmin ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                />
              </div>

              <span className="px-2.5 py-1.5 rounded-xl bg-white/70 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-700/70 text-slate-600 dark:text-slate-300 font-semibold">
                {formatDateDDMMYYYY(activeMenuPlan.startDate)} → {formatDateDDMMYYYY(activeMenuPlan.endDate)}
              </span>

              <span className="px-2.5 py-1.5 rounded-xl bg-white/70 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-700/70 text-slate-600 dark:text-slate-300">
                By <strong className="text-slate-900 dark:text-white">{activeMenuPlan.createdByName || 'Pending Update'}</strong>
              </span>

              {activeMenuPlan.approvedByName && (
                <span className="px-2.5 py-1.5 rounded-xl bg-emerald-100/70 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-semibold">
                  Approved by <strong>{displayApprovedByName}</strong>
                </span>
              )}

              {isRejected && activeMenuPlan.rejectionReason && (
                <span className="px-2.5 py-1.5 rounded-xl bg-rose-100/80 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold">
                  Rejected: {activeMenuPlan.rejectionReason}
                </span>
              )}
            </div>

            {isApproved && !isSAdmin ? (
              <button
                type="button"
                onClick={() => openCreatePlanModal()}
                disabled={activeUpcomingPlans.length >= MAX_ADVANCE_PLANS}
                className="flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-indigo-100/90 hover:bg-indigo-200 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-300 dark:border-indigo-700 disabled:opacity-50 transition"
                title="Schedule a new 15-day plan in advance without modifying this approved cycle"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Plan Next Cycle</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleAutoFill}
                className="flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-orange-100/90 hover:bg-orange-200 dark:bg-orange-950/60 dark:hover:bg-orange-900/60 text-orange-700 dark:text-orange-300 font-bold border border-orange-200 dark:border-orange-800 transition"
                title="Recalculate 2 weeks from start date and auto-fill menus"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Auto-Fill 2 Weeks</span>
              </button>
            )}
          </div>

          {startDateConflict && (
            <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                <span>{startDateConflict.reason}</span>
              </div>
              <button
                type="button"
                onClick={() => handleStartDateChange(startDateConflict.suggestedDate)}
                className="px-3 py-1 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex-shrink-0 transition"
              >
                Use Free Date ({formatDateDDMMYYYY(startDateConflict.suggestedDate)})
              </button>
            </div>
          )}

          {/* Row 3: Dedicated Pending Approval Strip (only when awaiting review) */}
          {isPending && (
            <div className="p-3 rounded-2xl bg-white/80 dark:bg-slate-900/65 border border-amber-300/80 dark:border-amber-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
              <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
                <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                <span className="font-semibold">
                  {isSelfCreated && !isSAdmin
                    ? 'Awaiting review from another Center Admin.'
                    : 'Ready for admin review before finalizing.'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!isSAdmin && (() => {
                  const baseUrl =
                    typeof window !== 'undefined'
                      ? window.location.origin
                      : 'https://iskcon-ponda-kitchen-erp.web.app';
                  const waMessage = [
                    '*Hare Krishna!*',
                    '*15-Day Prasadam Menu - Approval Request*',
                    '',
                    `- *Center:* ${currentCenter?.name || 'ISKCON Center'}`,
                    `- *Menu Plan:* ${activeMenuPlan.title}`,
                    `- *Cycle:* ${formatDateDDMMYYYY(activeMenuPlan.startDate)} to ${formatDateDDMMYYYY(activeMenuPlan.endDate)}`,
                    `- *Updated By:* ${currentUser.name}`,
                    '- *Status:* Pending Admin Approval',
                    '',
                    '_Please have another Center Admin review and approve this menu plan before it is finalized._',
                    '',
                    '*Review & Approve Menu:*',
                    `${baseUrl}/menu-planner`,
                    '',
                    '*Open Kitchen ERP:*',
                    `${baseUrl}/`,
                  ].join('\n');

                  return (
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(waMessage)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-xl font-semibold inline-flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 transition"
                      title="Send formatted approval request to Center Admins via WhatsApp"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Notify via WhatsApp</span>
                    </a>
                  );
                })()}

                {canApproveActiveMenu && (
                  <>
                    <button
                      onClick={handleApprove}
                      className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-1.5 rounded-xl font-bold shadow-sm transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsRejectModalOpen(true)}
                      className="flex items-center gap-1.5 border border-rose-300 dark:border-rose-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 px-3 py-1.5 rounded-xl font-bold transition"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Repetition Validator Alert (Compact Expandable Pill) */}
      {!isApproved && !repetitionCheck.isValid && (
        <div className="bg-rose-50/90 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-3.5 py-2.5 rounded-2xl text-xs text-rose-800 dark:text-rose-300 space-y-2">
          <button
            type="button"
            onClick={() => setIsRepetitionExpanded((v) => !v)}
            className="w-full flex items-center justify-between gap-2 font-bold text-left"
          >
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              <span>
                {repetitionCheck.violations.length} Repeated Dish Alert
                {repetitionCheck.violations.length === 1 ? '' : 's'}
              </span>
            </span>
            <span className="text-[11px] underline inline-flex items-center gap-1">
              <span>{isRepetitionExpanded ? 'Hide' : 'Details'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${isRepetitionExpanded ? 'rotate-180' : ''}`}
              />
            </span>
          </button>
          {isRepetitionExpanded && (
            <ul className="list-disc list-inside space-y-0.5 text-[11px] opacity-90 pt-1 border-t border-rose-200/70 dark:border-rose-800/60">
              {repetitionCheck.violations.slice(0, 5).map((v, i) => (
                <li key={i}>{v.message}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* 15-Day Cycle Grid Selector */}
      <div className="bg-white/95 dark:bg-slate-800/95 p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-2.5">
        <div className="flex justify-between items-center text-xs gap-2 flex-wrap">
          <span className="font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
            Select Day (1 — 15)
          </span>
          <span className="text-[10px] font-semibold text-purple-600 dark:text-purple-400 inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-purple-500 inline-block" />
            <span>Ekadashi Day</span>
          </span>
        </div>
        <div className="grid grid-cols-5 desk:grid-cols-[repeat(15,minmax(0,1fr))] gap-1.5 sm:gap-2">
          {Array.from({ length: 15 }, (_, i) => i + 1).map((dayNum) => {
            const day = activeMenuPlan.days[dayNum];
            const isSelected = selectedDay === dayNum;
            const isEkadashi = day?.isEkadashi;

            return (
              <button
                key={dayNum}
                type="button"
                onClick={() => setSelectedDay(dayNum)}
                title={isEkadashi ? `Day ${dayNum} (Ekadashi)` : `Day ${dayNum}`}
                className={`min-h-[54px] px-1 py-2 rounded-xl border font-black text-xs transition-colors duration-150 flex flex-col items-center justify-center relative ${
                  isSelected
                    ? isEkadashi
                      ? 'border-transparent bg-gradient-to-tr from-purple-600 to-fuchsia-600 text-white shadow-md shadow-purple-500/30 ring-2 ring-purple-300 dark:ring-purple-700'
                      : 'border-transparent bg-gradient-to-tr from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/25 ring-2 ring-orange-300 dark:ring-orange-700'
                    : isEkadashi
                    ? 'bg-purple-50 dark:bg-purple-950/50 text-purple-800 dark:text-purple-200 border-purple-300 dark:border-purple-700 hover:bg-purple-100/80 dark:hover:bg-purple-900/50'
                    : 'bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-orange-300 dark:hover:border-orange-700'
                }`}
              >
                {isEkadashi && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full absolute top-1.5 right-1.5 ${
                      isSelected ? 'bg-amber-200' : 'bg-purple-500'
                    }`}
                  />
                )}
                <span className={`text-[11px] font-extrabold leading-none ${isSelected ? 'opacity-100' : 'opacity-85'}`}>
                  D{dayNum}
                </span>
                {day?.date && (
                  <span className={`text-[9px] font-semibold leading-none mt-1 ${isSelected ? 'opacity-95' : 'opacity-65'}`}>
                    {formatDateDDMMYYYY(day.date).slice(0, 5)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Day Detail & Full Day Menu Editor */}
      <div className="bg-white/95 dark:bg-slate-800/95 p-4 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-6 [overflow-anchor:none]">
        {/* Day Header with Edit Day Actions */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-100 dark:border-slate-700 pb-4">
          <div>
            <div className="flex items-center space-x-2 flex-wrap gap-y-1">
              <span className="bg-orange-100 dark:bg-orange-950 text-orange-700 dark:text-orange-300 text-xs font-black px-2.5 py-1 rounded-md">
                DAY {selectedDay}
              </span>
              <h3 className="font-extrabold text-slate-900 dark:text-white text-lg">
                Date: {formatDateDDMMYYYY(activeDay.date)}
              </h3>
              {activeDay.isEkadashi && (
                <span className="bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 text-xs font-black px-2.5 py-1 rounded-full border border-purple-300 dark:border-purple-800">
                  ✨ {activeDay.occasionTitle || 'Ekadashi Fasting Day'}
                </span>
              )}
            </div>
          </div>

          {/* Day Menu Editing Toolbar */}
          {!isLockedForUser ? (
          <div className="flex flex-wrap items-center gap-2">
            {/* Toggle Ekadashi */}
            <button
              onClick={handleToggleEkadashi}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition border ${
                activeDay.isEkadashi
                  ? 'bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-300 border-purple-300'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200'
              }`}
              title="Toggle Ekadashi status for this day"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>{activeDay.isEkadashi ? 'Ekadashi Active' : 'Mark Ekadashi'}</span>
            </button>

            {/* Schedule Patterns by Category (Light / Medium / Heavy) */}
            <button
              type="button"
              onClick={openPatternScheduleModal}
              className="flex items-center space-x-1.5 px-3 py-1.5 bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/50 text-purple-700 dark:text-purple-300 rounded-xl text-xs font-bold transition border border-purple-200 dark:border-purple-800 shadow-sm"
              title="Auto-pick Light, Medium, or Heavy patterns for selected day(s) & meal(s) based on existing rules"
            >
              <Layers className="w-3.5 h-3.5 text-purple-500" />
              <span>Schedule Patterns</span>
            </button>

            {/* Copy from Another Day Dropdown */}
            <div className="relative">
              <button
                onClick={() => setIsCopyDropdownOpen(!isCopyDropdownOpen)}
                className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition border border-slate-200 dark:border-slate-700"
                title="Copy all meals from another day"
              >
                <Copy className="w-3.5 h-3.5 text-blue-500" />
                <span>Copy From...</span>
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </button>

              {isCopyDropdownOpen && (
                <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 py-2 z-30 max-h-56 overflow-y-auto">
                  <div className="px-3 py-1 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-100 dark:border-slate-800">
                    Select Source Day
                  </div>
                  {Array.from({ length: 15 }, (_, i) => i + 1)
                    .filter((d) => d !== selectedDay)
                    .map((d) => (
                      <button
                        key={d}
                        onClick={() => handleCopyFromDay(d)}
                        className="w-full text-left px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-orange-50 dark:hover:bg-orange-950/40 hover:text-orange-600 font-medium"
                      >
                        Copy from Day {d}
                      </button>
                    ))}
                </div>
              )}
            </div>

            {/* Auto-Rotate Ashram Menu (Weekly Cycle) */}
            <button
              onClick={handleAutoRotateAshram}
              className="flex items-center space-x-1 px-2.5 py-1.5 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-200 rounded-xl text-xs font-bold transition border border-amber-300 dark:border-amber-800 shadow-sm"
              title="Apply 7-day weekly rotation for Brahmacari Ashram meals across all 15 days"
            >
              <span>🕉️</span>
              <span>Rotate Ashram (Weekly)</span>
            </button>

            {/* Clear Day Dishes */}
            <button
              onClick={handleClearDay}
              className="flex items-center space-x-1 px-2.5 py-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl text-xs font-bold transition"
              title="Clear all dishes from this day"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear Day</span>
            </button>
          </div>
          ) : (
            <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800">
              Read-only view of approved menu. Use &ldquo;+ Plan New Cycle&rdquo; above for future dates.
            </div>
          )}
        </div>

        {/* 3 Meals: Breakfast, Lunch, Dinner */}
        <div className="grid grid-cols-1 desk:grid-cols-3 gap-6">
          {(['breakfast', 'lunch', 'dinner'] as const).map((mealKey) => {
            const slot = activeDay[mealKey];
            const title = mealKey.toUpperCase();
            const mealLabel = mealKey.charAt(0).toUpperCase() + mealKey.slice(1);
            const ashramSlotKey =
              mealKey === 'breakfast'
                ? 'brahmacariBreakfast'
                : mealKey === 'lunch'
                ? 'brahmacariLunch'
                : null;
            const ashramSlot = ashramSlotKey
              ? activeDay[ashramSlotKey] || {
                  recipeIds: [],
                  headcount: DEFAULT_MEAL_HEADCOUNTS[ashramSlotKey],
                }
              : null;
            const mealProgramSummary = activeDayProgramsByMeal[mealKey];
            const mealProgramCount = mealProgramSummary.extraCount;
            const totalSlotHeadcount = (slot.headcount || 0) + mealProgramCount;

            const isMealFocusedMobile = focusedMealMobile === mealKey;

            return (
              <div
                key={mealKey}
                className="bg-slate-50/70 dark:bg-slate-900/50 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-4">
                  {/* Meal Header & Pax (clickable on mobile/tablet to focus & auto-collapse other meals) */}
                  <div
                    onClick={() => {
                      setFocusedMealMobile(mealKey);
                      setFocusedTopSectionMobile(null);
                    }}
                    className="flex justify-between items-center cursor-pointer desk:cursor-default"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                        General {title}
                      </span>
                      {!isMealFocusedMobile && (
                        <span className="desk:hidden text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                          &bull; {slot.recipeIds.length} dish{slot.recipeIds.length === 1 ? '' : 'es'}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center space-x-1.5 text-xs flex-shrink-0">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-bold text-slate-800 dark:text-white">
                        {totalSlotHeadcount} Pax
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 desk:hidden transition-transform ${
                          isMealFocusedMobile ? 'rotate-180 text-orange-500' : ''
                        }`}
                      />
                    </div>
                  </div>

                  {/* Meal Body (auto-collapsed on mobile/tablet when another meal is focused) */}
                  <div className={`${isMealFocusedMobile ? 'block' : 'hidden desk:block'} space-y-4`}>

                  {/* Headcount Input */}
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                        Headcount for General {title}
                      </label>
                      {mealProgramCount > 0 && (
                        <span className="text-[10px] font-bold text-purple-600 dark:text-purple-400">
                          +{mealProgramCount} Program = {totalSlotHeadcount} Total
                        </span>
                      )}
                    </div>
                    <NumericInput
                      min={0}
                      placeholder="0"
                      disabled={isLockedForUser}
                      value={slot.headcount}
                      onChange={(numValue) => {
                        const updatedPlan = {
                          ...activeMenuPlan,
                          days: {
                            ...activeMenuPlan.days,
                            [selectedDay]: {
                              ...activeDay,
                              [mealKey]: { ...slot, headcount: numValue },
                            },
                          },
                        };
                        applyMenuDraft(updatedPlan);
                      }}
                      className="w-full mt-1 p-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold dark:bg-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                  </div>

                  {/* Assigned Recipes List */}
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                        Assigned Dishes ({slot.recipeIds.length}):
                      </span>
                    </div>

                    <div className="space-y-2">
                      {slot.recipeIds.length === 0 ? (
                        <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-center text-xs text-slate-400">
                          No menus assigned yet.
                        </div>
                      ) : (
                        slot.recipeIds.map((rId) => {
                          const recipe = recipeMap.get(rId);
                          const isNonEkadashiOnEkadashi =
                            activeDay.isEkadashi && recipe?.occasion === 'Normal';

                          return (
                            <div
                              key={rId}
                              className={`p-2.5 rounded-xl border text-xs flex justify-between items-center transition ${
                                isNonEkadashiOnEkadashi
                                  ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-900'
                                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <div className="min-w-0 flex-1 mr-2">
                                <div className="font-bold text-slate-900 dark:text-white truncate">
                                  {recipe?.name || 'Menu'}
                                </div>
                                <div className="text-[10px] text-slate-400 flex items-center space-x-1.5 flex-wrap">
                                  <span
                                    className={`font-semibold ${
                                      recipe?.occasion === 'Ekadashi'
                                        ? 'text-purple-600 dark:text-purple-400'
                                        : 'text-slate-500 dark:text-slate-400'
                                    }`}
                                  >
                                    {recipe?.occasion || 'Normal'}
                                  </span>
                                  <span>&bull;</span>
                                  <span>{recipe?.type || 'Dish'}</span>
                                  {isNonEkadashiOnEkadashi && (
                                    <span className="text-rose-600 dark:text-rose-400 font-bold">
                                      ⚠️ Non-Ekadashi Grain
                                    </span>
                                  )}
                                </div>
                              </div>

                              {!isLockedForUser && (
                              <button
                                onClick={() => handleRemoveRecipeFromMeal(mealKey, rId)}
                                className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition flex-shrink-0"
                                title="Remove dish from this meal"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Meal Slot Action Button: Add Menu or Pattern */}
                  {!isLockedForUser && (
                  <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                    <button
                      onClick={() => {
                        setAddDishModalMeal(mealKey);
                        setDishModalTab('recipes');
                        setDishSearch('');
                      }}
                      className="w-full py-2 px-3 bg-white dark:bg-slate-800 hover:bg-orange-50 dark:hover:bg-orange-950/40 text-orange-600 dark:text-orange-400 border border-dashed border-orange-300 dark:border-orange-800 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 shadow-sm"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>
                        {patterns.length > 0 ? `Add Menu / Pattern` : `Add Menu`}
                      </span>
                    </button>
                  </div>
                  )}

                  {/* Active Programs Scheduled on this Weekday & Meal */}
                  {mealProgramSummary.programs.length > 0 && (
                    <div className="pt-3 mt-2 border-t border-dashed border-purple-300 dark:border-purple-800/80 bg-purple-50/70 dark:bg-purple-950/30 rounded-2xl p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-black uppercase tracking-wider text-purple-800 dark:text-purple-300">
                          {mealLabel} Program(s) Shared Menu
                        </span>
                        <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300">
                          +{mealProgramSummary.extraCount} Pax
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {mealProgramSummary.programs.map((prog) => (
                          <div
                            key={prog.id}
                            className="bg-white/90 dark:bg-slate-800/90 px-2.5 py-2 rounded-xl border border-purple-200/80 dark:border-purple-900/60 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 dark:text-white truncate">
                                {prog.name}
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                {prog.coordinatorName} &bull; {prog.coordinatorNumber}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 flex-shrink-0">
                              <span
                                className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                                  prog.category === 'Special'
                                    ? 'bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300'
                                    : 'bg-sky-100 text-sky-700 dark:bg-sky-900 dark:text-sky-300'
                                }`}
                              >
                                {prog.category}
                              </span>
                              <span className="font-bold text-slate-700 dark:text-slate-200">
                                {prog.count} Pax
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                      {mealProgramSummary.hasSpecialProgram && (
                        <div className="text-[10px] font-semibold text-purple-700 dark:text-purple-300">
                          Special Program active: only Special category menus &amp; patterns are allowed for {mealLabel}.
                        </div>
                      )}
                    </div>
                  )}

                  {/* Dedicated Brahmacari Ashram Section for Breakfast & Lunch */}
                  {ashramSlotKey && ashramSlot && (
                    <div className="pt-4 mt-3 border-t-2 border-dashed border-amber-300 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/30 rounded-2xl p-3.5 space-y-3">
                      {/* Ashram Header & Pax */}
                      <div className="flex justify-between items-center">
                        <div className="flex items-center space-x-1.5">
                          <span className="text-xs font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
                            Brahmacari Ashram {mealKey === 'breakfast' ? 'Breakfast' : 'Lunch'}
                          </span>
                        </div>
                        <div className="flex items-center space-x-1 text-xs font-bold text-amber-700 dark:text-amber-400">
                          <Users className="w-3.5 h-3.5" />
                          <span>{ashramSlot.headcount} Monks</span>
                        </div>
                      </div>

                      {/* Ashram Headcount Input */}
                      <div>
                        <label className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase">
                          Ashram Headcount (Pax)
                        </label>
                        <NumericInput
                          min={0}
                          placeholder="0"
                          disabled={isLockedForUser}
                          value={ashramSlot.headcount}
                          onChange={(numValue) => {
                            const updatedPlan = {
                              ...activeMenuPlan,
                              days: {
                                ...activeMenuPlan.days,
                                [selectedDay]: {
                                  ...activeDay,
                                  [ashramSlotKey]: { ...ashramSlot, headcount: numValue },
                                },
                              },
                            };
                            applyMenuDraft(updatedPlan);
                          }}
                          className="w-full mt-1 p-2 bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-900 rounded-xl text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:opacity-60 disabled:cursor-not-allowed"
                        />
                      </div>

                      {/* Ashram Assigned Dishes List */}
                      <div className="space-y-1.5">
                        <div className="flex justify-between items-center">
                          <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase">
                            Ashram Dishes ({ashramSlot.recipeIds.length}):
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          {ashramSlot.recipeIds.length === 0 ? (
                            <div className="p-3 rounded-xl border border-dashed border-amber-200 dark:border-amber-900/60 text-center text-xs text-amber-600/70 dark:text-amber-400/70 bg-white/60 dark:bg-slate-900/40">
                              No ashram dishes assigned.
                            </div>
                          ) : (
                            ashramSlot.recipeIds.map((rId) => {
                              const recipe = recipeMap.get(rId);
                              const isNonEkadashiOnEkadashi =
                                activeDay.isEkadashi && recipe?.occasion === 'Normal';

                              return (
                                <div
                                  key={rId}
                                  className={`p-2 rounded-xl border text-xs flex justify-between items-center transition ${
                                    isNonEkadashiOnEkadashi
                                      ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-900'
                                      : 'bg-white dark:bg-slate-800 border-amber-200 dark:border-amber-900/60'
                                  }`}
                                >
                                  <div className="min-w-0 flex-1 mr-2">
                                    <div className="font-bold text-slate-900 dark:text-white truncate">
                                      {recipe?.name || 'Recipe'}
                                    </div>
                                    <div className="text-[10px] text-slate-400 flex items-center space-x-1.5 flex-wrap">
                                      <span
                                        className={`font-semibold ${
                                          recipe?.occasion === 'Ekadashi'
                                            ? 'text-purple-600 dark:text-purple-400'
                                            : 'text-slate-500 dark:text-slate-400'
                                        }`}
                                      >
                                        {recipe?.occasion || 'Normal'}
                                      </span>
                                      <span>&bull;</span>
                                      <span>{recipe?.type || 'Dish'}</span>
                                      {isNonEkadashiOnEkadashi && (
                                        <span className="text-rose-600 dark:text-rose-400 font-bold">
                                          ⚠️ Non-Ekadashi Grain
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {!isLockedForUser && (
                                  <button
                                    onClick={() => handleRemoveRecipeFromMeal(ashramSlotKey, rId)}
                                    className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition flex-shrink-0"
                                    title="Remove dish from ashram meal"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>

                      {/* Ashram Slot Action Buttons */}
                      {!isLockedForUser && (
                      <div className="pt-2 flex gap-2">
                        <button
                          onClick={() => {
                            setAddDishModalMeal(ashramSlotKey);
                            setDishModalTab('recipes');
                            setDishOccasionFilter('Ashram');
                            setDishSearch('');
                          }}
                          className="flex-1 py-1.5 px-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1 shadow-sm"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Ashram Dish</span>
                        </button>

                        {patterns.length > 0 && (
                          <button
                            onClick={() => {
                              setAddDishModalMeal(ashramSlotKey);
                              setDishModalTab('patterns');
                              setDishSearch('');
                            }}
                            className="py-1.5 px-2 bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 dark:hover:bg-amber-900/70 text-amber-800 dark:text-amber-200 rounded-xl text-[11px] font-semibold transition flex items-center justify-center space-x-1"
                            title="Apply Pattern to Ashram"
                          >
                            <Layers className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                            <span>Pattern</span>
                          </button>
                        )}
                      </div>
                      )}
                    </div>
                  )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive Dish Picker & Pattern Loader Modal */}
      {addDishModalMeal && (
        <AddMenuToSlotModal
          mealKey={addDishModalMeal}
          mealTitle={getMealSlotTitle(addDishModalMeal)}
          selectedDay={selectedDay}
          activeDay={activeDay}
          programSummary={modalMealProgramSummary}
          dishModalTab={dishModalTab}
          setDishModalTab={setDishModalTab}
          dishSearch={dishSearch}
          setDishSearch={setDishSearch}
          dishOccasionFilter={dishOccasionFilter}
          setDishOccasionFilter={setDishOccasionFilter}
          smartStockSort={smartStockSort}
          setSmartStockSort={setSmartStockSort}
          patternIntensityFilter={patternIntensityFilter}
          setPatternIntensityFilter={setPatternIntensityFilter}
          filteredRecipesCount={filteredModalRecipes.length}
          totalPatternsCount={patterns.length}
          rankedModalRecipes={rankedModalRecipes}
          rankedModalPatterns={rankedModalPatterns}
          recipeMap={recipeMap}
          onAddRecipe={handleAddRecipeToMeal}
          onApplyPattern={handleApplyPatternToMeal}
          onClose={() => setAddDishModalMeal(null)}
        />
      )}

      {/* Create Advance 15-Day Cycle Modal */}
      {isCreateModalOpen && (
        <ModalShell
          asForm
          onSubmit={handleCreateNewPlan}
          onClose={() => setIsCreateModalOpen(false)}
          maxWidthClass="max-w-lg"
          icon={<CalendarIcon className="w-5 h-5" />}
          title="Plan New 15-Day Cycle"
          subtitle={`Slot ${Math.min(activeUpcomingPlans.length + 1, MAX_ADVANCE_PLANS)} of ${MAX_ADVANCE_PLANS} • Advance scheduling up to ${MAX_ADVANCE_MONTHS} months`}
          footer={
            <div className="flex justify-end gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="px-4 py-2.5 rounded-xl font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!createValidation.isValid || isCreatingPlan}
                className="px-5 py-2.5 rounded-xl font-bold bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white shadow-md shadow-orange-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center gap-1.5"
              >
                {isCreatingPlan ? <LoadingSpinner size="xs" /> : <Plus className="w-4 h-4" />}
                <span>{isCreatingPlan ? 'Creating...' : 'Create Advance Plan'}</span>
              </button>
            </div>
          }
        >

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Start Date (15-Day Cycle)
                </label>
                <input
                  type="date"
                  required
                  max={maxAdvanceStartDate}
                  value={newPlanStartDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewPlanStartDate(val);
                    if (!newPlanTitleEdited && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
                      setNewPlanTitle(formatCycleTitle(val));
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">
                  Ends: <strong>{formatDateDDMMYYYY(addDaysISO(newPlanStartDate, 14))}</strong> (15 days)
                </span>
              </div>

              <div>
                <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Plan Title
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 01 Dec – 15 Dec Cycle"
                  value={newPlanTitle}
                  onChange={(e) => {
                    setNewPlanTitle(e.target.value);
                    setNewPlanTitleEdited(true);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">
                  Max horizon: {formatDateDDMMYYYY(maxAdvanceStartDate)}
                </span>
              </div>
            </div>

            {/* Live Overlap & Quota Detection Panel */}
            {createValidation.isValid ? (
              <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>No date overlap detected. Dates are open and within the 3-month window.</span>
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 space-y-2">
                <div className="flex items-start gap-2 font-bold">
                  <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                  <span>{createValidation.reason}</span>
                </div>
                {createValidation.conflicts.length > 0 && (
                  <ul className="list-disc list-inside space-y-0.5 text-[11px] opacity-90">
                    {createValidation.conflicts.map((c) => (
                      <li key={c.plan.id}>
                        <strong>{c.plan.title}</strong> ({formatDateDDMMYYYY(c.plan.startDate)} → {formatDateDDMMYYYY(c.plan.endDate)}, {c.plan.status.replace('_', ' ')}) — {c.overlapDays} day(s) overlap
                      </li>
                    ))}
                  </ul>
                )}
                {!createValidation.exceedsPlanLimit && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextDate = createValidation.suggestedStartDate;
                      setNewPlanStartDate(nextDate);
                      if (!newPlanTitleEdited) {
                        setNewPlanTitle(formatCycleTitle(nextDate));
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] transition"
                  >
                    Use Next Free Date ({formatDateDDMMYYYY(createValidation.suggestedStartDate)})
                  </button>
                )}
              </div>
            )}

            {/* Menu Fill Method */}
            <div className="space-y-2 text-xs">
              <label className="font-bold text-slate-600 dark:text-slate-300 block">
                Initial Menu Setup
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    { id: 'autofill', label: 'Auto-Fill Menu', desc: 'Stock-first + non-repeating' },
                    { id: 'copy', label: 'Copy Existing', desc: 'Reuse dishes & pax' },
                    { id: 'blank', label: 'Blank Draft', desc: 'Dates & Ekadashi only' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setNewPlanMode(opt.id)}
                    className={`p-2.5 rounded-xl border text-left transition ${
                      newPlanMode === opt.id
                        ? 'bg-orange-50 dark:bg-orange-950/50 border-orange-400 text-orange-900 dark:text-orange-200 ring-1 ring-orange-400'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="font-extrabold">{opt.label}</div>
                    <div className="text-[10px] opacity-75">{opt.desc}</div>
                  </button>
                ))}
              </div>

              {newPlanMode === 'copy' && (
                <select
                  value={copySourcePlanId}
                  onChange={(e) => setCopySourcePlanId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  {menuPlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      Copy from: {p.title} ({formatDateDDMMYYYY(p.startDate)} → {formatDateDDMMYYYY(p.endDate)})
                    </option>
                  ))}
                </select>
              )}
            </div>
        </ModalShell>
      )}

      {/* Delete Plan Confirmation Modal */}
      {planToDelete && (
        <ModalShell
          title="Delete 15-Day Plan?"
          icon={<Trash2 className="w-5 h-5 text-rose-600 dark:text-rose-400" />}
          onClose={() => setPlanToDelete(null)}
          maxWidthClass="max-w-md"
          footer={
            <div className="flex justify-end gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => setPlanToDelete(null)}
                className="px-4 py-2.5 rounded-xl font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingPlan}
                onClick={handleConfirmDeletePlan}
                className="px-4 py-2.5 rounded-xl font-bold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50"
              >
                {isDeletingPlan ? 'Deleting...' : 'Delete Plan'}
              </button>
            </div>
          }
        >
          <p className="text-xs text-slate-600 dark:text-slate-300">
            This removes <strong>{planToDelete.title}</strong> ({formatDateDDMMYYYY(planToDelete.startDate)} → {formatDateDDMMYYYY(planToDelete.endDate)}) and frees up an advance slot.
          </p>
        </ModalShell>
      )}

      {/* Schedule Patterns by Category Modal */}
      {isPatternScheduleOpen && (
        <SchedulePatternsModal
          activeMenuPlan={activeMenuPlan}
          selectedDay={selectedDay}
          scheduleDays={scheduleDays}
          setScheduleDays={setScheduleDays}
          toggleScheduleDay={toggleScheduleDay}
          scheduleMealConfig={scheduleMealConfig}
          setScheduleMealConfig={setScheduleMealConfig}
          patterns={patterns}
          programs={programs}
          onSubmit={handleApplyPatternSchedule}
          onClose={() => setIsPatternScheduleOpen(false)}
        />
      )}

      {/* Reject Plan Reason Modal */}
      {isRejectModalOpen && (
        <ModalShell
          asForm
          onSubmit={handleReject}
          onClose={() => setIsRejectModalOpen(false)}
          maxWidthClass="max-w-md"
          title="Reject Menu Plan"
          subtitle={`Provide feedback for ${activeMenuPlan.title} so the kitchen team can revise and resubmit.`}
          footer={
            <div className="flex justify-end gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => setIsRejectModalOpen(false)}
                className="px-4 py-2.5 rounded-xl font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl font-bold bg-rose-600 hover:bg-rose-700 text-white"
              >
                Confirm Rejection
              </button>
            </div>
          }
        >
          <textarea
            required
            rows={3}
            placeholder="Reason for rejection (e.g. Ekadashi day has grain dish, headcounts need update)..."
            value={rejectReasonText}
            onChange={(e) => setRejectReasonText(e.target.value)}
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
          />
        </ModalShell>
      )}
    </div>
  );
};
