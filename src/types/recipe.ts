export type Occasion = 'Normal' | 'Ekadashi' | 'Fasting';
export type MealType = 'Breakfast' | 'Lunch' | 'Dinner' | 'High Tea / Snacks' | 'Special Feast' | 'Ashram Breakfast' | 'Ashram Lunch';
export type RecipeType = 'Beverage' | 'Snack' | 'Sweet' | 'Curry' | 'Rice' | 'Bread' | 'Salad' | 'Dal' | 'Ashram' | 'Other';
export type MeasurableIndex = 'per person' | 'kg' | 'litre' | 'piece';
export type YieldConversionMode = 'persons_fed' | 'serving_size';
export type PatternIntensity = 'Light' | 'Medium' | 'Heavy';
export type MenuCategory = 'General' | 'Special';

export interface RecipeIngredientItem {
  ingredientId: string;
  quantity: number;           // Quantity required for baseYield
  unit: string;               // kg, litre, piece, g, ml
  wastagePercent?: number;
}

export interface Recipe {
  id: string;
  centerId: string;
  name: string;
  occasion: Occasion;         // Normal, Ekadashi, Fasting
  mealType: MealType;         // Breakfast, Lunch, Dinner, Ashram Breakfast, Ashram Lunch
  type: RecipeType;           // Beverage, Snack, Sweet, Ashram, etc.
  measurableIndex: MeasurableIndex; // per person, kg, litre
  baseYield: number;          // Default portions (e.g. 10 persons, 5 kg, 5 litre)
  personsPerYield?: number;   // Number of persons fed by 1 baseYield batch (when measurableIndex !== 'per person')
  servingSizePerPerson?: number; // Portion per person (e.g. 150 ml, 200 g, 2 piece)
  servingSizeUnit?: string;   // Unit for servingSizePerPerson ('ml', 'litre', 'g', 'kg', 'piece')
  conversionMode?: YieldConversionMode; // Active conversion input mode for batch recipes
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  description?: string;
  isAshramSpecific?: boolean; // Dedicated recipe for Brahmacari Ashram
  menuCategory?: MenuCategory; // 'General' (default) or 'Special' (required for Special Programs)
  ingredients: RecipeIngredientItem[];
  createdAt: string;
  updatedAt: string;
}

export interface MenuPattern {
  id: string;
  centerId: string;
  name: string;               // e.g. "Pattern 1 - Traditional Raj Bhog"
  mealType: MealType;
  intensity?: PatternIntensity; // Light, Medium, Heavy (defaults to Medium for legacy patterns)
  menuCategory?: MenuCategory; // 'General' (default) or 'Special' (required for Special Programs)
  recipeIds: string[];        // Recipes contained in this pattern
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CalculatedRecipeCost {
  recipeId: string;
  recipeName: string;
  baseYield: number;
  totalCost: number;
  costPerPortion: number;
  breakdown: Array<{
    ingredientId: string;
    ingredientName: string;
    quantity: number;
    unit: string;
    unitRate: number;
    lineCost: number;
  }>;
}
