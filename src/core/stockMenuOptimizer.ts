import { FifteenDayMenuPlan, MealSlotKey } from '../types/menu';
import { Recipe } from '../types/recipe';
import { IngredientStockItem } from '../types/stock';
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
  skipSlot?: MealSlotKey
): void {
  if (!day || day.stockDeducted) return;

  const entries: Array<[MealSlotKey, FifteenDayMenuPlan['days'][number]['breakfast'] | undefined]> = [
    ['breakfast', day.breakfast],
    ['lunch', day.lunch],
    ['dinner', day.dinner],
    ['brahmacariBreakfast', day.brahmacariBreakfast],
    ['brahmacariLunch', day.brahmacariLunch],
  ];

  for (const [slotKey, slot] of entries) {
    if (!slot || slotKey === skipSlot || (slot.headcount || 0) <= 0) continue;
    for (const rId of slot.recipeIds || []) {
      const recipe = recipeMap.get(rId);
      if (recipe) {
        deductRecipeFromVirtualStock(recipe, slot.headcount, virtualStock, stockMap);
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
      deductDaySlotsFromVirtualStock(day, virtualStock, params.recipeMap, stockMap);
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
}): Map<string, number> {
  const stockMap = new Map(params.stockItems.map((s) => [s.id, s]));
  const virtualStock = buildAvailableVirtualStock({
    stockItems: params.stockItems,
    recipeMap: params.recipeMap,
    allPlans: params.allPlans,
    excludePlanId: params.activePlan.id,
    targetEndDate: params.activePlan.endDate,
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
      d === params.targetDayNumber ? params.targetSlotKey : undefined
    );
  }

  return virtualStock;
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
  const totalIngredients = demand.size;

  if (totalIngredients === 0) {
    return {
      recipeId: recipe.id,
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
        // Reward draining surplus/idle grocery stock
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

      // Gentle tie-breaker for older idle inventory left over from prior cycles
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
    recipeId: recipe.id,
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
