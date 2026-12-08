import { describe, it, expect } from 'vitest';
import { inferStockCategory, groupStockItemsByCategory } from '../../utils/stockCategories';
import { IngredientStockItem } from '../../types/stock';

describe('stockCategories', () => {
  it('infers Vegetables, Fruits, Dairy, and falls back to Grocery', () => {
    expect(inferStockCategory('Fresh Tomato')).toBe('Vegetables');
    expect(inferStockCategory('Aloo')).toBe('Vegetables');
    expect(inferStockCategory('Ripe Banana')).toBe('Fruits');
    expect(inferStockCategory('Cow Ghee')).toBe('Dairy');
    expect(inferStockCategory('Fresh Paneer')).toBe('Dairy');
    expect(inferStockCategory('Toor Dal')).toBe('Grocery');
    expect(inferStockCategory('')).toBe('Grocery');
  });

  it('groups items by StockCategory sorted alphabetically and omits empty groups', () => {
    const base = {
      centerId: 'ponda',
      brand: 'Generic',
      measureIndex: 'kg' as const,
      currentStock: 10,
      price: 50,
      reorderLevel: 5,
      updatedAt: '2026-01-01T00:00:00Z',
    };
    const items: IngredientStockItem[] = [
      { ...base, id: '1', name: 'Tomato', category: 'Vegetables' },
      { ...base, id: '2', name: 'Cabbage', category: 'Vegetables' },
      { ...base, id: '3', name: 'Ghee', category: 'Dairy' },
    ];

    const grouped = groupStockItemsByCategory(items);
    expect(grouped.map((g) => g.category)).toEqual(['Vegetables', 'Dairy']);
    expect(grouped[0].items.map((i) => i.name)).toEqual(['Cabbage', 'Tomato']);
    expect(grouped[1].items.map((i) => i.name)).toEqual(['Ghee']);
  });
});
