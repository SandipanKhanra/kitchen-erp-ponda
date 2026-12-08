import React from 'react';
import { IngredientStockItem, StockCategory } from '../types/stock';
import { AuditActionType, AuditLogEntry } from '../types/audit';
import { kitchenDbService } from '../services/kitchenDbService';
import { calculateWeightedAveragePrice } from '../core/stockEngine';

interface UseStockActionsParams {
  centerId: string;
  centerName: string;
  user: {
    uid: string;
    name: string;
    role: string;
  };
  stockMap: Map<string, IngredientStockItem>;
  setStockItems: React.Dispatch<React.SetStateAction<IngredientStockItem[]>>;
  setAuditLogs: React.Dispatch<React.SetStateAction<AuditLogEntry[]>>;
}

/**
 * Encapsulates all inventory stock CRUD, purchase price averaging, and audit logging.
 */
export function useStockActions({
  centerId,
  centerName,
  user,
  stockMap,
  setStockItems,
  setAuditLogs,
}: UseStockActionsParams) {
  const persistStockUpdateAndAudit = async (
    updatedItem: IngredientStockItem,
    actionType: AuditActionType,
    entityName: string,
    details: AuditLogEntry['details']
  ) => {
    setStockItems((prev) => prev.map((s) => (s.id === updatedItem.id ? updatedItem : s)));
    await kitchenDbService.saveCenterStockItem(centerId, updatedItem);

    const log = await kitchenDbService.logAuditAction({
      centerId,
      centerName,
      category: 'stock',
      actionType,
      entityId: updatedItem.id,
      entityName,
      performedByUid: user.uid,
      performedByName: user.name,
      performedByRole: user.role,
      details,
    });

    setAuditLogs((prev) => [log, ...prev]);
  };

  const recordStockPurchase = async (data: {
    ingredientId: string;
    purchasedQty: number;
    purchasedUnitPrice: number;
    notes?: string;
  }) => {
    const item = stockMap.get(data.ingredientId);
    if (!item) return;

    const { newStock, newAdjustedPrice } = calculateWeightedAveragePrice(
      item.currentStock,
      item.price,
      data.purchasedQty,
      data.purchasedUnitPrice
    );

    const updatedItem: IngredientStockItem = {
      ...item,
      centerId,
      currentStock: newStock,
      price: newAdjustedPrice,
      lastPurchasePrice: data.purchasedUnitPrice,
      updatedAt: new Date().toISOString(),
    };

    await persistStockUpdateAndAudit(updatedItem, 'STOCK_PURCHASE', item.name, {
      summary: `Purchased ${data.purchasedQty} ${item.measureIndex} of "${item.name}" at ₹${data.purchasedUnitPrice.toFixed(2)}/${item.measureIndex}. Moving average price adjusted: ₹${item.price.toFixed(2)} → ₹${newAdjustedPrice.toFixed(2)}. Total stock: ${item.currentStock} → ${newStock} ${item.measureIndex}`,
      previousValue: { stock: item.currentStock, price: item.price },
      newValue: { stock: newStock, price: newAdjustedPrice },
      quantity: data.purchasedQty,
      unitPrice: data.purchasedUnitPrice,
      totalCost: data.purchasedQty * data.purchasedUnitPrice,
      notes: data.notes,
    });
  };

  const updateStockPrice = async (id: string, newPrice: number) => {
    const item = stockMap.get(id);
    if (!item) return;

    const oldPrice = item.price;
    const updatedItem: IngredientStockItem = {
      ...item,
      price: newPrice,
      updatedAt: new Date().toISOString(),
    };

    await persistStockUpdateAndAudit(updatedItem, 'STOCK_PRICE_UPDATE', item.name, {
      summary: `Direct price adjustment for "${item.name}": ₹${oldPrice.toFixed(2)} → ₹${newPrice.toFixed(2)} / ${item.measureIndex}`,
      previousValue: oldPrice,
      newValue: newPrice,
    });
  };

  const updateStockCount = async (id: string, newCount: number) => {
    const item = stockMap.get(id);
    if (!item) return;

    const oldCount = item.currentStock;
    const updatedItem: IngredientStockItem = {
      ...item,
      currentStock: newCount,
      updatedAt: new Date().toISOString(),
    };

    await persistStockUpdateAndAudit(updatedItem, 'STOCK_COUNT_UPDATE', item.name, {
      summary: `Physical inventory count adjusted for "${item.name}": ${oldCount} → ${newCount} ${item.measureIndex}`,
      previousValue: oldCount,
      newValue: newCount,
    });
  };

  const updateStockItemDetails = async (
    id: string,
    patch: { currentStock?: number; price?: number; category?: StockCategory; brand?: string }
  ) => {
    const item = stockMap.get(id);
    if (!item) return;

    const nextStock = patch.currentStock ?? item.currentStock;
    const nextPrice = patch.price ?? item.price;
    const nextCategory = patch.category ?? item.category;
    const nextBrand = patch.brand !== undefined ? patch.brand.trim() || 'Generic' : item.brand;

    const changes: string[] = [];
    if (nextStock !== item.currentStock) {
      changes.push(`stock ${item.currentStock} → ${nextStock} ${item.measureIndex}`);
    }
    if (nextPrice !== item.price) {
      changes.push(`price ₹${item.price.toFixed(2)} → ₹${nextPrice.toFixed(2)}`);
    }
    if (nextCategory !== item.category) {
      changes.push(`category ${item.category} → ${nextCategory}`);
    }
    if (nextBrand !== item.brand) {
      changes.push(`brand "${item.brand}" → "${nextBrand}"`);
    }
    if (changes.length === 0) return;

    const updatedItem: IngredientStockItem = {
      ...item,
      currentStock: nextStock,
      price: nextPrice,
      category: nextCategory,
      brand: nextBrand,
      updatedAt: new Date().toISOString(),
    };

    await persistStockUpdateAndAudit(
      updatedItem,
      nextPrice !== item.price && nextStock === item.currentStock
        ? 'STOCK_PRICE_UPDATE'
        : 'STOCK_COUNT_UPDATE',
      item.name,
      {
        summary: `Updated "${item.name}": ${changes.join(', ')}`,
        previousValue: {
          currentStock: item.currentStock,
          price: item.price,
          category: item.category,
          brand: item.brand,
        },
        newValue: {
          currentStock: nextStock,
          price: nextPrice,
          category: nextCategory,
          brand: nextBrand,
        },
      }
    );
  };

  const toggleStockPriorityUse = async (id: string, priorityUse: boolean) => {
    const item = stockMap.get(id);
    if (!item) return;

    const updatedItem: IngredientStockItem = {
      ...item,
      priorityUse,
      updatedAt: new Date().toISOString(),
    };

    await persistStockUpdateAndAudit(updatedItem, 'STOCK_COUNT_UPDATE', item.name, {
      summary: priorityUse
        ? `Marked "${item.name}" (${item.category}) as "Use First / Surplus" for priority menu consumption.`
        : `Removed "Use First / Surplus" priority flag from "${item.name}".`,
      previousValue: Boolean(item.priorityUse),
      newValue: priorityUse,
    });
  };

  const addNewStockItem = async (
    itemData: Omit<IngredientStockItem, 'id' | 'centerId' | 'updatedAt'>
  ) => {
    const newItem: IngredientStockItem = {
      ...itemData,
      id: `stk_${Date.now()}`,
      centerId,
      updatedAt: new Date().toISOString(),
    };

    setStockItems((prev) => [newItem, ...prev]);
    await kitchenDbService.saveCenterStockItem(centerId, newItem);

    const log = await kitchenDbService.logAuditAction({
      centerId,
      centerName,
      category: 'stock',
      actionType: 'STOCK_ADD',
      entityId: newItem.id,
      entityName: newItem.name,
      performedByUid: user.uid,
      performedByName: user.name,
      performedByRole: user.role,
      details: {
        summary: `Added new stock item "${newItem.name}" (${newItem.category}) with initial stock of ${newItem.currentStock} ${newItem.measureIndex} at ₹${newItem.price.toFixed(2)}/${newItem.measureIndex}`,
        newValue: newItem,
        quantity: newItem.currentStock,
        unitPrice: newItem.price,
      },
    });

    setAuditLogs((prev) => [log, ...prev]);
    return newItem;
  };

  return {
    recordStockPurchase,
    updateStockPrice,
    updateStockCount,
    updateStockItemDetails,
    toggleStockPriorityUse,
    addNewStockItem,
  };
}
