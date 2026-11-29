import { MeasurableIndex, Recipe } from '../types/recipe';
import { convertToBaseUnit, roundKitchenQuantity } from './unitConverter';

export interface ScaledIngredientQuantity {
  ingredientId: string;
  quantity: number;
  unit: string;
}

export function getDefaultPortionUnit(measure: MeasurableIndex): string {
  switch (measure) {
    case 'litre':
      return 'ml';
    case 'kg':
      return 'g';
    case 'piece':
      return 'piece';
    default:
      return '';
  }
}

/**
 * Computes exact per-person portion size in `targetPortionUnit` from a batch yield and total persons fed.
 * E.g. baseYield=5 litre, personsFed=30 -> 166.67 ml/person.
 */
export function computePortionFromPersons(
  baseYield: number,
  yieldUnit: MeasurableIndex,
  personsFed: number,
  targetPortionUnit: string
): number {
  if (!baseYield || baseYield <= 0 || !personsFed || personsFed <= 0 || yieldUnit === 'per person') {
    return 0;
  }
  const yieldInTargetUnit = convertToBaseUnit(baseYield, yieldUnit, targetPortionUnit || yieldUnit);
  const raw = yieldInTargetUnit / personsFed;
  return Math.round(raw * 100) / 100;
}

/**
 * Computes how many persons 1 `baseYield` batch feeds given a per-person portion size and unit.
 * E.g. baseYield=5 litre, portion=150 ml -> 33.33 persons fed.
 */
export function computePersonsFromPortion(
  baseYield: number,
  yieldUnit: MeasurableIndex,
  portionQty: number,
  portionUnit: string
): number {
  if (!baseYield || baseYield <= 0 || !portionQty || portionQty <= 0 || yieldUnit === 'per person') {
    return 0;
  }
  const portionInYieldUnit = convertToBaseUnit(portionQty, portionUnit || yieldUnit, yieldUnit);
  if (portionInYieldUnit <= 0) return 0;
  return Math.round((baseYield / portionInYieldUnit) * 100) / 100;
}

/**
 * Resolves how many person-servings one recipe `baseYield` produces.
 * Supports:
 * 1. `per person`: uses `baseYield` directly
 * 2. Batch yield (`litre`, `kg`, `piece`) with `personsPerYield` OR `servingSizePerPerson`
 * 3. Legacy fallback to `baseYield` if no conversion fields are populated yet
 */
export function getEffectiveServingsPerYield(
  recipe: Pick<
    Recipe,
    'baseYield' | 'measurableIndex' | 'personsPerYield' | 'servingSizePerPerson' | 'servingSizeUnit' | 'conversionMode'
  >
): number {
  if (!recipe || recipe.baseYield <= 0) return 0;
  if (recipe.measurableIndex === 'per person') {
    return recipe.baseYield;
  }

  const fromPortion = () => {
    if (!recipe.servingSizePerPerson || recipe.servingSizePerPerson <= 0) return 0;
    const perPersonInYieldUnit = convertToBaseUnit(
      recipe.servingSizePerPerson,
      recipe.servingSizeUnit || recipe.measurableIndex,
      recipe.measurableIndex
    );
    return perPersonInYieldUnit > 0 ? recipe.baseYield / perPersonInYieldUnit : 0;
  };

  if (recipe.conversionMode === 'serving_size') {
    const p = fromPortion();
    if (p > 0) return p;
  }

  if (recipe.personsPerYield && recipe.personsPerYield > 0) {
    return recipe.personsPerYield;
  }

  const fallbackPortion = fromPortion();
  if (fallbackPortion > 0) return fallbackPortion;

  return recipe.baseYield;
}

/**
 * Returns the recipe batch multiplier needed to feed `targetHeadcount` persons.
 */
export function getRecipeScaleMultiplier(
  recipe: Pick<
    Recipe,
    'baseYield' | 'measurableIndex' | 'personsPerYield' | 'servingSizePerPerson' | 'servingSizeUnit' | 'conversionMode'
  >,
  targetHeadcount: number
): number {
  if (!recipe || recipe.baseYield <= 0 || targetHeadcount <= 0) return 0;
  const effectiveServings = getEffectiveServingsPerYield(recipe);
  return effectiveServings > 0 ? targetHeadcount / effectiveServings : 0;
}

/**
 * Scales recipe ingredient quantities according to actual target headcount.
 * Formulas are pattern-based using effective person servings per batch yield,
 * and enforce kitchen rounding: piece = whole, kg = 0.25 step, litre = 0.5 step.
 */
export function scaleRecipeForHeadcount(
  recipe: Recipe,
  targetHeadcount: number
): ScaledIngredientQuantity[] {
  const multiplier = getRecipeScaleMultiplier(recipe, targetHeadcount);
  if (multiplier <= 0) {
    return [];
  }

  return recipe.ingredients.map((item) => {
    const rawQty = item.quantity * multiplier;
    return {
      ingredientId: item.ingredientId,
      quantity: roundKitchenQuantity(rawQty, item.unit),
      unit: item.unit,
    };
  });
}
