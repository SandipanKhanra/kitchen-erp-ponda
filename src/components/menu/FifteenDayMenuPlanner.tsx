import React, { useState, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useKitchen } from '../../context/KitchenContext';
import { useToast } from '../../context/ToastContext';
import { LoadingSpinner } from '../common/LoadingSpinner';
import {
  Flame,
  CheckCircle2,
  AlertTriangle,
  Users,
  ShieldCheck,
  Calendar as CalendarIcon,
  Sparkles,
  Info,
  Clock,
  History,
  Plus,
  Trash2,
  X,
  Copy,
  Layers,
  Utensils,
  Search,
  RotateCcw,
  ChevronDown,
  Save,
  MessageCircle,
} from 'lucide-react';
import { MealType, Recipe, MenuPattern, Occasion, PatternIntensity } from '../../types/recipe';
import { PATTERN_INTENSITY_BADGE, DEFAULT_MEAL_HEADCOUNTS } from '../../config/constants';
import { getProgramSummaryByMealForDate } from '../../types/program';
import { FifteenDayMenuPlan } from '../../types/menu';
import { NumericInput } from '../common/NumericInput';
import { ModalShell } from '../common/ModalShell';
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
  isPatternCompatibleWithSlot,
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

  const handleStartDateChange = (newStartDate: string) => {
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

    handleStartDateChange(startDate);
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

  const isScheduleOpenMobile = focusedTopSectionMobile === 'schedule';
  const isBannerOpenMobile = focusedTopSectionMobile === 'banner';

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Multi-Plan Advance Scheduler Bar (Up to 6 Plans / 3 Months Horizon) */}
      <div className="modern-card p-4 sm:p-5 rounded-3xl space-y-3 sm:space-y-4">
        <div
          onClick={() =>
            setFocusedTopSectionMobile((prev) => (prev === 'schedule' ? null : 'schedule'))
          }
          className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 cursor-pointer desk:cursor-default"
        >
          <div className="w-full sm:w-auto flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center flex-wrap gap-2">
                <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                  Advance 15-Day Menu Schedule
                </h1>
                <span
                  className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border ${
                    activeUpcomingPlans.length >= MAX_ADVANCE_PLANS
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                      : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                  }`}
                >
                  {activeUpcomingPlans.length} / {MAX_ADVANCE_PLANS} Active Plans &bull; {MAX_ADVANCE_MONTHS}-Month Horizon
                </span>
                {pendingPlans.length > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectPlanCard(pendingPlans[0]);
                    }}
                    className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 dark:border-amber-700 transition cursor-pointer"
                    title="Jump to plan awaiting approval"
                  >
                    {pendingPlans.length} Pending Approval
                  </button>
                )}
              </div>
            </div>

            <ChevronDown
              className={`w-4 h-4 text-slate-400 desk:hidden flex-shrink-0 mt-1 transition-transform ${
                isScheduleOpenMobile ? 'rotate-180 text-orange-500' : ''
              }`}
            />
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className={`${isScheduleOpenMobile ? 'flex' : 'hidden desk:flex'} flex-wrap items-center gap-2 text-xs w-full sm:w-auto justify-end`}
          >
            {pastPlans.length > 0 && (
              <button
                type="button"
                onClick={() => setShowPastPlans((prev) => !prev)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-100 dark:hover:bg-slate-700 transition"
              >
                {showPastPlans ? 'Hide Completed' : `Show Completed (${pastPlans.length})`}
              </button>
            )}
            <button
              type="button"
              onClick={() => openCreatePlanModal()}
              disabled={activeUpcomingPlans.length >= MAX_ADVANCE_PLANS}
              className="flex items-center space-x-1.5 px-4 py-2 rounded-xl font-bold bg-gradient-to-r from-orange-500 via-amber-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 text-white shadow-md shadow-orange-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition"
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

        {/* Visual 3-Month Horizon Timeline Strip + Scrollable Plan Cards (auto-collapsed on mobile/tablet when out of focus) */}
        <div className={`${isScheduleOpenMobile ? 'block' : 'hidden desk:block'} space-y-4`}>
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
      </div>

      {/* Top Banner: Maker-Checker Approval Status */}
      <div
        className={`p-4 sm:p-5 rounded-3xl transition-all backdrop-blur-md ${
          isApproved
            ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-x border-emerald-200/80 dark:border-emerald-800/70 border-t-2 border-t-emerald-500 border-b-2 border-b-teal-500/50'
            : isPending
            ? 'bg-amber-50/90 dark:bg-amber-950/40 border-x border-amber-200/80 dark:border-amber-800/70 border-t-2 border-t-amber-500 border-b-2 border-b-orange-500/50'
            : isRejected
            ? 'bg-rose-50/90 dark:bg-rose-950/40 border-x border-rose-200/80 dark:border-rose-800/70 border-t-2 border-t-rose-500 border-b-2 border-b-orange-500/50'
            : 'modern-card'
        }`}
      >
        <div className="flex flex-col desk:flex-row justify-between items-start desk:items-center gap-4">
          <div className="w-full desk:w-auto">
            <div
              onClick={() =>
                setFocusedTopSectionMobile((prev) => (prev === 'banner' ? null : 'banner'))
              }
              className="flex items-center justify-between gap-2 cursor-pointer desk:cursor-default"
            >
              <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                <span
                  className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border ${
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
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  {activeMenuPlan.title}
                </h2>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 desk:hidden flex-shrink-0 transition-transform ${
                  isBannerOpenMobile ? 'rotate-180 text-orange-500' : ''
                }`}
              />
            </div>

            <div className={`${isBannerOpenMobile ? 'block' : 'hidden desk:block'}`}>
            <div className="text-xs text-slate-600 dark:text-slate-300 mt-1 flex flex-wrap gap-2 items-center">
              <span>
                Created by: <strong>{activeMenuPlan.createdByName || 'Pending Update'}</strong>
              </span>
              {activeMenuPlan.approvedByName && (
                <span>
                  &bull; Approved by: <strong className="text-emerald-600 dark:text-emerald-400">{displayApprovedByName}</strong>
                </span>
              )}
              {isRejected && activeMenuPlan.rejectionReason && (
                <span className="text-rose-600 dark:text-rose-400 font-semibold">
                  &bull; Rejected: {activeMenuPlan.rejectionReason}
                </span>
              )}
            </div>

            {/* Start Date Selector -> Auto-Calculates 2 Weeks & Fills Menus */}
            <div className="mt-3 flex flex-wrap items-center gap-2.5 text-xs">
              <div className={`flex items-center space-x-2 bg-white/80 dark:bg-slate-900/70 px-3 py-1.5 rounded-xl border ${isApproved && !isSAdmin ? 'border-emerald-300 dark:border-emerald-700 opacity-70' : 'border-slate-200 dark:border-slate-700'}`}>
                <CalendarIcon className="w-3.5 h-3.5 text-orange-500" />
                <label htmlFor="cycle-start-date" className="font-bold text-slate-600 dark:text-slate-300">
                  Start Date:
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
              <span className="text-slate-500 dark:text-slate-400 font-semibold">
                2-Week Span: <strong className="text-slate-800 dark:text-slate-200">{formatDateDDMMYYYY(activeMenuPlan.startDate)}</strong> to{' '}
                <strong className="text-slate-800 dark:text-slate-200">{formatDateDDMMYYYY(activeMenuPlan.endDate)}</strong>
              </span>
              {isApproved && !isSAdmin ? (
                <button
                  type="button"
                  onClick={() => openCreatePlanModal()}
                  disabled={activeUpcomingPlans.length >= MAX_ADVANCE_PLANS}
                  className="flex items-center space-x-1 px-2.5 py-1.5 rounded-xl bg-indigo-100/90 hover:bg-indigo-200 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-300 dark:border-indigo-700 disabled:opacity-50 transition"
                  title="Schedule a new 15-day plan in advance without modifying this approved cycle"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Plan Next Cycle</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleAutoFill}
                  className="flex items-center space-x-1 px-2.5 py-1.5 rounded-xl bg-orange-100/90 hover:bg-orange-200 dark:bg-orange-950/60 dark:hover:bg-orange-900/60 text-orange-700 dark:text-orange-300 font-bold border-y border-orange-200 dark:border-orange-800 border-l-2 border-l-orange-500 border-r-2 border-r-amber-500/60 transition"
                  title="Recalculate 2 weeks from start date and auto-fill menus"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Auto-Fill 2 Weeks</span>
                </button>
              )}
            </div>

            {startDateConflict && (
              <div className="mt-3 p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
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
            </div>
          </div>

          {/* Maker-Checker Action Buttons & Audit Trail */}
          <div className={`${isBannerOpenMobile ? 'flex' : 'hidden desk:flex'} flex-wrap items-center gap-2 text-xs`}>
            {/* Update button: hidden for regular users when menu is approved */}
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
              title="View revision and Maker-Checker approval history"
            >
              <History className="w-4 h-4 text-orange-500" />
              <span>Audit History</span>
            </button>

            {isPending && isSelfCreated && !isSAdmin && (
              <div className="flex items-center space-x-1.5 text-amber-800 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-900/40 px-3 py-2 rounded-xl border border-amber-300">
                <Info className="w-4 h-4 text-amber-600" />
                <span className="font-semibold">
                  Awaiting review from another Center Admin.
                </span>
              </div>
            )}

            {isPending && !isSAdmin && (() => {
              const baseUrl =
                typeof window !== 'undefined'
                  ? window.location.origin
                  : 'https://iskcon-ponda-kitchen-erp.web.app';
              const waMessage = [
                '🙏 *Hare Krishna!*',
                '*15-Day Prasadam Menu — Approval Request*',
                '',
                `🏛️ *Center:* ${currentCenter?.name || 'ISKCON Center'}`,
                `📋 *Menu Plan:* ${activeMenuPlan.title}`,
                `📅 *Cycle:* ${formatDateDDMMYYYY(activeMenuPlan.startDate)} to ${formatDateDDMMYYYY(activeMenuPlan.endDate)}`,
                `👤 *Updated By:* ${currentUser.name}`,
                '⏳ *Status:* Pending Admin Approval',
                '',
                '_Under Maker-Checker policy, another Center Admin must review and approve this menu before it is locked._',
                '',
                '🔗 *Review & Approve Menu:*',
                `${baseUrl}/menu-planner`,
                '',
                '🏠 *Open Kitchen ERP:*',
                `${baseUrl}/`,
              ].join('\n');

              return (
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(waMessage)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center space-x-1.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 transition"
                  title="Send formatted approval request to Center Admins via WhatsApp"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Notify via WhatsApp</span>
                </a>
              );
            })()}

            {isPending && canApproveActiveMenu && (
              <>
                <button
                  onClick={handleApprove}
                  className="flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 rounded-xl font-bold shadow-md shadow-emerald-600/20"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Approve 15-Day Menu</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsRejectModalOpen(true)}
                  className="flex items-center space-x-1.5 border border-rose-300 dark:border-rose-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 px-3.5 py-2 rounded-xl font-bold transition"
                >
                  <X className="w-4 h-4" />
                  <span>Reject</span>
                </button>
              </>
            )}

            {isApproved && (
              <span className="flex items-center space-x-1.5 text-emerald-700 dark:text-emerald-300 font-bold bg-emerald-100 dark:bg-emerald-900/60 px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800">
                <CheckCircle2 className="w-4 h-4" />
                <span>{isLockedForUser ? 'Approved & Locked (Read-Only)' : 'Live & Approved'}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Repetition Validator Alert */}
      {!isApproved && !repetitionCheck.isValid && (
        <div className="bg-rose-50/90 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-4 rounded-2xl text-xs space-y-1.5 text-rose-800 dark:text-rose-300">
          <div className="flex items-center space-x-1.5 font-bold">
            <AlertTriangle className="w-4 h-4 text-rose-600" />
            <span>Repeated Dishes</span>
          </div>
          <ul className="list-disc list-inside space-y-0.5 text-[11px] opacity-90">
            {repetitionCheck.violations.slice(0, 3).map((v, i) => (
              <li key={i}>{v.message}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 15-Day Cycle Grid Selector */}
      <div className="bg-white/90 dark:bg-slate-800/90 backdrop-blur-sm p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-2">
        <div className="flex justify-between items-center text-xs">
          <span className="font-bold text-slate-500 dark:text-slate-400 uppercase">Select Day (1 — 15)</span>
        </div>
        <div className="flex flex-wrap gap-1.5 sm:gap-2">
          {Array.from({ length: 15 }, (_, i) => i + 1).map((dayNum) => {
            const day = activeMenuPlan.days[dayNum];
            const isSelected = selectedDay === dayNum;
            const isEkadashi = day?.isEkadashi;

            return (
              <button
                key={dayNum}
                onClick={() => {
                  setSelectedDay(dayNum);
                  setFocusedTopSectionMobile(null);
                }}
                className={`flex-1 min-w-[52px] sm:min-w-[60px] py-2.5 rounded-xl font-black text-xs transition-all flex flex-col items-center relative ${
                  isSelected
                    ? isEkadashi
                      ? 'bg-gradient-to-tr from-purple-600 to-fuchsia-600 text-white shadow-md shadow-purple-500/30 scale-105 ring-2 ring-purple-300 dark:ring-purple-700'
                      : 'bg-gradient-to-tr from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/25 scale-105'
                    : isEkadashi
                    ? 'bg-purple-50 dark:bg-purple-950/50 text-purple-800 dark:text-purple-200 border border-purple-300 dark:border-purple-700'
                    : 'bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <span className={`text-[10px] font-bold ${isSelected ? 'opacity-95' : 'opacity-75'}`}>D{dayNum}</span>
                {day?.date && (
                  <span className={`text-[9px] font-semibold leading-tight mt-0.5 ${isSelected ? 'opacity-95' : 'opacity-70'}`}>
                    {formatDateDDMMYYYY(day.date).slice(0, 5)}
                  </span>
                )}
                {isEkadashi && (
                  <span
                    className={`text-[8px] font-black uppercase mt-0.5 px-1 rounded ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'text-purple-700 dark:text-purple-300'
                    }`}
                  >
                    Ekadashi
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Day Detail & Full Day Menu Editor */}
      <div className="bg-white/90 dark:bg-slate-800/90 backdrop-blur-sm p-6 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-6">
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

                  {/* Meal Slot Action Buttons: Add Dish & Apply Pattern */}
                  {!isLockedForUser && (
                  <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60 space-y-2">
                    <button
                      onClick={() => {
                        setAddDishModalMeal(mealKey);
                        setDishModalTab('recipes');
                        setDishSearch('');
                      }}
                      className="w-full py-2 px-3 bg-white dark:bg-slate-800 hover:bg-orange-50 dark:hover:bg-orange-950/40 text-orange-600 dark:text-orange-400 border border-dashed border-orange-300 dark:border-orange-800 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 shadow-sm"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Dish to General {title}</span>
                    </button>

                    {patterns.length > 0 && (
                      <button
                        onClick={() => {
                          setAddDishModalMeal(mealKey);
                          setDishModalTab('patterns');
                          setDishSearch('');
                        }}
                        className="w-full py-1.5 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-300 rounded-xl text-[11px] font-semibold transition flex items-center justify-center space-x-1"
                      >
                        <Layers className="w-3 h-3 text-purple-500" />
                        <span>Apply Menu Pattern</span>
                      </button>
                    )}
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
        <ModalShell
          title={
            <div className="flex flex-wrap items-center gap-2">
              <span>
                Add Menus: Day {selectedDay} — {getMealSlotTitle(addDishModalMeal)}
              </span>
              {activeDay.isEkadashi && (
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-300 border border-purple-300">
                  ✨ Ekadashi Day
                </span>
              )}
              {modalMealProgramSummary?.hasSpecialProgram && (
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-purple-600 text-white">
                  Special Program Only
                </span>
              )}
            </div>
          }
          subtitle={
            modalMealProgramSummary?.hasSpecialProgram
              ? 'Special Program on this weekday: choose Special category menus or Special meal patterns.'
              : 'Choose individual menus or load a pre-set meal pattern into this slot.'
          }
          onClose={() => setAddDishModalMeal(null)}
          maxWidthClass="max-w-2xl"
          footer={
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setAddDishModalMeal(null)}
                className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition"
              >
                Done
              </button>
            </div>
          }
        >

            {/* Modal Tabs: Recipes vs Patterns */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
                <button
                  onClick={() => setDishModalTab('recipes')}
                  className={`px-3 py-1.5 rounded-lg transition ${
                    dishModalTab === 'recipes'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Individual Menus ({filteredModalRecipes.length})
                </button>
                <button
                  onClick={() => setDishModalTab('patterns')}
                  className={`px-3 py-1.5 rounded-lg transition ${
                    dishModalTab === 'patterns'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Meal Patterns ({patterns.length})
                </button>
              </div>

              {dishModalTab === 'recipes' && (
                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search dish name..."
                    value={dishSearch}
                    onChange={(e) => setDishSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              )}
            </div>

            {/* Occasion Filter Chips & Stock-First Sort (only for recipes tab) */}
            {dishModalTab === 'recipes' && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'Ashram', 'Normal', 'Ekadashi', 'Fasting'] as const).map((occ) => (
                    <button
                      key={occ}
                      onClick={() => setDishOccasionFilter(occ)}
                      className={`px-2.5 py-1 rounded-lg font-bold text-xs transition ${
                        dishOccasionFilter === occ
                          ? 'bg-orange-500 text-white shadow-sm'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                      }`}
                    >
                      {occ === 'all' ? 'All Occasions' : occ === 'Ashram' ? '🕉️ Ashram Specials' : occ}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setSmartStockSort((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg font-bold text-[11px] inline-flex items-center gap-1 border transition ${
                    smartStockSort
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                  }`}
                  title="Prioritize menus using available / Use-First grocery stock without repeating recent dishes"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{smartStockSort ? 'Stock + Variety Sort: ON' : 'Default Order'}</span>
                </button>
              </div>
            )}

            {/* List Body */}
            <div className="space-y-2">
              {dishModalTab === 'recipes' ? (
                rankedModalRecipes.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 text-xs">
                    {modalMealProgramSummary?.hasSpecialProgram
                      ? 'No Special category menus found. Add Special menus in the Menu Patterns tab first.'
                      : 'No menus found matching your search.'}
                  </div>
                ) : (
                  rankedModalRecipes.map(({ recipe: r, stockScore, variety }) => {
                    const isAlreadyAdded = (activeDay[addDishModalMeal]?.recipeIds || []).includes(r.id);
                    const isGrainOnEkadashi = activeDay.isEkadashi && r.occasion === 'Normal';
                    const coveragePct = Math.round(stockScore.coverageRatio * 100);

                    return (
                      <div
                        key={r.id}
                        className="bg-slate-50 dark:bg-slate-800/80 p-3 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between hover:bg-white dark:hover:bg-slate-800 transition"
                      >
                        <div className="min-w-0 flex-1 mr-3">
                          <div className="flex items-center flex-wrap gap-1.5">
                            <span className="font-extrabold text-slate-900 dark:text-white text-xs truncate">
                              {r.name}
                            </span>
                            {(r.type === 'Ashram' || r.isAshramSpecific) && (
                              <span className="text-[9px] font-black uppercase bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-200 px-1.5 py-0.2 rounded border border-amber-300 dark:border-amber-800">
                                🕉️ Ashram
                              </span>
                            )}
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                                r.occasion === 'Ekadashi'
                                  ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                                  : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {r.occasion}
                            </span>

                            {stockScore.totalIngredients > 0 && (
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                  stockScore.isFullyInStock
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                                    : coveragePct >= 50
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                                    : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                                }`}
                                title={`Covers ₹${stockScore.coveredCost} from existing stock; approx ₹${stockScore.missingCost} extra needed`}
                              >
                                {stockScore.isFullyInStock
                                  ? `100% In Stock${stockScore.coveredCost > 0 ? ` (₹${stockScore.coveredCost})` : ''}`
                                  : `${coveragePct}% Stock (${stockScore.missingCount} to buy)`}
                              </span>
                            )}

                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                variety.tone === 'fresh'
                                  ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
                                  : variety.tone === 'ok'
                                  ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                                  : variety.tone === 'cooldown'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                                  : 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                              }`}
                            >
                              {variety.label}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-1 flex items-center flex-wrap gap-x-2 gap-y-0.5">
                            <span>{r.type} &bull; {r.mealType}</span>
                            <span>&bull;</span>
                            <span>{r.ingredients.length} ingredients</span>
                            {stockScore.priorityMatches.length > 0 && (
                              <span className="text-orange-600 dark:text-orange-400 font-bold inline-flex items-center gap-0.5">
                                <Flame className="w-2.5 h-2.5" />
                                Uses Use-First: {stockScore.priorityMatches.slice(0, 2).join(', ')}
                                {stockScore.priorityMatches.length > 2
                                  ? ` +${stockScore.priorityMatches.length - 2}`
                                  : ''}
                              </span>
                            )}
                            {stockScore.priorityMatches.length === 0 && stockScore.surplusMatches.length > 0 && (
                              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                Uses surplus: {stockScore.surplusMatches.slice(0, 2).join(', ')}
                              </span>
                            )}
                            {isGrainOnEkadashi && (
                              <span className="text-rose-600 dark:text-rose-400 font-bold">
                                ⚠️ Non-Ekadashi Grain
                              </span>
                            )}
                          </div>
                        </div>

                        {isAlreadyAdded ? (
                          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center space-x-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Added</span>
                          </span>
                        ) : (
                          <button
                            onClick={() => handleAddRecipeToMeal(addDishModalMeal, r.id)}
                            className="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-sm transition flex items-center space-x-1"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add</span>
                          </button>
                        )}
                      </div>
                    );
                  })
                )
              ) : patterns.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  No meal patterns configured yet. Create patterns in the Menu Patterns tab.
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-1.5 text-xs pb-1">
                    {(['All', 'Light', 'Medium', 'Heavy'] as const).map((level) => (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setPatternIntensityFilter(level)}
                        className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition ${
                          patternIntensityFilter === level
                            ? 'bg-purple-600 text-white shadow-sm'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                        }`}
                      >
                        {level === 'All' ? 'All Categories' : level}
                      </button>
                    ))}
                  </div>

                  {rankedModalPatterns.length === 0 ? (
                    <div className="py-10 text-center text-slate-400 text-xs">
                      No {patternIntensityFilter} patterns found.
                    </div>
                  ) : (
                    rankedModalPatterns.map(({ pattern: pat, intensity, isMealMatch, isEkadashiValid, worstVariety, stockScore }) => {
                      const covPct = Math.round(stockScore.coverageRatio * 100);
                      return (
                        <div
                          key={pat.id}
                          className="bg-slate-50 dark:bg-slate-800/80 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1 mr-2">
                            <div className="flex items-center flex-wrap gap-1.5">
                              <span className="font-extrabold text-slate-900 dark:text-white text-xs">
                                {pat.name}
                              </span>
                              <span
                                className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded border ${PATTERN_INTENSITY_BADGE[intensity]}`}
                              >
                                {intensity}
                              </span>
                              {!isMealMatch && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                  {pat.mealType}
                                </span>
                              )}
                              {stockScore.totalIngredients > 0 && (
                                <span
                                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                    stockScore.isFullyInStock
                                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                                      : covPct >= 50
                                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                                      : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  {stockScore.isFullyInStock ? '100% In Stock' : `${covPct}% Stock`}
                                </span>
                              )}
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                  !isEkadashiValid
                                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                                    : worstVariety.tone === 'fresh'
                                    ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
                                    : worstVariety.tone === 'ok'
                                    ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                                    : worstVariety.tone === 'cooldown'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                                    : 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                                }`}
                              >
                                {!isEkadashiValid ? '⚠️ Non-Ekadashi' : worstVariety.label}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {pat.recipeIds.map((rId) => {
                                const r = recipeMap.get(rId);
                                return (
                                  <span
                                    key={rId}
                                    className="text-[9px] bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-1.5 py-0.5 rounded"
                                  >
                                    {r?.name || 'Dish'}
                                  </span>
                                );
                              })}
                            </div>
                          </div>

                          <button
                            onClick={() => handleApplyPatternToMeal(addDishModalMeal, pat)}
                            className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold shadow-sm transition flex-shrink-0"
                          >
                            Apply Pattern
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
        </ModalShell>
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
        <ModalShell
          asForm
          onSubmit={handleApplyPatternSchedule}
          onClose={() => setIsPatternScheduleOpen(false)}
          maxWidthClass="max-w-lg"
          title="Schedule Patterns by Category"
          subtitle="Auto-picks matching patterns using Ekadashi, non-repetition, and stock rules."
          footer={
            <div className="flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setIsPatternScheduleOpen(false)}
                className="px-4 py-2.5 rounded-xl font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl font-bold bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white shadow-md shadow-purple-600/20 flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Pick &amp; Apply by Rules</span>
              </button>
            </div>
          }
        >
          <div className="space-y-4 text-xs">

            {/* Day Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  1. Select Day(s) ({scheduleDays.length} selected)
                </span>
                <div className="flex items-center gap-1.5 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setScheduleDays([selectedDay])}
                    className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                  >
                    Day {selectedDay} Only
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleDays(Array.from({ length: 15 }, (_, i) => i + 1))}
                    className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                  >
                    All 15 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleDays([])}
                    className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-rose-600"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {Array.from({ length: 15 }, (_, i) => i + 1).map((d) => {
                  const dayObj = activeMenuPlan.days?.[d];
                  const isSel = scheduleDays.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleScheduleDay(d)}
                      className={`py-1.5 rounded-xl font-bold border transition flex items-center justify-center gap-1 ${
                        isSel
                          ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-purple-300'
                      }`}
                    >
                      <span>D{d}</span>
                      {dayObj?.isEkadashi && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${isSel ? 'bg-amber-300' : 'bg-purple-500'}`}
                          title="Ekadashi"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Meal & Category Configuration */}
            <div className="space-y-2">
              <span className="font-bold text-slate-700 dark:text-slate-200 block">
                2. Choose Meal(s) &amp; Pattern Category
              </span>
              <div className="space-y-2">
                {(
                  [
                    { key: 'breakfast', label: 'Breakfast' },
                    { key: 'lunch', label: 'Lunch' },
                    { key: 'dinner', label: 'Dinner' },
                  ] as const
                ).map(({ key, label }) => {
                  const cfg = scheduleMealConfig[key];
                  const anySpecialOnMeal = scheduleDays.some((d) => {
                    const day = activeMenuPlan.days[d];
                    return Boolean(day && getProgramSummaryByMealForDate(programs, day.date)[key].hasSpecialProgram);
                  });
                  const matchCount = patterns.filter(
                    (p) =>
                      isPatternCompatibleWithSlot(p.mealType, key) &&
                      (p.intensity || 'Medium') === cfg.intensity &&
                      (p.menuCategory || 'General') === (anySpecialOnMeal ? 'Special' : 'General')
                  ).length;

                  return (
                    <div
                      key={key}
                      className={`p-2.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition ${
                        cfg.enabled
                          ? 'bg-purple-50/60 dark:bg-purple-950/30 border-purple-300 dark:border-purple-800'
                          : 'bg-slate-50/80 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/70 opacity-75'
                      }`}
                    >
                      <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800 dark:text-slate-100">
                        <input
                          type="checkbox"
                          checked={cfg.enabled}
                          onChange={(e) =>
                            setScheduleMealConfig((prev) => ({
                              ...prev,
                              [key]: { ...prev[key], enabled: e.target.checked },
                            }))
                          }
                          className="rounded text-purple-600 focus:ring-purple-500"
                        />
                        <span>{label}</span>
                        {cfg.enabled && (
                          <span
                            className={`text-[10px] font-semibold ${
                              matchCount > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            ({matchCount} {cfg.intensity})
                          </span>
                        )}
                      </label>

                      <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 w-full sm:w-48">
                        {(['Light', 'Medium', 'Heavy'] as const).map((level) => (
                          <button
                            key={level}
                            type="button"
                            onClick={() =>
                              setScheduleMealConfig((prev) => ({
                                ...prev,
                                [key]: { enabled: true, intensity: level },
                              }))
                            }
                            className={`py-1 rounded-lg font-bold text-[11px] transition ${
                              cfg.enabled && cfg.intensity === level
                                ? 'bg-purple-600 text-white shadow-sm'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            {level}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </ModalShell>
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
