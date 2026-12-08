import { BaseUnit, IngredientCategory } from '../types/ingredient';
import { MealType, PatternIntensity } from '../types/recipe';

export const PATTERN_INTENSITY_BADGE: Record<PatternIntensity, string> = {
  Light: 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300 border-sky-200 dark:border-sky-800',
  Medium: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  Heavy: 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300 border-rose-200 dark:border-rose-800',
};

export const BASE_UNITS: BaseUnit[] = ['kg', 'g', 'L', 'ml', 'pcs', 'pack', 'dozen'];

export const INGREDIENT_CATEGORIES: IngredientCategory[] = [
  'Grains & Pulses',
  'Vegetables & Fruits',
  'Dairy & Paneer',
  'Spices & Seasoning',
  'Oils & Ghee',
  'Sweeteners',
  'Bakery & Nuts',
  'Others',
];

export const MEAL_TYPES: MealType[] = [
  'Breakfast',
  'Lunch',
  'High Tea / Snacks',
  'Dinner',
  'Special Feast',
];

export const DEFAULT_CYCLE_START_DATE = '2026-11-01';
export const TOTAL_CYCLE_DAYS = 15;

export const DEFAULT_MEAL_HEADCOUNTS = {
  breakfast: 15,
  brahmacariBreakfast: 10,
  lunch: 15,
  brahmacariLunch: 10,
  dinner: 30,
} as const;

export const DAYS_OF_WEEK = [
  { value: 0 as const, label: 'Sunday', short: 'Sun' },
  { value: 1 as const, label: 'Monday', short: 'Mon' },
  { value: 2 as const, label: 'Tuesday', short: 'Tue' },
  { value: 3 as const, label: 'Wednesday', short: 'Wed' },
  { value: 4 as const, label: 'Thursday', short: 'Thu' },
  { value: 5 as const, label: 'Friday', short: 'Fri' },
  { value: 6 as const, label: 'Saturday', short: 'Sat' },
];
