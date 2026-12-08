import { describe, it, expect } from 'vitest';
import { calculateDayWiseAndShoppingRequirements } from '../daywiseRequirementCalculator';
import { FifteenDayMenuPlan, DayMenuSchedule } from '../../types/menu';
import { Recipe } from '../../types/recipe';
import { IngredientStockItem } from '../../types/stock';
import { Program } from '../../types/program';

function createEmptyDay(dayNumber: number, date: string): DayMenuSchedule {
  return {
    dayNumber,
    date,
    isEkadashi: false,
    isFasting: false,
    breakfast: { recipeIds: [], headcount: 15 },
    lunch: { recipeIds: [], headcount: 15 },
    dinner: { recipeIds: [], headcount: 30 },
  };
}

describe('daywiseRequirementCalculator', () => {
  it('scales recipe ingredients across meal headcount + matching weekday Program count and deducts stock', () => {
    // 2026-12-06 is Sunday (dayOfWeek = 0)
    const day1 = createEmptyDay(1, '2026-12-06');
    day1.lunch.recipeIds = ['r1'];
    day1.lunch.headcount = 20;

    const days: Record<number, DayMenuSchedule> = { 1: day1 };
    for (let d = 2; d <= 15; d++) {
      days[d] = createEmptyDay(d, `2026-12-${String(5 + d).padStart(2, '0')}`);
    }

    const plan: FifteenDayMenuPlan = {
      id: 'plan-1',
      centerId: 'ponda',
      title: 'Test Cycle',
      startDate: '2026-12-06',
      endDate: '2026-12-20',
      days,
      status: 'draft',
      createdBy: 'u1',
      createdByName: 'Admin',
      createdByRole: 'admin',
      createdAt: '2026-12-06T00:00:00Z',
      updatedAt: '2026-12-06T00:00:00Z',
    };

    const recipe: Recipe = {
      id: 'r1',
      centerId: 'ponda',
      name: 'Simple Khichdi',
      occasion: 'Normal',
      mealType: 'Lunch',
      type: 'Rice',
      baseYield: 10,
      measurableIndex: 'per person',
      ingredients: [{ ingredientId: 's1', quantity: 1, unit: 'kg' }],
      prepTimeMinutes: 10,
      cookTimeMinutes: 20,
      menuCategory: 'General',
      createdAt: '2026-12-06T00:00:00Z',
      updatedAt: '2026-12-06T00:00:00Z',
    };

    const stock: IngredientStockItem = {
      id: 's1',
      centerId: 'ponda',
      name: 'Basmati Rice',
      brand: 'Generic',
      category: 'Grocery',
      measureIndex: 'kg',
      currentStock: 1.5,
      price: 100,
      reorderLevel: 5,
      updatedAt: '2026-12-06T00:00:00Z',
    };

    const program: Program = {
      id: 'p1',
      centerId: 'ponda',
      name: 'Sunday Satsang Lunch',
      coordinatorName: 'Govinda Das',
      coordinatorNumber: '9999999999',
      count: 30,
      dayOfWeek: 0, // Sunday
      category: 'General',
      mealSlot: 'lunch',
      isActive: true,
      createdBy: 'u1',
      createdAt: '2026-12-06T00:00:00Z',
      updatedAt: '2026-12-06T00:00:00Z',
    };

    const summary = calculateDayWiseAndShoppingRequirements(
      plan,
      new Map([[recipe.id, recipe]]),
      new Map([[stock.id, stock]]),
      [program]
    );

    // 20 general + 30 Sunday lunch program = 50 pax; baseYield = 10 -> 5x multiplier -> 5 kg required
    expect(summary.dailyRequirements[0].totalHeadcount).toBe(15 + 50 + 30);
    expect(summary.shoppingList).toHaveLength(1);
    expect(summary.shoppingList[0].totalPeriodDemand).toBe(5);
    expect(summary.shoppingList[0].currentStock).toBe(1.5);
    expect(summary.shoppingList[0].netToPurchase).toBe(3.5);
    expect(summary.shoppingList[0].estimatedPurchaseCost).toBe(350);
  });
});
