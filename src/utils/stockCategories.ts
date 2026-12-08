import { IngredientStockItem, StockCategory } from '../types/stock';

/**
 * Single source of truth for stock item categories across Stock, Menu, and Shopping views.
 */
export const STOCK_CATEGORIES: readonly StockCategory[] = [
  'Grocery',
  'Vegetables',
  'Fruits',
  'Dairy',
];

const CATEGORY_KEYWORDS: Record<Exclude<StockCategory, 'Grocery'>, string[]> = {
  Vegetables: [
    'tomato',
    'potato',
    'aloo',
    'spinach',
    'palak',
    'methi',
    'fenugreek',
    'coriander',
    'dhania',
    'carrot',
    'gajar',
    'cabbage',
    'cauliflower',
    'gobi',
    'gobhi',
    'brinjal',
    'eggplant',
    'baingan',
    'okra',
    'bhindi',
    'peas',
    'matar',
    'beans',
    'bottle gourd',
    'lauki',
    'dudhi',
    'ridge gourd',
    'turai',
    'bitter gourd',
    'karela',
    'pumpkin',
    'kaddu',
    'capsicum',
    'bell pepper',
    'chilli',
    'chili',
    'mirchi',
    'ginger',
    'adrak',
    'cucumber',
    'kheera',
    'radish',
    'mooli',
    'beetroot',
    'turnip',
    'sweet potato',
    'shakarkand',
    'yam',
    'arbi',
    'drumstick',
    'moringa',
    'broccoli',
    'zucchini',
    'mushroom',
    'curry leaf',
    'curry leaves',
    'mint',
    'pudina',
    'lemon',
    'nimbu',
  ],
  Fruits: [
    'apple',
    'banana',
    'kela',
    'mango',
    'aam',
    'papaya',
    'orange',
    'santra',
    'grape',
    'grapes',
    'pomegranate',
    'anar',
    'watermelon',
    'muskmelon',
    'pineapple',
    'guava',
    'amrood',
    'chikoo',
    'sapota',
    'pear',
    'plum',
    'peach',
    'kiwi',
    'strawberry',
    'blueberry',
    'cherry',
    'fig',
    'anjeer',
    'date',
    'dates',
    'khajoor',
    'coconut',
    'nariyal',
    'lychee',
    'jackfruit',
    'custard apple',
    'sitaphal',
    'mosambi',
  ],
  Dairy: [
    'milk',
    'doodh',
    'ghee',
    'butter',
    'makhan',
    'makkhan',
    'curd',
    'dahi',
    'yogurt',
    'yoghurt',
    'paneer',
    'cheese',
    'cream',
    'malai',
    'khoya',
    'mawa',
    'chhena',
    'buttermilk',
    'chaas',
    'lassi',
    'condensed milk',
    'milk powder',
    'rabri',
  ],
};

/**
 * Infers the most likely StockCategory from an ingredient name while preserving 'Grocery' as fallback.
 */
export function inferStockCategory(name: string): StockCategory {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return 'Grocery';

  for (const category of ['Vegetables', 'Fruits', 'Dairy'] as const) {
    if (CATEGORY_KEYWORDS[category].some((kw) => normalized.includes(kw))) {
      return category;
    }
  }
  return 'Grocery';
}

export interface GroupedStockCategory {
  category: StockCategory;
  items: IngredientStockItem[];
}

/**
 * Groups stock items by StockCategory (sorted alphabetically inside each group) for organized dropdowns.
 */
export function groupStockItemsByCategory(items: IngredientStockItem[]): GroupedStockCategory[] {
  return STOCK_CATEGORIES.map((category) => ({
    category,
    items: items
      .filter((item) => item.category === category)
      .sort((a, b) => a.name.localeCompare(b.name)),
  })).filter((group) => group.items.length > 0);
}
