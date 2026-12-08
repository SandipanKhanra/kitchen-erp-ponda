import { StockCategory, MeasureIndex } from './stock';
import { MealSlotKey } from './menu';

export interface DayWiseRequirementItem {
  ingredientId: string;
  name: string;
  category: StockCategory;
  measureIndex: MeasureIndex;
  requiredQty: number;
  unitPrice: number;
  cost: number;
}

export interface RecipeIngredientCostItem {
  ingredientId: string;
  name: string;
  category: StockCategory;
  measureIndex: MeasureIndex;
  requiredQty: number;
  unitPrice: number;
  cost: number;
}

export interface RecipeCostBreakdown {
  recipeId: string;
  recipeName: string;
  mealType: string;
  slotKey?: MealSlotKey;
  headcount: number;
  recipeTotalCost: number;
  costPerPerson: number;
  isAshram?: boolean;
  items: RecipeIngredientCostItem[];
}

export interface MealRequirementSummary {
  slotKey: MealSlotKey;
  label: string;
  headcount: number;
  programHeadcount?: number;
  programNames?: string[];
  recipeCount: number;
  totalCost: number;
  ingredients: DayWiseRequirementItem[];
}

export interface DayRequirement {
  dayNumber: number;
  date: string;
  isEkadashi: boolean;
  occasionName?: string;
  totalHeadcount: number;
  programDinnerCount?: number;
  programDinnerNames?: string[];
  meals?: Partial<Record<MealSlotKey, MealRequirementSummary>>;
  recipes: RecipeCostBreakdown[];
  ingredients: DayWiseRequirementItem[];
  dayTotalCost: number;
  costPerPerson?: number;
}

export interface ConsolidatedShoppingItem {
  ingredientId: string;
  name: string;
  brand: string;
  category: StockCategory;
  measureIndex: MeasureIndex;
  totalPeriodDemand: number;
  currentStock: number;
  netToPurchase: number;     // max(0, totalPeriodDemand - currentStock)
  currentPrice: number;      // Current unit price
  estimatedPurchaseCost: number; // netToPurchase * currentPrice
}

export interface PeriodRequirementSummary {
  centerId: string;
  startDate: string;
  endDate: string;
  dailyRequirements: DayRequirement[];
  shoppingList: ConsolidatedShoppingItem[];
  totalMenuCost: number;
  totalNetProcurementCost: number;
  generatedAt: string;
}
