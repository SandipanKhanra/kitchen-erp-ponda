import { describe, it, expect } from 'vitest';
import { calculateWeightedAveragePrice, deductStock } from '../stockEngine';
import { IngredientStockItem } from '../../types/stock';

describe('stockEngine', () => {
  it('computes weighted average price when existing stock has a non-zero price', () => {
    const result = calculateWeightedAveragePrice(10, 50, 10, 70);
    expect(result).toEqual({
      newStock: 20,
      newAdjustedPrice: 60,
      totalCost: 700,
    });
  });

  it('values zero-priced opening stock at the new purchase rate instead of diluting average', () => {
    const result = calculateWeightedAveragePrice(10, 0, 5, 100);
    expect(result).toEqual({
      newStock: 15,
      newAdjustedPrice: 100,
      totalCost: 500,
    });
  });

  it('deducts stock without going below zero', () => {
    const item: IngredientStockItem = {
      id: 's1',
      centerId: 'ponda',
      name: 'Basmati Rice',
      brand: 'Generic',
      category: 'Grocery',
      measureIndex: 'kg',
      currentStock: 8,
      price: 80,
      reorderLevel: 5,
      updatedAt: '2026-01-01T00:00:00Z',
    };

    expect(deductStock(item, 3.25).currentStock).toBe(4.75);
    expect(deductStock(item, 25).currentStock).toBe(0);
  });
});
