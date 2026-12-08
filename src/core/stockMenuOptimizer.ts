import { FifteenDayMenuPlan, MealSlotKey } from '../types/menu';
import { MenuPattern, PatternIntensity, Recipe } from '../types/recipe';
import { IngredientStockItem } from '../types/stock';
import { Program, getProgramSummaryByMealForDate, getProgramSummaryForDateAndMeal } from '../types/program';
import { DEFAULT_MEAL_HEADCOUNTS } from '../config/constants';
import { convertToBaseUnit, roundKitchenQuantity } from './unitConverter';
import { getEffectiveServingsPerYield, getRecipeScaleMultiplier } from './patternScaler';

export interface RecipeStockScore {
  recipeId: string;
  coverageRatio: number; // 0 to 1
  coveredCost: number;
  missingCost: number;
  coveredCount: number;
  missingCount: number;
  totalIngredients: number;
  isFullyInStock: boolean;
  priorityMatches: string[];
  surplusMatches: string[];
  compositeScore: number;
}

export interface RecipeVarietyStatus {
  /**
   * 0 = Ideal (unused so far in cycle & not in previous cycle tail)
   * 1 = Valid with spacing (small recipe pool repeat with >= minGapDays gap)
   * 2 = Cooldown warning (within minGapDays, prev cycle tail, or ashram < weekly interval)
   * 3 = Hard violation (same-day or consecutive-day repeat)
   */
  tier: 0 | 1 | 2 | 3;
  tone: 'fresh' | 'ok' | 'cooldown' | 'blocked';
  label: string;
  usedDays: number[];
}

export interface RankedRecipeSuggestion {
  recipe: Recipe;
  stockScore: RecipeStockScore;
  variety: RecipeVarietyStatus;
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Computes normalized base-unit ingredient quantities needed for a recipe at a given headcount.
 */
export function computeScaledRecipeDemand(
  recipe: Recipe,
  headcount: number,
  stockMap: Map<string, IngredientStockItem>
): Map<string, number> {
  const demand = new Map<string, number>();
  if (!recipe || recipe.baseYield <= 0 || recipe.ingredients.length === 0) {
    return demand;
  }

  const fallbackPortions = getEffectiveServingsPerYield(recipe) || recipe.baseYield;
  const effectiveHeadcount = headcount > 0 ? headcount : fallbackPortions;
  const scaleMultiplier = getRecipeScaleMultiplier(recipe, effectiveHeadcount);
  if (scaleMultiplier <= 0) return demand;

  for (const item of recipe.ingredients) {
    const stockItem = stockMap.get(item.ingredientId);
    const measure = stockItem?.measureIndex || item.unit;
    const normalizedQty = stockItem
      ? convertToBaseUnit(item.quantity, item.unit, stockItem.measureIndex)
      : item.quantity;
    const wastage = 1 + (item.wastagePercent || 0) / 100;
    const needed = roundKitchenQuantity(normalizedQty * scaleMultiplier * wastage, measure);
    if (needed <= 0) continue;

    demand.set(item.ingredientId, (demand.get(item.ingredientId) || 0) + needed);
  }

  return demand;
}

/**
 * Deducts a single recipe's scaled demand from a mutable virtual stock map.
 */
export function deductRecipeFromVirtualStock(
  recipe: Recipe,
  headcount: number,
  virtualStock: Map<string, number>,
  stockMap: Map<string, IngredientStockItem>
): void {
  const demand = computeScaledRecipeDemand(recipe, headcount, stockMap);
  demand.forEach((neededQty, ingId) => {
    const current = virtualStock.get(ingId) || 0;
    virtualStock.set(ingId, Math.max(0, Math.round((current - neededQty) * 1000) / 1000));
  });
}

function deductDaySlotsFromVirtualStock(
  day: FifteenDayMenuPlan['days'][number] | undefined,
  virtualStock: Map<string, number>,
  recipeMap: Map<string, Recipe>,
  stockMap: Map<string, IngredientStockItem>,
  skipSlot?: MealSlotKey,
  programs: Program[] = []
): void {
  if (!day || day.stockDeducted) return;

  const progByMeal =
    programs.length > 0
      ? getProgramSummaryByMealForDate(programs, day.date)
      : {
          breakfast: { programs: [], extraCount: 0, hasSpecialProgram: false, hasGeneralProgram: false },
          lunch: { programs: [], extraCount: 0, hasSpecialProgram: false, hasGeneralProgram: false },
          dinner: { programs: [], extraCount: 0, hasSpecialProgram: false, hasGeneralProgram: false },
        };

  const entries: Array<[MealSlotKey, FifteenDayMenuPlan['days'][number]['breakfast'] | undefined, number]> = [
    ['breakfast', day.breakfast, (day.breakfast?.headcount || 0) + progByMeal.breakfast.extraCount],
    ['lunch', day.lunch, (day.lunch?.headcount || 0) + progByMeal.lunch.extraCount],
    ['dinner', day.dinner, (day.dinner?.headcount || 0) + progByMeal.dinner.extraCount],
    ['brahmacariBreakfast', day.brahmacariBreakfast, day.brahmacariBreakfast?.headcount || 0],
    ['brahmacariLunch', day.brahmacariLunch, day.brahmacariLunch?.headcount || 0],
  ];

  for (const [slotKey, slot, effectiveHeadcount] of entries) {
    if (!slot || slotKey === skipSlot || effectiveHeadcount <= 0) continue;
    if (day.mealStockDeductions?.[slotKey]?.deducted) continue;
    for (const rId of slot.recipeIds || []) {
      const recipe = recipeMap.get(rId);
      if (recipe) {
        deductRecipeFromVirtualStock(recipe, effectiveHeadcount, virtualStock, stockMap);
      }
    }
  }
}

/**
 * Builds the true uncommitted virtual stock before planning a cycle:
 * physical `currentStock` minus un-deducted commitments from other active/earlier plans
 * (up to `targetEndDate`).
 */
export function buildAvailableVirtualStock(params: {
  stockItems: IngredientStockItem[];
  recipeMap: Map<string, Recipe>;
  allPlans?: FifteenDayMenuPlan[];
  excludePlanId?: string;
  targetEndDate?: string;
  programs?: Program[];
}): Map<string, number> {
  const virtualStock = new Map<string, number>();
  const stockMap = new Map(params.stockItems.map((s) => [s.id, s]));

  for (const item of params.stockItems) {
    virtualStock.set(item.id, Math.max(0, Number(item.currentStock) || 0));
  }

  for (const plan of params.allPlans || []) {
    if (plan.id === params.excludePlanId || plan.status === 'rejected') continue;
    for (let d = 1; d <= 15; d++) {
      const day = plan.days?.[d];
      if (!day || day.stockDeducted) continue;
      if (params.targetEndDate && day.date && day.date > params.targetEndDate) continue;
      deductDaySlotsFromVirtualStock(day, virtualStock, params.recipeMap, stockMap, undefined, params.programs);
    }
  }

  return virtualStock;
}

/**
 * Computes virtual stock remaining right before choosing dishes for `(targetDayNumber, targetSlotKey)`
 * in an active plan (accounting for prior days & already-chosen slots on `activePlan`).
 */
export function buildRemainingStockForPlanSlot(params: {
  stockItems: IngredientStockItem[];
  recipeMap: Map<string, Recipe>;
  allPlans?: FifteenDayMenuPlan[];
  activePlan: FifteenDayMenuPlan;
  targetDayNumber: number;
  targetSlotKey: MealSlotKey;
  programs?: Program[];
}): Map<string, number> {
  const stockMap = new Map(params.stockItems.map((s) => [s.id, s]));
  const virtualStock = buildAvailableVirtualStock({
    stockItems: params.stockItems,
    recipeMap: params.recipeMap,
    allPlans: params.allPlans,
    excludePlanId: params.activePlan.id,
    targetEndDate: params.activePlan.endDate,
    programs: params.programs,
  });

  // Also subtract un-deducted days 1..targetDayNumber already populated in activePlan (except target slot)
  for (let d = 1; d <= params.targetDayNumber; d++) {
    const day = params.activePlan.days?.[d];
    if (!day) continue;
    deductDaySlotsFromVirtualStock(
      day,
      virtualStock,
      params.recipeMap,
      stockMap,
      d === params.targetDayNumber ? params.targetSlotKey : undefined,
      params.programs
    );
  }

  return virtualStock;
}

/**
 * Core stock-utilization scorer shared across individual recipes and multi-dish patterns.
 */
function scoreDemandMapAgainstStock(
  entityId: string,
  demand: Map<string, number>,
  virtualStock: Map<string, number>,
  stockMap: Map<string, IngredientStockItem>,
  nowMs = Date.now()
): RecipeStockScore {
  const totalIngredients = demand.size;

  if (totalIngredients === 0) {
    return {
      recipeId: entityId,
      coverageRatio: 0,
      coveredCost: 0,
      missingCost: 0,
      coveredCount: 0,
      missingCount: 0,
      totalIngredients: 0,
      isFullyInStock: false,
      priorityMatches: [],
      surplusMatches: [],
      compositeScore: 0,
    };
  }

  let coveredCost = 0;
  let missingCost = 0;
  let weightedCoveredValue = 0;
  let weightedTotalValue = 0;
  let coveredCount = 0;
  let missingCount = 0;
  let drainBonus = 0;

  const priorityMatches: string[] = [];
  const surplusMatches: string[] = [];

  demand.forEach((neededQty, ingId) => {
    const stockItem = stockMap.get(ingId);
    const available = virtualStock.get(ingId) || 0;
    const coveredQty = Math.min(neededQty, available);
    const missingQty = Math.max(0, neededQty - available);

    const unitPrice = stockItem?.price || 0;
    const evalWeight = unitPrice > 0 ? unitPrice : 1;

    coveredCost += coveredQty * unitPrice;
    missingCost += missingQty * unitPrice;
    weightedCoveredValue += coveredQty * evalWeight;
    weightedTotalValue += neededQty * evalWeight;

    if (missingQty <= 0.001) {
      coveredCount++;
    } else {
      missingCount++;
    }

    if (coveredQty > 0 && stockItem) {
      const reorderLevel = stockItem.reorderLevel ?? 10;
      const isSurplus = available > reorderLevel;

      if (stockItem.priorityUse) {
        drainBonus += 0.65;
        priorityMatches.push(stockItem.name);
      }

      if (stockItem.category === 'Grocery') {
        if (isSurplus) {
          const excessFactor = Math.min(0.35, ((available - reorderLevel) / Math.max(10, reorderLevel)) * 0.2);
          drainBonus += 0.28 + excessFactor;
          if (!stockItem.priorityUse) surplusMatches.push(stockItem.name);
        } else {
          drainBonus += 0.14;
        }
      } else if (isSurplus) {
        drainBonus += 0.25;
        if (!stockItem.priorityUse) surplusMatches.push(stockItem.name);
      } else {
        drainBonus += 0.12;
      }

      if (stockItem.updatedAt) {
        const updatedMs = new Date(stockItem.updatedAt).getTime();
        if (!isNaN(updatedMs) && nowMs > updatedMs) {
          const idleDays = Math.min(30, (nowMs - updatedMs) / MS_PER_DAY);
          drainBonus += (idleDays / 30) * 0.08;
        }
      }
    }
  });

  const coverageRatio =
    weightedTotalValue > 0
      ? Math.min(1, weightedCoveredValue / weightedTotalValue)
      : coveredCount / totalIngredients;

  const isFullyInStock = missingCount === 0 && coveredCount > 0;
  const compositeScore =
    coverageRatio * 100 +
    Math.min(55, drainBonus * 24) +
    (isFullyInStock ? 15 : 0) -
    Math.min(20, missingCount * 4);

  return {
    recipeId: entityId,
    coverageRatio,
    coveredCost: Math.round(coveredCost),
    missingCost: Math.round(missingCost),
    coveredCount,
    missingCount,
    totalIngredients,
    isFullyInStock,
    priorityMatches,
    surplusMatches,
    compositeScore,
  };
}

/**
 * Scores how effectively a recipe utilizes available (especially Grocery / Use-First / surplus / idle) stock.
 */
export function scoreRecipeAgainstStock(
  recipe: Recipe,
  headcount: number,
  virtualStock: Map<string, number>,
  stockMap: Map<string, IngredientStockItem>,
  nowMs = Date.now()
): RecipeStockScore {
  const demand = computeScaledRecipeDemand(recipe, headcount, stockMap);
  return scoreDemandMapAgainstStock(recipe.id, demand, virtualStock, stockMap, nowMs);
}

/**
 * Collects all recipe IDs used on a given day for either General or Ashram slots.
 */
export function getDaySlotRecipeSet(
  day: FifteenDayMenuPlan['days'][number] | undefined,
  isAshram: boolean,
  skipSlot?: MealSlotKey
): Set<string> {
  const ids = new Set<string>();
  if (!day) return ids;

  const slots: Array<[MealSlotKey, FifteenDayMenuPlan['days'][number]['breakfast'] | undefined]> = isAshram
    ? [
        ['brahmacariBreakfast', day.brahmacariBreakfast],
        ['brahmacariLunch', day.brahmacariLunch],
      ]
    : [
        ['breakfast', day.breakfast],
        ['lunch', day.lunch],
        ['dinner', day.dinner],
      ];

  for (const [key, slot] of slots) {
    if (key === skipSlot || !slot) continue;
    (slot.recipeIds || []).forEach((id) => ids.add(id));
  }

  return ids;
}

/**
 * Evaluates whether a candidate recipe respects non-repetition & cooldown rules on `dayNumber`.
 */
export function evaluateRecipeVariety(params: {
  recipeId: string;
  dayNumber: number;
  isAshramSlot: boolean;
  sameDayIds: Set<string>;
  prevDayIds: Set<string>;
  prevCycleTailIds?: Set<string>;
  usedDaysInCycle: number[];
  poolSize: number;
  ashramDistinctPoolSize?: number;
}): RecipeVarietyStatus {
  const {
    recipeId,
    dayNumber,
    isAshramSlot,
    sameDayIds,
    prevDayIds,
    prevCycleTailIds,
    usedDaysInCycle,
    poolSize,
    ashramDistinctPoolSize,
  } = params;

  if (sameDayIds.has(recipeId)) {
    return {
      tier: 3,
      tone: 'blocked',
      label: 'Same Day Duplicate',
      usedDays: usedDaysInCycle,
    };
  }

  if (prevDayIds.has(recipeId)) {
    return {
      tier: 3,
      tone: 'blocked',
      label: dayNumber === 1 ? 'Used Prev Cycle Day 15' : `Used Yesterday (Day ${dayNumber - 1})`,
      usedDays: usedDaysInCycle,
    };
  }

  // Check previous cycle days 13-14 when planning early days (Days 1-3)
  if (dayNumber <= 3 && prevCycleTailIds?.has(recipeId)) {
    return {
      tier: 2,
      tone: 'cooldown',
      label: 'Used End of Prev Cycle',
      usedDays: usedDaysInCycle,
    };
  }

  // Ashram weekly rotation constraint (matches repetitionValidator.ts)
  if (isAshramSlot && usedDaysInCycle.length > 0) {
    const distinctPool = ashramDistinctPoolSize ?? poolSize;
    const minInterval = distinctPool <= 3 ? 3 : 7;
    const minDistance = usedDaysInCycle.reduce((best, d) => {
      const dist = Math.abs(dayNumber - d);
      return dist < best ? dist : best;
    }, 99);

    if (minDistance < minInterval) {
      return {
        tier: 2,
        tone: 'cooldown',
        label: `Ashram Cooldown (${minDistance}d / ${minInterval}d min)`,
        usedDays: usedDaysInCycle,
      };
    }
    return {
      tier: 1,
      tone: 'ok',
      label: `Weekly Cycle (${minDistance}d gap)`,
      usedDays: usedDaysInCycle,
    };
  }

  if (usedDaysInCycle.length === 0) {
    return {
      tier: 0,
      tone: 'fresh',
      label: 'Fresh',
      usedDays: usedDaysInCycle,
    };
  }

  // General slot cooldown based on available pool size
  const minGapDays = poolSize >= 15 ? 15 : Math.max(2, Math.min(6, poolSize - 1));
  const closestDay = usedDaysInCycle.reduce((best, d) =>
    Math.abs(dayNumber - d) < Math.abs(dayNumber - best) ? d : best
  );
  const minDistance = Math.abs(dayNumber - closestDay);

  if (minDistance < minGapDays) {
    return {
      tier: 2,
      tone: 'cooldown',
      label: `Used Day ${closestDay} (${minDistance}d gap)`,
      usedDays: usedDaysInCycle,
    };
  }

  return {
    tier: 1,
    tone: 'ok',
    label: `Used Day ${closestDay} (${minDistance}d gap)`,
    usedDays: usedDaysInCycle,
  };
}

/**
 * Collects map of recipeId -> sorted array of dayNumbers where the recipe is used in `plan`.
 */
export function buildCycleUsageMap(
  plan: FifteenDayMenuPlan,
  isAshram: boolean,
  skipDay?: number,
  skipSlot?: MealSlotKey
): Map<string, number[]> {
  const usage = new Map<string, number[]>();

  for (let d = 1; d <= 15; d++) {
    const day = plan.days?.[d];
    if (!day) continue;

    const slots: Array<[MealSlotKey, FifteenDayMenuPlan['days'][number]['breakfast'] | undefined]> = isAshram
      ? [
          ['brahmacariBreakfast', day.brahmacariBreakfast],
          ['brahmacariLunch', day.brahmacariLunch],
        ]
      : [
          ['breakfast', day.breakfast],
          ['lunch', day.lunch],
          ['dinner', day.dinner],
        ];

    for (const [key, slot] of slots) {
      if (d === skipDay && key === skipSlot) continue;
      if (!slot) continue;
      for (const rId of slot.recipeIds || []) {
        const list = usage.get(rId) || [];
        if (!list.includes(d)) list.push(d);
        usage.set(rId, list);
      }
    }
  }

  return usage;
}

/**
 * Ranks a list of recipes for a specific `(dayNumber, slotKey)` by combining:
 * 1. Variety/Non-repetition tier (fresh/spaced before cooldown warnings, blocked last)
 * 2. Stock utilization score (existing Grocery / Use-First / surplus stock coverage)
 */
export function rankRecipesForSlot(params: {
  candidates: Recipe[];
  allRecipes: Recipe[];
  activePlan: FifteenDayMenuPlan;
  previousCyclePlan?: FifteenDayMenuPlan;
  dayNumber: number;
  slotKey: MealSlotKey;
  headcount: number;
  stockItems: IngredientStockItem[];
  allPlans?: FifteenDayMenuPlan[];
  programs?: Program[];
}): RankedRecipeSuggestion[] {
  const {
    candidates,
    allRecipes,
    activePlan,
    previousCyclePlan,
    dayNumber,
    slotKey,
    headcount,
    stockItems,
    allPlans,
    programs,
  } = params;

  const isAshramSlot = slotKey === 'brahmacariBreakfast' || slotKey === 'brahmacariLunch';
  const recipeMap = new Map(allRecipes.map((r) => [r.id, r]));
  const stockMap = new Map(stockItems.map((s) => [s.id, s]));

  const virtualStock = buildRemainingStockForPlanSlot({
    stockItems,
    recipeMap,
    allPlans,
    activePlan,
    targetDayNumber: dayNumber,
    targetSlotKey: slotKey,
    programs,
  });

  const currentDay = activePlan.days?.[dayNumber];
  const sameDayIds = getDaySlotRecipeSet(currentDay, isAshramSlot, slotKey);
  const prevDayIds =
    dayNumber > 1
      ? getDaySlotRecipeSet(activePlan.days?.[dayNumber - 1], isAshramSlot)
      : getDaySlotRecipeSet(previousCyclePlan?.days?.[15], isAshramSlot);

  const prevCycleTailIds = new Set<string>();
  if (previousCyclePlan) {
    [13, 14, 15].forEach((d) => {
      getDaySlotRecipeSet(previousCyclePlan.days?.[d], isAshramSlot).forEach((id) =>
        prevCycleTailIds.add(id)
      );
    });
  }

  const usageMap = buildCycleUsageMap(activePlan, isAshramSlot, dayNumber, slotKey);
  const nowMs = Date.now();

  const ranked: RankedRecipeSuggestion[] = candidates.map((recipe) => {
    const stockScore = scoreRecipeAgainstStock(recipe, headcount, virtualStock, stockMap, nowMs);
    const variety = evaluateRecipeVariety({
      recipeId: recipe.id,
      dayNumber,
      isAshramSlot,
      sameDayIds,
      prevDayIds,
      prevCycleTailIds,
      usedDaysInCycle: usageMap.get(recipe.id) || [],
      poolSize: candidates.length,
    });

    return { recipe, stockScore, variety };
  });

  ranked.sort((a, b) => {
    // Never put blocked (same-day / yesterday) items ahead of valid items
    if (a.variety.tier !== b.variety.tier) {
      return a.variety.tier - b.variety.tier;
    }
    // Within the same variety tier, rank by stock utilization score descending
    if (Math.abs(b.stockScore.compositeScore - a.stockScore.compositeScore) > 0.01) {
      return b.stockScore.compositeScore - a.stockScore.compositeScore;
    }
    // Prefer higher coverage ratio, then lower missing cost
    if (Math.abs(b.stockScore.coverageRatio - a.stockScore.coverageRatio) > 0.001) {
      return b.stockScore.coverageRatio - a.stockScore.coverageRatio;
    }
    return a.stockScore.missingCost - b.stockScore.missingCost;
  });

  return ranked;
}

export type GeneralMealSlotKey = 'breakfast' | 'lunch' | 'dinner';

export interface RankedPatternSuggestion {
  pattern: MenuPattern;
  intensity: PatternIntensity;
  recipes: Recipe[];
  isMealMatch: boolean;
  isEkadashiValid: boolean;
  ekadashiBlockingNames: string[];
  worstVariety: RecipeVarietyStatus;
  stockScore: RecipeStockScore;
}

export interface PatternScheduleTarget {
  slotKey: GeneralMealSlotKey;
  intensity: PatternIntensity;
}

export interface PatternScheduleResult {
  updatedPlan: FifteenDayMenuPlan;
  applied: Array<{
    dayNumber: number;
    date: string;
    slotKey: GeneralMealSlotKey;
    intensity: PatternIntensity;
    patternName: string;
    recipeCount: number;
  }>;
  skipped: Array<{
    dayNumber: number;
    date: string;
    slotKey: GeneralMealSlotKey;
    intensity: PatternIntensity;
    reason: string;
  }>;
}

/**
 * Checks whether a MenuPattern's mealType is compatible with the target schedule slot.
 */
export function isPatternCompatibleWithSlot(
  patternMealType: MenuPattern['mealType'],
  slotKey: MealSlotKey
): boolean {
  switch (slotKey) {
    case 'breakfast':
      return patternMealType === 'Breakfast';
    case 'lunch':
      return patternMealType === 'Lunch' || patternMealType === 'Special Feast';
    case 'dinner':
      return patternMealType === 'Dinner' || patternMealType === 'High Tea / Snacks';
    case 'brahmacariBreakfast':
      return patternMealType === 'Ashram Breakfast' || patternMealType === 'Breakfast';
    case 'brahmacariLunch':
      return patternMealType === 'Ashram Lunch' || patternMealType === 'Lunch';
    default:
      return false;
  }
}

function rankPatternsAgainstVirtualStock(params: {
  patterns: MenuPattern[];
  recipeMap: Map<string, Recipe>;
  stockMap: Map<string, IngredientStockItem>;
  virtualStock: Map<string, number>;
  activePlan: FifteenDayMenuPlan;
  previousCyclePlan?: FifteenDayMenuPlan;
  dayNumber: number;
  slotKey: MealSlotKey;
  headcount: number;
  intensityFilter?: PatternIntensity | 'All';
  requireMealMatch?: boolean;
  programs?: Program[];
}): RankedPatternSuggestion[] {
  const {
    patterns,
    recipeMap,
    stockMap,
    virtualStock,
    activePlan,
    previousCyclePlan,
    dayNumber,
    slotKey,
    headcount,
    intensityFilter = 'All',
    requireMealMatch = false,
    programs = [],
  } = params;

  const isAshramSlot = slotKey === 'brahmacariBreakfast' || slotKey === 'brahmacariLunch';
  const currentDay = activePlan.days?.[dayNumber];
  const isFastingDay = Boolean(currentDay?.isEkadashi || currentDay?.isFasting);
  const isGeneralMealSlot = slotKey === 'breakfast' || slotKey === 'lunch' || slotKey === 'dinner';
  const requiresSpecialSlot =
    isGeneralMealSlot &&
    Boolean(currentDay?.date && getProgramSummaryForDateAndMeal(programs, currentDay.date, slotKey).hasSpecialProgram);

  const sameDayIds = getDaySlotRecipeSet(currentDay, isAshramSlot, slotKey);
  const prevDayIds =
    dayNumber > 1
      ? getDaySlotRecipeSet(activePlan.days?.[dayNumber - 1], isAshramSlot)
      : getDaySlotRecipeSet(previousCyclePlan?.days?.[15], isAshramSlot);

  const prevCycleTailIds = new Set<string>();
  if (previousCyclePlan) {
    [13, 14, 15].forEach((d) => {
      getDaySlotRecipeSet(previousCyclePlan.days?.[d], isAshramSlot).forEach((id) =>
        prevCycleTailIds.add(id)
      );
    });
  }

  const usageMap = buildCycleUsageMap(activePlan, isAshramSlot, dayNumber, slotKey);
  const nowMs = Date.now();

  const candidates = patterns.filter((pat) => {
    const patIntensity: PatternIntensity = pat.intensity || 'Medium';
    if (intensityFilter !== 'All' && patIntensity !== intensityFilter) return false;
    if (requireMealMatch && !isPatternCompatibleWithSlot(pat.mealType, slotKey)) return false;
    const patCategory = pat.menuCategory || 'General';
    if (requiresSpecialSlot) {
      if (patCategory !== 'Special') return false;
    } else {
      if (patCategory === 'Special') return false;
    }
    return pat.recipeIds.length > 0;
  });

  const ranked = candidates.map((pat, idx) => {
    const intensity: PatternIntensity = pat.intensity || 'Medium';
    const isMealMatch = isPatternCompatibleWithSlot(pat.mealType, slotKey);
    const resolvedRecipes = pat.recipeIds
      .map((id) => recipeMap.get(id))
      .filter((r): r is Recipe => Boolean(r));

    // 1. Ekadashi / Fasting & Occasion rule check
    const ekadashiBlockingNames = isFastingDay
      ? resolvedRecipes
          .filter((r) => r.occasion !== 'Ekadashi' && r.occasion !== 'Fasting')
          .map((r) => r.name)
      : [];
    const isEkadashiValid = ekadashiBlockingNames.length === 0 && resolvedRecipes.length > 0;
    const isOccasionPreferred = isFastingDay
      ? isEkadashiValid
      : resolvedRecipes.length > 0 && resolvedRecipes.every((r) => r.occasion === 'Normal');

    // 2. Non-repetition check (worst violation tier among dishes in this pattern)
    let worstVariety: RecipeVarietyStatus = {
      tier: 0,
      tone: 'fresh',
      label: 'Fresh',
      usedDays: [],
    };
    const distinctPoolSize = Math.max(candidates.length * 2, resolvedRecipes.length * 3, 15);

    for (const r of resolvedRecipes) {
      const v = evaluateRecipeVariety({
        recipeId: r.id,
        dayNumber,
        isAshramSlot,
        sameDayIds,
        prevDayIds,
        prevCycleTailIds,
        usedDaysInCycle: usageMap.get(r.id) || [],
        poolSize: distinctPoolSize,
      });
      if (v.tier > worstVariety.tier) {
        worstVariety = v;
      }
    }

    // 3. Combined scaled demand across all recipes in the pattern against virtual stock
    const combinedDemand = new Map<string, number>();
    for (const r of resolvedRecipes) {
      const singleDemand = computeScaledRecipeDemand(r, headcount, stockMap);
      singleDemand.forEach((qty, ingId) => {
        combinedDemand.set(ingId, (combinedDemand.get(ingId) || 0) + qty);
      });
    }
    const stockScore = scoreDemandMapAgainstStock(pat.id, combinedDemand, virtualStock, stockMap, nowMs);

    return {
      pattern: pat,
      intensity,
      recipes: resolvedRecipes,
      isMealMatch,
      isEkadashiValid,
      ekadashiBlockingNames,
      worstVariety,
      stockScore,
      _isOccasionPreferred: isOccasionPreferred,
      _idx: idx,
    };
  }).sort((a, b) => {
    if (a.isEkadashiValid !== b.isEkadashiValid) {
      return a.isEkadashiValid ? -1 : 1;
    }
    if (a._isOccasionPreferred !== b._isOccasionPreferred) {
      return a._isOccasionPreferred ? -1 : 1;
    }
    if (a.isMealMatch !== b.isMealMatch) {
      return a.isMealMatch ? -1 : 1;
    }
    if (a.worstVariety.tier !== b.worstVariety.tier) {
      return a.worstVariety.tier - b.worstVariety.tier;
    }
    if (Math.abs(b.stockScore.compositeScore - a.stockScore.compositeScore) > 0.01) {
      return b.stockScore.compositeScore - a.stockScore.compositeScore;
    }
    const aRot = (a._idx - (dayNumber - 1) + candidates.length * 15) % Math.max(1, candidates.length);
    const bRot = (b._idx - (dayNumber - 1) + candidates.length * 15) % Math.max(1, candidates.length);
    return aRot - bRot;
  });

  return ranked.map(({ _idx, _isOccasionPreferred, ...rest }) => rest);
}

/**
 * Ranks Meal Patterns for the Add Dish -> Meal Patterns tab using Ekadashi rules,
 * same-day / consecutive-day non-repetition, and remaining stock fit.
 */
export function rankPatternsForSlot(params: {
  patterns: MenuPattern[];
  allRecipes: Recipe[];
  activePlan: FifteenDayMenuPlan;
  previousCyclePlan?: FifteenDayMenuPlan;
  dayNumber: number;
  slotKey: MealSlotKey;
  headcount: number;
  stockItems: IngredientStockItem[];
  allPlans?: FifteenDayMenuPlan[];
  intensityFilter?: PatternIntensity | 'All';
  programs?: Program[];
}): RankedPatternSuggestion[] {
  const recipeMap = new Map(params.allRecipes.map((r) => [r.id, r]));
  const stockMap = new Map(params.stockItems.map((s) => [s.id, s]));
  const virtualStock = buildRemainingStockForPlanSlot({
    stockItems: params.stockItems,
    recipeMap,
    allPlans: params.allPlans,
    activePlan: params.activePlan,
    targetDayNumber: params.dayNumber,
    targetSlotKey: params.slotKey,
    programs: params.programs,
  });

  return rankPatternsAgainstVirtualStock({
    patterns: params.patterns,
    recipeMap,
    stockMap,
    virtualStock,
    activePlan: params.activePlan,
    previousCyclePlan: params.previousCyclePlan,
    dayNumber: params.dayNumber,
    slotKey: params.slotKey,
    headcount: params.headcount,
    intensityFilter: params.intensityFilter,
    requireMealMatch: false,
    programs: params.programs,
  });
}

/**
 * Schedules Light / Medium / Heavy patterns across any selected day(s) & meal slot(s)
 * (`breakfast`, `lunch`, `dinner`), automatically choosing the best pattern for each slot
 * while enforcing Ekadashi rules, Program Special/General rules, non-repetition cooldowns, and virtual stock.
 */
export function schedulePatternsByRulesForDays(params: {
  activePlan: FifteenDayMenuPlan;
  dayNumbers: number[];
  slotTargets: PatternScheduleTarget[];
  patterns: MenuPattern[];
  allRecipes: Recipe[];
  stockItems: IngredientStockItem[];
  allPlans?: FifteenDayMenuPlan[];
  previousCyclePlan?: FifteenDayMenuPlan;
  programs?: Program[];
}): PatternScheduleResult {
  const {
    activePlan,
    dayNumbers,
    slotTargets,
    patterns,
    allRecipes,
    stockItems,
    allPlans,
    previousCyclePlan,
    programs = [],
  } = params;

  const recipeMap = new Map(allRecipes.map((r) => [r.id, r]));
  const stockMap = new Map(stockItems.map((s) => [s.id, s]));
  const virtualStock = buildAvailableVirtualStock({
    stockItems,
    recipeMap,
    allPlans,
    excludePlanId: activePlan.id,
    targetEndDate: activePlan.endDate,
    programs,
  });

  const targetSet = new Set<string>();
  const cleanDays = Array.from(new Set(dayNumbers))
    .filter((d) => d >= 1 && d <= 15 && activePlan.days?.[d])
    .sort((a, b) => a - b);

  cleanDays.forEach((d) => {
    slotTargets.forEach((t) => targetSet.add(`${d}:${t.slotKey}`));
  });

  // Deduct already-planned slots on activePlan that are NOT being replaced so virtualStock stays accurate
  for (let d = 1; d <= 15; d++) {
    const day = activePlan.days?.[d];
    if (!day || day.stockDeducted) continue;
    const progByMeal = getProgramSummaryByMealForDate(programs, day.date);
    const allSlots: Array<[MealSlotKey, FifteenDayMenuPlan['days'][number]['breakfast'] | undefined, number]> = [
      ['breakfast', day.breakfast, (day.breakfast?.headcount || 0) + progByMeal.breakfast.extraCount],
      ['lunch', day.lunch, (day.lunch?.headcount || 0) + progByMeal.lunch.extraCount],
      ['dinner', day.dinner, (day.dinner?.headcount || 0) + progByMeal.dinner.extraCount],
      ['brahmacariBreakfast', day.brahmacariBreakfast, day.brahmacariBreakfast?.headcount || 0],
      ['brahmacariLunch', day.brahmacariLunch, day.brahmacariLunch?.headcount || 0],
    ];
    for (const [k, slot, effCount] of allSlots) {
      if (!slot || targetSet.has(`${d}:${k}`) || effCount <= 0) continue;
      if (day.mealStockDeductions?.[k]?.deducted) continue;
      for (const rId of slot.recipeIds || []) {
        const rec = recipeMap.get(rId);
        if (rec) deductRecipeFromVirtualStock(rec, effCount, virtualStock, stockMap);
      }
    }
  }

  const workingDays: FifteenDayMenuPlan['days'] = { ...activePlan.days };
  const applied: PatternScheduleResult['applied'] = [];
  const skipped: PatternScheduleResult['skipped'] = [];

  for (const dayNumber of cleanDays) {
    const day = { ...workingDays[dayNumber] };
    workingDays[dayNumber] = day;
    const progByMeal = getProgramSummaryByMealForDate(programs, day.date);

    for (const { slotKey, intensity } of slotTargets) {
      const defaultHeadcount = DEFAULT_MEAL_HEADCOUNTS[slotKey];
      const existingSlot = day[slotKey] || { recipeIds: [], headcount: defaultHeadcount };
      const baseHeadcount = existingSlot.headcount ?? defaultHeadcount;
      const mealProg = progByMeal[slotKey];
      const effectiveHeadcount = baseHeadcount + mealProg.extraCount;
      const workingPlan: FifteenDayMenuPlan = { ...activePlan, days: workingDays };

      const ranked = rankPatternsAgainstVirtualStock({
        patterns,
        recipeMap,
        stockMap,
        virtualStock,
        activePlan: workingPlan,
        previousCyclePlan,
        dayNumber,
        slotKey,
        headcount: effectiveHeadcount,
        intensityFilter: intensity,
        requireMealMatch: true,
        programs,
      });

      if (ranked.length === 0) {
        const isSpecialDay = mealProg.hasSpecialProgram;
        skipped.push({
          dayNumber,
          date: day.date,
          slotKey,
          intensity,
          reason: isSpecialDay
            ? `Special Program on this day: no Special ${intensity} ${slotKey} pattern configured.`
            : `No General ${intensity} pattern configured for ${slotKey}.`,
        });
        continue;
      }

      const ekadashiSafe = ranked.filter((c) => c.isEkadashiValid);
      if (ekadashiSafe.length === 0) {
        skipped.push({
          dayNumber,
          date: day.date,
          slotKey,
          intensity,
          reason: `Ekadashi day: no Ekadashi-compliant ${intensity} ${slotKey} pattern available.`,
        });
        continue;
      }

      const chosen = ekadashiSafe[0];
      day[slotKey] = {
        ...existingSlot,
        patternId: chosen.pattern.id,
        recipeIds: chosen.recipes.map((r) => r.id),
      };

      for (const rec of chosen.recipes) {
        deductRecipeFromVirtualStock(rec, effectiveHeadcount, virtualStock, stockMap);
      }

      applied.push({
        dayNumber,
        date: day.date,
        slotKey,
        intensity,
        patternName: chosen.pattern.name,
        recipeCount: chosen.recipes.length,
      });
    }
  }

  return {
    updatedPlan: {
      ...activePlan,
      days: workingDays,
      updatedAt: new Date().toISOString(),
    },
    applied,
    skipped,
  };
}
