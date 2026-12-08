import { FifteenDayMenuPlan, MealSlotKey } from '../types/menu';
import { Recipe } from '../types/recipe';
import { IngredientStockItem } from '../types/stock';
import { Program, getProgramSummaryByMealForDate } from '../types/program';
import { convertToBaseUnit, roundKitchenQuantity } from './unitConverter';
import { getRecipeScaleMultiplier } from './patternScaler';
import {
  DayRequirement,
  DayWiseRequirementItem,
  MealRequirementSummary,
  RecipeCostBreakdown,
  RecipeIngredientCostItem,
  ConsolidatedShoppingItem,
  PeriodRequirementSummary,
} from '../types/requisition';

/**
 * Calculates day-wise ingredient requirements, per-meal & per-menu costs, individual item costs,
 * and the total consolidated shopping list for a 15-day menu (including active Dinner Programs).
 * Automatically deducts current stock to determine net required purchases.
 */
export function calculateDayWiseAndShoppingRequirements(
  menuPlan: FifteenDayMenuPlan,
  recipeMap: Map<string, Recipe>,
  stockMap: Map<string, IngredientStockItem>,
  programs: Program[] = []
): PeriodRequirementSummary {
  const dailyRequirements: DayRequirement[] = [];
  const cumulativeDemandMap = new Map<string, number>();

  let totalMenuCost = 0;

  for (let d = 1; d <= 15; d++) {
    const day = menuPlan.days[d];
    if (!day) continue;

    const progByMeal = getProgramSummaryByMealForDate(programs, day.date);
    const allDayPrograms = [
      ...progByMeal.breakfast.programs,
      ...progByMeal.lunch.programs,
      ...progByMeal.dinner.programs,
    ];
    const programDinnerNames = allDayPrograms.map((p) => p.name);
    const totalProgramExtraCount =
      progByMeal.breakfast.extraCount + progByMeal.lunch.extraCount + progByMeal.dinner.extraCount;

    const effectiveBfCount = (day.breakfast.headcount || 0) + progByMeal.breakfast.extraCount;
    const effectiveLunchCount = (day.lunch.headcount || 0) + progByMeal.lunch.extraCount;
    const effectiveDinnerCount = (day.dinner.headcount || 0) + progByMeal.dinner.extraCount;

    const dayIngredientsMap = new Map<string, number>();
    const totalDayHeadcount =
      effectiveBfCount +
      effectiveDinnerCount +
      effectiveLunchCount +
      (day.brahmacariBreakfast?.headcount || 0) +
      (day.brahmacariLunch?.headcount || 0);

    const recipeCostBreakdowns: RecipeCostBreakdown[] = [];
    const mealSummaries: Partial<Record<MealSlotKey, MealRequirementSummary>> = {};

    const mealSlots: {
      slotKey: MealSlotKey;
      mealType: string;
      slot: typeof day.breakfast;
      effectiveHeadcount: number;
      isAshram?: boolean;
      extraProgramCount?: number;
      extraProgramNames?: string[];
    }[] = [
      {
        slotKey: 'breakfast',
        mealType: 'Breakfast',
        slot: day.breakfast,
        effectiveHeadcount: effectiveBfCount,
        extraProgramCount: progByMeal.breakfast.extraCount,
        extraProgramNames: progByMeal.breakfast.programs.map((p) => p.name),
      },
      ...(day.brahmacariBreakfast
        ? [
            {
              slotKey: 'brahmacariBreakfast' as MealSlotKey,
              mealType: 'Brahmacari Breakfast',
              slot: day.brahmacariBreakfast,
              effectiveHeadcount: day.brahmacariBreakfast.headcount || 0,
              isAshram: true,
            },
          ]
        : []),
      {
        slotKey: 'lunch',
        mealType: 'Lunch',
        slot: day.lunch,
        effectiveHeadcount: effectiveLunchCount,
        extraProgramCount: progByMeal.lunch.extraCount,
        extraProgramNames: progByMeal.lunch.programs.map((p) => p.name),
      },
      ...(day.brahmacariLunch
        ? [
            {
              slotKey: 'brahmacariLunch' as MealSlotKey,
              mealType: 'Brahmacari Lunch',
              slot: day.brahmacariLunch,
              effectiveHeadcount: day.brahmacariLunch.headcount || 0,
              isAshram: true,
            },
          ]
        : []),
      {
        slotKey: 'dinner',
        mealType: 'Dinner',
        slot: day.dinner,
        effectiveHeadcount: effectiveDinnerCount,
        extraProgramCount: progByMeal.dinner.extraCount,
        extraProgramNames: progByMeal.dinner.programs.map((p) => p.name),
      },
    ];

    // Compute ingredient consumption and per-menu costs for this day & each meal
    mealSlots.forEach(({ slotKey, mealType, slot, effectiveHeadcount, isAshram, extraProgramCount, extraProgramNames }) => {
      const mealIngMap = new Map<string, number>();
      let mealCost = 0;

      if (effectiveHeadcount > 0) {
        slot.recipeIds.forEach((rId) => {
          const recipe = recipeMap.get(rId);
          if (!recipe || recipe.baseYield <= 0) return;

          const scaleMultiplier = getRecipeScaleMultiplier(recipe, effectiveHeadcount);
          if (scaleMultiplier <= 0) return;
          let recipeTotalCost = 0;
          const recipeItems: RecipeIngredientCostItem[] = [];

          recipe.ingredients.forEach((item) => {
            const stockItem = stockMap.get(item.ingredientId);
            const measure = stockItem?.measureIndex || item.unit;

            // Convert ingredient quantity into stock item's base unit
            const normalizedQty = stockItem
              ? convertToBaseUnit(item.quantity, item.unit, stockItem.measureIndex)
              : item.quantity;
            const wastage = 1 + (item.wastagePercent || 0) / 100;
            const rawConsumed = normalizedQty * scaleMultiplier * wastage;
            // Apply standard kitchen rounding: piece = whole, kg = 0.25 step, litre = 0.5 step
            const consumed = roundKitchenQuantity(rawConsumed, measure);

            dayIngredientsMap.set(item.ingredientId, (dayIngredientsMap.get(item.ingredientId) || 0) + consumed);
            mealIngMap.set(item.ingredientId, (mealIngMap.get(item.ingredientId) || 0) + consumed);
            cumulativeDemandMap.set(item.ingredientId, (cumulativeDemandMap.get(item.ingredientId) || 0) + consumed);

            const unitPrice = stockItem?.price || 0;
            const roundedQty = consumed;
            const lineCost = Math.round(roundedQty * unitPrice * 100) / 100;
            recipeTotalCost += lineCost;

            recipeItems.push({
              ingredientId: item.ingredientId,
              name: stockItem?.name || 'Ingredient',
              category: stockItem?.category || 'Grocery',
              measureIndex: stockItem?.measureIndex || 'kg',
              requiredQty: roundedQty,
              unitPrice,
              cost: lineCost,
            });
          });

          recipeTotalCost = Math.round(recipeTotalCost * 100) / 100;
          mealCost += recipeTotalCost;
          const costPerPerson =
            effectiveHeadcount > 0 ? Math.round((recipeTotalCost / effectiveHeadcount) * 100) / 100 : 0;

          recipeCostBreakdowns.push({
            recipeId: rId,
            recipeName: recipe.name,
            mealType,
            slotKey,
            headcount: effectiveHeadcount,
            recipeTotalCost,
            costPerPerson,
            isAshram,
            items: recipeItems,
          });
        });
      }

      const mealIngredients: DayWiseRequirementItem[] = [];
      let recalculatedMealCost = 0;
      mealIngMap.forEach((qty, ingId) => {
        const stockItem = stockMap.get(ingId);
        if (!stockItem) return;
        const roundedQty = roundKitchenQuantity(qty, stockItem.measureIndex);
        const unitPrice = stockItem.price;
        const lineCost = Math.round(roundedQty * unitPrice * 100) / 100;
        recalculatedMealCost += lineCost;
        mealIngredients.push({
          ingredientId: ingId,
          name: stockItem.name,
          category: stockItem.category,
          measureIndex: stockItem.measureIndex,
          requiredQty: roundedQty,
          unitPrice,
          cost: lineCost,
        });
      });

      mealSummaries[slotKey] = {
        slotKey,
        label: mealType,
        headcount: effectiveHeadcount,
        programHeadcount: extraProgramCount || undefined,
        programNames: extraProgramNames && extraProgramNames.length > 0 ? extraProgramNames : undefined,
        recipeCount: slot.recipeIds.length,
        totalCost: Math.round((recalculatedMealCost || mealCost) * 100) / 100,
        ingredients: mealIngredients,
      };
    });

    // Build consolidated DayRequirement ingredients
    const dayItems: DayWiseRequirementItem[] = [];
    let dayCost = 0;

    dayIngredientsMap.forEach((qty, ingId) => {
      const stockItem = stockMap.get(ingId);
      if (!stockItem) return;

      const roundedQty = roundKitchenQuantity(qty, stockItem.measureIndex);
      const unitPrice = stockItem.price;
      const lineCost = Math.round(roundedQty * unitPrice * 100) / 100;
      dayCost += lineCost;

      dayItems.push({
        ingredientId: ingId,
        name: stockItem.name,
        category: stockItem.category,
        measureIndex: stockItem.measureIndex,
        requiredQty: roundedQty,
        unitPrice,
        cost: lineCost,
      });
    });

    dayCost = Math.round(dayCost * 100) / 100;
    totalMenuCost += dayCost;

    dailyRequirements.push({
      dayNumber: d,
      date: day.date,
      isEkadashi: day.isEkadashi,
      occasionName: day.occasionTitle,
      totalHeadcount: totalDayHeadcount,
      programDinnerCount: totalProgramExtraCount > 0 ? totalProgramExtraCount : undefined,
      programDinnerNames: programDinnerNames.length > 0 ? programDinnerNames : undefined,
      meals: mealSummaries,
      recipes: recipeCostBreakdowns,
      ingredients: dayItems,
      dayTotalCost: dayCost,
      costPerPerson:
        totalDayHeadcount > 0 ? Math.round((dayCost / totalDayHeadcount) * 100) / 100 : 0,
    });
  }

  // Build Consolidated Shopping List (deducting current stock)
  const shoppingList: ConsolidatedShoppingItem[] = [];
  let totalNetProcurementCost = 0;

  cumulativeDemandMap.forEach((totalDemand, ingId) => {
    const stockItem = stockMap.get(ingId);
    if (!stockItem) return;

    const measure = stockItem.measureIndex;
    const roundedDemand = roundKitchenQuantity(totalDemand, measure);
    const currentStock = roundKitchenQuantity(stockItem.currentStock, measure);
    const rawNet = Math.max(0, roundedDemand - currentStock);
    const netToPurchase = rawNet > 0 ? roundKitchenQuantity(rawNet, measure) : 0;
    const estimatedPurchaseCost = Math.round(netToPurchase * stockItem.price * 100) / 100;

    totalNetProcurementCost += estimatedPurchaseCost;

    shoppingList.push({
      ingredientId: ingId,
      name: stockItem.name,
      brand: stockItem.brand,
      category: stockItem.category,
      measureIndex: stockItem.measureIndex,
      totalPeriodDemand: roundedDemand,
      currentStock,
      netToPurchase,
      currentPrice: stockItem.price,
      estimatedPurchaseCost,
    });
  });

  // Sort shopping list alphabetically by name
  shoppingList.sort((a, b) => a.name.localeCompare(b.name));

  return {
    centerId: menuPlan.centerId,
    startDate: menuPlan.startDate,
    endDate: menuPlan.endDate,
    dailyRequirements,
    shoppingList,
    totalMenuCost: Math.round(totalMenuCost * 100) / 100,
    totalNetProcurementCost: Math.round(totalNetProcurementCost * 100) / 100,
    generatedAt: new Date().toISOString(),
  };
}
