import { describe, it, expect } from 'vitest';
import { getFilteredBrandGroups } from '../../utils/sattvicBrands';
import { IngredientStockItem } from '../../types/stock';

describe('sattvicBrands', () => {
  it('prioritizes Dairy brands when Dairy category is active and filters by search query', () => {
    const groups = getFilteredBrandGroups({ query: 'gow', category: 'Dairy' });
    expect(groups.length).toBeGreaterThan(0);
    expect(groups[0].label).toBe('Recommended for Dairy');
    expect(groups[0].brands).toContain('Gowardhan');
  });

  it('includes custom center stock brands at the top without duplicating curated brands', () => {
    const stockItems: IngredientStockItem[] = [
      {
        id: '1',
        centerId: 'ponda',
        name: 'Ghee',
        brand: 'Ponda Temple Dairy',
        category: 'Dairy',
        measureIndex: 'litre',
        currentStock: 5,
        price: 700,
        reorderLevel: 2,
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: '2',
        centerId: 'ponda',
        name: 'Butter',
        brand: 'Amul',
        category: 'Dairy',
        measureIndex: 'kg',
        currentStock: 2,
        price: 500,
        reorderLevel: 1,
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];

    const groups = getFilteredBrandGroups({ query: '', category: 'Dairy', stockItems });
    expect(groups[0].label).toBe('Your Center Brands');
    expect(groups[0].brands).toEqual(['Ponda Temple Dairy']);
  });
});
