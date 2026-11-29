import { FifteenDayMenuPlan, DayMenuSchedule } from '../types/menu';
import { Recipe } from '../types/recipe';
import { IngredientStockItem } from '../types/stock';
import { CenterLocation } from '../types/vaishnavaCalendar';
import { getVaishnavaOccasionForDate, isEkadashiOrFastingDate } from './vaishnavaCalendar';
import {
  buildAvailableVirtualStock,
  deductRecipeFromVirtualStock,
  evaluateRecipeVariety,
  getDaySlotRecipeSet,
  scoreRecipeAgainstStock,
} from './stockMenuOptimizer';

export interface AutoFillMenuOptions {
  stockItems?: IngredientStockItem[];
  allPlans?: FifteenDayMenuPlan[];
  previousCyclePlan?: FifteenDayMenuPlan;
}

/**
 * 15-Day Menu Rotation Engine
 * Accurately determines which day of the 15-day cycle applies to any calendar date.
 */
export function calculateCycleDay(targetDate: Date, cycleStartDate: Date, totalDays = 15): number {
  // Normalize both dates to midnight UTC to prevent daylight saving / timezone drift
  const target = new Date(Date.UTC(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate()));
  const start = new Date(Date.UTC(cycleStartDate.getFullYear(), cycleStartDate.getMonth(), cycleStartDate.getDate()));

  const diffTime = target.getTime() - start.getTime();
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  // Handle positive and negative day offsets correctly
  const mod = ((diffDays % totalDays) + totalDays) % totalDays;
  return mod + 1; // 1-indexed (Day 1 through Day 15)
}

/**
 * Generates an array of consecutive dates between startDate and endDate (inclusive).
 */
export function getDateRange(startDate: Date, endDate: Date): Date[] {
  const dates: Date[] = [];
  const current = new Date(startDate);

  while (current <= endDate) {
    dates.push(new Date(current));
    current.setDate(current.getDate() + 1);
  }

  return dates;
}

/**
 * Format date to YYYY-MM-DD (local calendar components)
 */
export function formatDateISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Adds offsetDays to a YYYY-MM-DD string using UTC calendar arithmetic
 * so DST or timezone transitions can never shift or skip a day.
 */
export function addDaysISO(startDateStr: string, offsetDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((startDateStr || '').trim());
  const baseUtc = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + offsetDays))
    : (() => {
        const now = new Date();
        return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays));
      })();

  const year = baseUtc.getUTCFullYear();
  const month = String(baseUtc.getUTCMonth() + 1).padStart(2, '0');
  const day = String(baseUtc.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Automatically applies a weekly (7-day) rotation schedule for Brahmacari Ashram meals across 15 days.
 * If number of dishes is less, it rotates them smoothly: Day 1-7 repeat on Day 8-14, with Day 15 continuing,
 * while automatically mapping Ekadashi-specific recipes onto Ekadashi fasting days.
 */
export function generateAshramWeeklyRotation(
  ashramRecipes: Array<Recipe | { id: string; occasion: string; mealType: string }>,
  isEkadashiDays: Record<number, boolean>,
  stockItems?: IngredientStockItem[]
): Record<number, { breakfastRecipeIds: string[]; lunchRecipeIds: string[] }> {
  const result: Record<number, { breakfastRecipeIds: string[]; lunchRecipeIds: string[] }> = {};

  const hasFullRecipes =
    Boolean(stockItems && stockItems.length > 0) &&
    ashramRecipes.some((r) => 'ingredients' in r && Array.isArray(r.ingredients));

  const sortByStock = <T extends Recipe | { id: string; occasion: string; mealType: string }>(
    list: T[],
    headcount: number
  ): T[] => {
    if (!hasFullRecipes || !stockItems) return list;
    const stockMap = new Map(stockItems.map((s) => [s.id, s]));
    const virtualStock = new Map(stockItems.map((s) => [s.id, Math.max(0, Number(s.currentStock) || 0)]));
    return [...list].sort((a, b) => {
      const sa = 'ingredients' in a ? scoreRecipeAgainstStock(a as Recipe, headcount, virtualStock, stockMap).compositeScore : 0;
      const sb = 'ingredients' in b ? scoreRecipeAgainstStock(b as Recipe, headcount, virtualStock, stockMap).compositeScore : 0;
      return sb - sa;
    });
  };

  // Separate Normal vs Ekadashi Ashram recipes (prioritizing stocked items first when available)
  const normalBreakfast = sortByStock(
    ashramRecipes.filter(
      (r) => r.occasion === 'Normal' && (r.mealType === 'Breakfast' || r.mealType === 'Ashram Breakfast')
    ),
    20
  );
  const normalLunch = sortByStock(
    ashramRecipes.filter(
      (r) => r.occasion === 'Normal' && (r.mealType === 'Lunch' || r.mealType === 'Ashram Lunch' || r.mealType === 'Dinner')
    ),
    20
  );
  const ekadashiBreakfast = sortByStock(
    ashramRecipes.filter(
      (r) => r.occasion === 'Ekadashi' && (r.mealType === 'Breakfast' || r.mealType === 'Ashram Breakfast' || r.mealType === 'Dinner')
    ),
    20
  );
  const ekadashiLunch = sortByStock(
    ashramRecipes.filter(
      (r) => r.occasion === 'Ekadashi' && (r.mealType === 'Lunch' || r.mealType === 'Ashram Lunch')
    ),
    20
  );

  let normalBfIndex = 0;
  let normalLunchIndex = 0;
  let ekaBfIndex = 0;
  let ekaLunchIndex = 0;

  for (let d = 1; d <= 15; d++) {
    const isEkadashi = !!isEkadashiDays[d];

    if (isEkadashi) {
      const bId = ekadashiBreakfast.length > 0
        ? ekadashiBreakfast[ekaBfIndex % ekadashiBreakfast.length].id
        : ashramRecipes.find((r) => r.occasion === 'Ekadashi')?.id;
      const lId = ekadashiLunch.length > 0
        ? ekadashiLunch[ekaLunchIndex % ekadashiLunch.length].id
        : ashramRecipes.find((r) => r.occasion === 'Ekadashi')?.id;

      result[d] = {
        breakfastRecipeIds: bId ? [bId] : [],
        lunchRecipeIds: lId ? [lId] : [],
      };
      ekaBfIndex++;
      ekaLunchIndex++;
    } else {
      // Rotate on weekly cycle (7 days)
      const dayCycle = (d - 1) % 7; // 0 to 6
      const bRecipe = normalBreakfast.length > 0
        ? normalBreakfast[dayCycle % normalBreakfast.length]
        : null;
      const lRecipe = normalLunch.length > 0
        ? normalLunch[dayCycle % normalLunch.length]
        : null;

      result[d] = {
        breakfastRecipeIds: bRecipe ? [bRecipe.id] : [],
        lunchRecipeIds: lRecipe ? [lRecipe.id] : [],
      };
      normalBfIndex++;
      normalLunchIndex++;
    }
  }

  return result;
}

/**
 * Creates a clean, empty 15-Day Menu Plan structure starting from today's date
 * for a center when no existing plan is stored in Firestore yet.
 */
export function createEmpty15DayMenu(centerId: string, location?: CenterLocation): FifteenDayMenuPlan {
  const days: Record<number, DayMenuSchedule> = {};
  const startDate = formatDateISO(new Date());

  for (let i = 0; i < 15; i++) {
    const dayNum = i + 1;
    const dateStr = addDaysISO(startDate, i);
    const occasion = getVaishnavaOccasionForDate(dateStr, location);
    const isEkadashi = occasion?.type === 'Ekadashi';
    const isFasting = isEkadashiOrFastingDate(dateStr, location);

    days[dayNum] = {
      dayNumber: dayNum,
      date: dateStr,
      isEkadashi,
      isFasting,
      occasionTitle: occasion?.name,
      breakfast: { recipeIds: [], headcount: 0 },
      lunch: { recipeIds: [], headcount: 0 },
      dinner: { recipeIds: [], headcount: 0 },
      brahmacariBreakfast: { recipeIds: [], headcount: 0 },
      brahmacariLunch: { recipeIds: [], headcount: 0 },
    };
  }

  const endDate = days[15].date;
  const now = new Date().toISOString();

  return {
    id: `plan_${centerId}_cycle_1`,
    centerId,
    title: '15-Day Vaishnava Kitchen Cycle',
    startDate,
    endDate,
    status: 'draft',
    days,
    createdBy: '',
    createdByName: '',
    createdByRole: 'user',
    createdAt: now,
    updatedAt: now,
  };
}

function pickBestRecipeForAutoFill(params: {
  candidates: Recipe[];
  fallbackPool?: Recipe[];
  preferredMealType?: Recipe['mealType'];
  dayNumber: number;
  headcount: number;
  sameDayIds: Set<string>;
  prevDayIds: Set<string>;
  prevCycleTailIds: Set<string>;
  cycleUsage: Map<string, number[]>;
  virtualStock: Map<string, number>;
  stockMap: Map<string, IngredientStockItem>;
  hasStockData: boolean;
  nowMs: number;
}): Recipe | null {
  const {
    candidates,
    fallbackPool,
    preferredMealType,
    dayNumber,
    headcount,
    sameDayIds,
    prevDayIds,
    prevCycleTailIds,
    cycleUsage,
    virtualStock,
    stockMap,
    hasStockData,
    nowMs,
  } = params;

  const rankPool = (pool: Recipe[]) => {
    const scored = pool.map((recipe, idx) => {
      const variety = evaluateRecipeVariety({
        recipeId: recipe.id,
        dayNumber,
        isAshramSlot: false,
        sameDayIds,
        prevDayIds,
        prevCycleTailIds,
        usedDaysInCycle: cycleUsage.get(recipe.id) || [],
        poolSize: pool.length,
      });

      const stockScore = hasStockData
        ? scoreRecipeAgainstStock(recipe, headcount, virtualStock, stockMap, nowMs).compositeScore
        : 0;

      const isPreferredMeal = preferredMealType && recipe.mealType === preferredMealType ? 1 : 0;

      return { recipe, variety, stockScore, isPreferredMeal, idx };
    });

    scored.sort((a, b) => {
      // Hard variety tier priority: never pick same-day/consecutive-day if any valid dish exists
      if (a.variety.tier !== b.variety.tier) {
        return a.variety.tier - b.variety.tier;
      }

      // Prefer native mealType when stock/variety match (keeps lunch dishes out of breakfast)
      if (a.isPreferredMeal !== b.isPreferredMeal) {
        return b.isPreferredMeal - a.isPreferredMeal;
      }

      // Maximize existing / Use-First / surplus grocery stock consumption
      if (hasStockData && Math.abs(b.stockScore - a.stockScore) > 0.01) {
        return b.stockScore - a.stockScore;
      }

      // Rotate tie-breakers across days so zero-stock or equal-score dishes still vary evenly
      const aRot = (a.idx - (dayNumber - 1) + pool.length * 15) % pool.length;
      const bRot = (b.idx - (dayNumber - 1) + pool.length * 15) % pool.length;
      return aRot - bRot;
    });

    return scored;
  };

  let ranked = candidates.length > 0 ? rankPool(candidates) : [];
  if (
    (ranked.length === 0 || ranked[0].variety.tier === 3) &&
    fallbackPool &&
    fallbackPool.length > candidates.length
  ) {
    const fallbackRanked = rankPool(fallbackPool);
    if (fallbackRanked.length > 0 && (ranked.length === 0 || fallbackRanked[0].variety.tier < ranked[0].variety.tier)) {
      ranked = fallbackRanked;
    }
  }

  if (ranked.length === 0) return null;

  const winner = ranked[0].recipe;
  sameDayIds.add(winner.id);
  const used = cycleUsage.get(winner.id) || [];
  cycleUsage.set(winner.id, [...used, dayNumber]);

  if (hasStockData) {
    deductRecipeFromVirtualStock(winner, headcount, virtualStock, stockMap);
  }

  return winner;
}

/**
 * Given a startDate (YYYY-MM-DD) and available recipes, calculates all 15 days (2-week cycle),
 * detects Ekadashi / Vaishnava fasting dates automatically, and auto-fills non-repeating
 * Breakfast, Lunch, Dinner, and Brahmacari Ashram weekly-rotated meals.
 * When `options.stockItems` is supplied, maximizes usage of existing / Use-First / surplus
 * grocery stock (virtually deducting Day 1 → Day 15) while preserving strict non-repetition.
 */
export function generateFull15DayMenuFromStartDate(
  startDateStr: string,
  recipes: Recipe[],
  existingPlan: FifteenDayMenuPlan,
  location?: CenterLocation,
  options?: AutoFillMenuOptions
): FifteenDayMenuPlan {
  const normalizedStart = addDaysISO(startDateStr, 0);
  const endDate = addDaysISO(normalizedStart, 14);

  const ashramRecipes = recipes.filter((r) => r.type === 'Ashram' || r.isAshramSpecific);
  const generalRecipes = recipes.filter((r) => r.type !== 'Ashram' && !r.isAshramSpecific);
  const pool = generalRecipes.length > 0 ? generalRecipes : recipes;

  const ekadashiPool = pool.filter((r) => r.occasion === 'Ekadashi' || r.occasion === 'Fasting');
  const normalPool = pool.filter((r) => r.occasion !== 'Ekadashi' && r.occasion !== 'Fasting');

  const normalBf = normalPool.filter((r) => r.mealType === 'Breakfast');
  const normalLunch = normalPool.filter((r) => r.mealType === 'Lunch' || r.mealType === 'Special Feast');
  const normalDinner = normalPool.filter((r) => r.mealType === 'Dinner' || r.mealType === 'High Tea / Snacks');

  const ekaBf = ekadashiPool.filter((r) => r.mealType === 'Breakfast' || r.mealType === 'Lunch');
  const ekaLunch = ekadashiPool.filter((r) => r.mealType === 'Lunch' || r.mealType === 'Special Feast');
  const ekaDinner = ekadashiPool.filter((r) => r.mealType === 'Dinner' || r.mealType === 'Breakfast');

  const stockItems = options?.stockItems || [];
  const hasStockData = stockItems.length > 0;
  const stockMap = new Map(stockItems.map((s) => [s.id, s]));
  const recipeMap = new Map(recipes.map((r) => [r.id, r]));

  const virtualStock = hasStockData
    ? buildAvailableVirtualStock({
        stockItems,
        recipeMap,
        allPlans: options?.allPlans,
        excludePlanId: existingPlan.id,
        targetEndDate: endDate,
      })
    : new Map<string, number>();

  const days: Record<number, DayMenuSchedule> = {};
  const isEkadashiMap: Record<number, boolean> = {};

  for (let i = 0; i < 15; i++) {
    const dayNum = i + 1;
    const dateStr = addDaysISO(normalizedStart, i);
    const occasion = getVaishnavaOccasionForDate(dateStr, location);
    const isEkadashi = occasion?.type === 'Ekadashi';
    const isFasting = isEkadashiOrFastingDate(dateStr, location);
    isEkadashiMap[dayNum] = isEkadashi || isFasting;
  }

  const ashramRotation = generateAshramWeeklyRotation(ashramRecipes, isEkadashiMap, stockItems);

  // Deduct Ashram meals from virtualStock first if stocked so General slots adapt accurately
  if (hasStockData) {
    for (let d = 1; d <= 15; d++) {
      const existingDay = existingPlan.days[d];
      const bfHeadcount = existingDay?.brahmacariBreakfast?.headcount ?? 20;
      const lunchHeadcount = existingDay?.brahmacariLunch?.headcount ?? 20;
      (ashramRotation[d]?.breakfastRecipeIds || []).forEach((id) => {
        const r = recipeMap.get(id);
        if (r) deductRecipeFromVirtualStock(r, bfHeadcount, virtualStock, stockMap);
      });
      (ashramRotation[d]?.lunchRecipeIds || []).forEach((id) => {
        const r = recipeMap.get(id);
        if (r) deductRecipeFromVirtualStock(r, lunchHeadcount, virtualStock, stockMap);
      });
    }
  }

  const cycleUsage = new Map<string, number[]>();
  const prevCycleDay15Ids = getDaySlotRecipeSet(options?.previousCyclePlan?.days?.[15], false);
  const prevCycleTailIds = new Set<string>();
  if (options?.previousCyclePlan) {
    [13, 14, 15].forEach((d) => {
      getDaySlotRecipeSet(options.previousCyclePlan?.days?.[d], false).forEach((id) =>
        prevCycleTailIds.add(id)
      );
    });
  }

  const nowMs = Date.now();

  for (let i = 0; i < 15; i++) {
    const dayNum = i + 1;
    const dateStr = addDaysISO(normalizedStart, i);
    const occasion = getVaishnavaOccasionForDate(dateStr, location);
    const isEkadashi = occasion?.type === 'Ekadashi';
    const isFasting = isEkadashiOrFastingDate(dateStr, location);
    const existingDay = existingPlan.days[dayNum];

    const bfHeadcount = existingDay?.breakfast?.headcount || 100;
    const lunchHeadcount = existingDay?.lunch?.headcount || 150;
    const dinnerHeadcount = existingDay?.dinner?.headcount || 110;

    const sameDayIds = new Set<string>();
    const prevDayIds =
      dayNum === 1 ? prevCycleDay15Ids : getDaySlotRecipeSet(days[dayNum - 1], false);

    const bfCandidates =
      isEkadashi || isFasting
        ? ekaBf.length > 0
          ? ekaBf
          : ekadashiPool
        : normalBf.length > 0
        ? normalBf
        : normalPool;
    const lunchCandidates =
      isEkadashi || isFasting
        ? ekaLunch.length > 0
          ? ekaLunch
          : ekadashiPool
        : normalLunch.length > 0
        ? normalLunch
        : normalPool;
    const dinnerCandidates =
      isEkadashi || isFasting
        ? ekaDinner.length > 0
          ? ekaDinner
          : ekadashiPool
        : normalDinner.length > 0
        ? normalDinner
        : normalPool;

    const activeOccasionPool = isEkadashi || isFasting ? ekadashiPool : normalPool;

    const pickedBf = pickBestRecipeForAutoFill({
      candidates: bfCandidates,
      fallbackPool: activeOccasionPool,
      preferredMealType: 'Breakfast',
      dayNumber: dayNum,
      headcount: bfHeadcount,
      sameDayIds,
      prevDayIds,
      prevCycleTailIds,
      cycleUsage,
      virtualStock,
      stockMap,
      hasStockData,
      nowMs,
    });
    const pickedLunch = pickBestRecipeForAutoFill({
      candidates: lunchCandidates,
      fallbackPool: activeOccasionPool,
      preferredMealType: 'Lunch',
      dayNumber: dayNum,
      headcount: lunchHeadcount,
      sameDayIds,
      prevDayIds,
      prevCycleTailIds,
      cycleUsage,
      virtualStock,
      stockMap,
      hasStockData,
      nowMs,
    });
    const pickedDinner = pickBestRecipeForAutoFill({
      candidates: dinnerCandidates,
      fallbackPool: activeOccasionPool,
      preferredMealType: 'Dinner',
      dayNumber: dayNum,
      headcount: dinnerHeadcount,
      sameDayIds,
      prevDayIds,
      prevCycleTailIds,
      cycleUsage,
      virtualStock,
      stockMap,
      hasStockData,
      nowMs,
    });

    days[dayNum] = {
      dayNumber: dayNum,
      date: dateStr,
      isEkadashi,
      isFasting,
      occasionTitle: occasion?.name,
      breakfast: {
        recipeIds: pickedBf ? [pickedBf.id] : [],
        headcount: bfHeadcount,
      },
      lunch: {
        recipeIds: pickedLunch ? [pickedLunch.id] : [],
        headcount: lunchHeadcount,
      },
      dinner: {
        recipeIds: pickedDinner ? [pickedDinner.id] : [],
        headcount: dinnerHeadcount,
      },
      brahmacariBreakfast: {
        recipeIds: ashramRotation[dayNum]?.breakfastRecipeIds || [],
        headcount: existingDay?.brahmacariBreakfast?.headcount ?? 20,
      },
      brahmacariLunch: {
        recipeIds: ashramRotation[dayNum]?.lunchRecipeIds || [],
        headcount: existingDay?.brahmacariLunch?.headcount ?? 20,
      },
    };
  }

  return {
    ...existingPlan,
    startDate: normalizedStart,
    endDate,
    days,
    updatedAt: new Date().toISOString(),
  };
}
