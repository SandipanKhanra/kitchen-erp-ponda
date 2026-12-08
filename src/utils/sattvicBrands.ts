import { IngredientStockItem, StockCategory } from '../types/stock';

export interface BrandDirectoryEntry {
  name: string;
  group: string;
  categories: StockCategory[];
}

/**
 * Curated brands commonly used in ISKCON kitchens & Sattvic cooking
 * (Go-Shala / A2 / pure dairy, staples, pure spices, cold-pressed oils, organic & local mandi).
 */
export const SATTVIC_BRANDS: readonly BrandDirectoryEntry[] = [
  // ISKCON / Goshala & Pure Dairy
  { name: "ISKCON Govinda's", group: 'ISKCON & Goshala', categories: ['Dairy', 'Grocery'] },
  { name: 'Center Goshala (Fresh A2)', group: 'ISKCON & Goshala', categories: ['Dairy'] },
  { name: 'Sri Surabhi Goshala', group: 'ISKCON & Goshala', categories: ['Dairy'] },
  { name: 'Sri Sri Tattva', group: 'Sattvic & Organic', categories: ['Grocery', 'Dairy'] },
  { name: 'Amul', group: 'Dairy & Ghee', categories: ['Dairy'] },
  { name: 'Mother Dairy', group: 'Dairy & Ghee', categories: ['Dairy'] },
  { name: 'Gowardhan', group: 'Dairy & Ghee', categories: ['Dairy'] },
  { name: 'Nandini (KMF)', group: 'Dairy & Ghee', categories: ['Dairy'] },
  { name: 'Goa Dairy', group: 'Dairy & Ghee', categories: ['Dairy'] },
  { name: 'Aashirvaad Svasti', group: 'Dairy & Ghee', categories: ['Dairy'] },
  { name: 'Two Brothers Organic Farms', group: 'ISKCON & Goshala', categories: ['Dairy', 'Grocery'] },
  { name: 'Anveshan', group: 'Sattvic & Organic', categories: ['Dairy', 'Grocery'] },
  { name: 'Barosi', group: 'Sattvic & Organic', categories: ['Dairy', 'Grocery'] },
  { name: 'Verka', group: 'Dairy & Ghee', categories: ['Dairy'] },
  { name: 'Milma', group: 'Dairy & Goshala' as string as 'Dairy & Ghee', categories: ['Dairy'] },

  // Organic & Sattvic Grocery
  { name: '24 Mantra Organic', group: 'Sattvic & Organic', categories: ['Grocery', 'Vegetables', 'Fruits'] },
  { name: 'Organic Tattva', group: 'Sattvic & Organic', categories: ['Grocery'] },
  { name: 'Pro Nature', group: 'Sattvic & Organic', categories: ['Grocery'] },
  { name: 'Organic India', group: 'Sattvic & Organic', categories: ['Grocery'] },
  { name: 'Natureland Organics', group: 'Sattvic & Organic', categories: ['Grocery'] },
  { name: 'Patanjali', group: 'Sattvic & Organic', categories: ['Grocery', 'Dairy'] },

  // Grains, Flours, Dals & Staples
  { name: 'Tata Sampann', group: 'Staples & Grains', categories: ['Grocery'] },
  { name: 'Aashirvaad', group: 'Staples & Grains', categories: ['Grocery'] },
  { name: 'Fortune', group: 'Staples & Grains', categories: ['Grocery'] },
  { name: 'Rajdhani', group: 'Staples & Grains', categories: ['Grocery'] },
  { name: 'India Gate', group: 'Staples & Grains', categories: ['Grocery'] },
  { name: 'Daawat', group: 'Staples & Grains', categories: ['Grocery'] },
  { name: 'Kohinoor', group: 'Staples & Grains', categories: ['Grocery'] },
  { name: 'Pillsbury', group: 'Staples & Grains', categories: ['Grocery'] },
  { name: 'MTR', group: 'Staples & Grains', categories: ['Grocery'] },

  // Pure Spices & Condiments (Single spices / Sattvic blends)
  { name: 'MDH', group: 'Pure Spices', categories: ['Grocery'] },
  { name: 'Everest', group: 'Pure Spices', categories: ['Grocery'] },
  { name: 'Catch', group: 'Pure Spices', categories: ['Grocery'] },
  { name: 'Badshah', group: 'Pure Spices', categories: ['Grocery'] },
  { name: 'Ramdev', group: 'Pure Spices', categories: ['Grocery'] },
  { name: 'Eastern', group: 'Pure Spices', categories: ['Grocery'] },

  // Oils, Salt, Sugar & Dry Fruits
  { name: 'Dhara', group: 'Oils & Sweeteners', categories: ['Grocery'] },
  { name: 'Saffola', group: 'Oils & Sweeteners', categories: ['Grocery'] },
  { name: 'Sundrop', group: 'Oils & Sweeteners', categories: ['Grocery'] },
  { name: 'Idhayam', group: 'Oils & Sweeteners', categories: ['Grocery'] },
  { name: 'Parachute', group: 'Oils & Sweeteners', categories: ['Grocery'] },
  { name: 'Tata Salt', group: 'Oils & Sweeteners', categories: ['Grocery'] },
  { name: 'Madhur', group: 'Oils & Sweeteners', categories: ['Grocery'] },
  { name: 'Dhampure', group: 'Oils & Sweeteners', categories: ['Grocery'] },
  { name: 'Farmley', group: 'Dry Fruits & Nuts', categories: ['Grocery', 'Fruits'] },
  { name: 'Nutraj', group: 'Dry Fruits & Nuts', categories: ['Grocery', 'Fruits'] },
  { name: 'Happilo', group: 'Dry Fruits & Nuts', categories: ['Grocery', 'Fruits'] },

  // Fresh Produce & Center Procurement
  { name: 'Center Farm / Ashram Garden', group: 'Fresh Produce', categories: ['Vegetables', 'Fruits'] },
  { name: 'Farm Fresh / Local Mandi', group: 'Fresh Produce', categories: ['Vegetables', 'Fruits', 'Grocery'] },
  { name: 'Sahyadri Farms', group: 'Fresh Produce', categories: ['Vegetables', 'Fruits'] },
  { name: 'Local Vendor / Loose Bulk', group: 'General Procurement', categories: ['Grocery', 'Vegetables', 'Fruits', 'Dairy'] },
  { name: 'Generic', group: 'General Procurement', categories: ['Grocery', 'Vegetables', 'Fruits', 'Dairy'] },
];

export interface BrandOptionGroup {
  label: string;
  brands: string[];
}

/**
 * Returns grouped, search-filtered brand suggestions prioritizing center stock brands
 * and curated brands matching the active StockCategory.
 */
export function getFilteredBrandGroups(params: {
  query: string;
  category?: StockCategory;
  stockItems?: IngredientStockItem[];
}): BrandOptionGroup[] {
  const { query, category, stockItems = [] } = params;
  const q = query.trim().toLowerCase();

  // Collect custom brands already used in this center's stock
  const curatedNamesLower = new Set(SATTVIC_BRANDS.map((b) => b.name.toLowerCase()));
  const centerBrands = Array.from(
    new Set(
      stockItems
        .map((s) => (s.brand || '').trim())
        .filter((b) => b.length > 0 && !curatedNamesLower.has(b.toLowerCase()))
    )
  ).sort((a, b) => a.localeCompare(b));

  const groups: BrandOptionGroup[] = [];

  if (centerBrands.length > 0) {
    const matchedCenter = q
      ? centerBrands.filter((b) => b.toLowerCase().includes(q))
      : centerBrands;
    if (matchedCenter.length > 0) {
      groups.push({ label: 'Your Center Brands', brands: matchedCenter });
    }
  }

  // Group curated brands: category-matched first, then remaining curated brands
  const categoryMatched = category
    ? SATTVIC_BRANDS.filter((b) => b.categories.includes(category))
    : [...SATTVIC_BRANDS];
  const otherCurated = category
    ? SATTVIC_BRANDS.filter((b) => !b.categories.includes(category))
    : [];

  const filterList = (list: readonly BrandDirectoryEntry[]) =>
    list
      .map((b) => b.name)
      .filter((name) => !q || name.toLowerCase().includes(q));

  const matchedPrimary = filterList(categoryMatched);
  if (matchedPrimary.length > 0) {
    groups.push({
      label: category ? `Recommended for ${category}` : 'ISKCON & Sattvic Brands',
      brands: matchedPrimary,
    });
  }

  const matchedOther = filterList(otherCurated);
  if (matchedOther.length > 0) {
    groups.push({
      label: 'Other Curated Brands',
      brands: matchedOther,
    });
  }

  return groups;
}
