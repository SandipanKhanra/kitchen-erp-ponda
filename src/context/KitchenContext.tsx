import React, { createContext, useContext, useState, useMemo, useEffect, useRef } from 'react';
import { useAuth } from './AuthContext';
import { IngredientStockItem, StockAdjustmentEntry, StockCategory } from '../types/stock';
import { Recipe, MenuPattern, CalculatedRecipeCost } from '../types/recipe';
import { Program } from '../types/program';
import { FifteenDayMenuPlan, MealSlotKey } from '../types/menu';
import { PeriodRequirementSummary } from '../types/requisition';
import { AuditLogEntry, AuditCategory } from '../types/audit';
import { AppNotification } from '../types/notification';
import { kitchenDbService } from '../services/kitchenDbService';
import { emailNotificationService } from '../services/emailNotificationService';
import { workerNotificationService } from '../services/workerNotificationService';
import { notificationRepository } from '../services/repositories/NotificationRepository';
import { pushNotificationService } from '../services/pushNotificationService';
import { createEmpty15DayMenu, formatDateISO } from '../core/rotationEngine';
import {
  buildNewMenuPlan,
  findPreviousCyclePlan,
  selectDefaultActivePlan,
  sortMenuPlansChronologically,
  validatePlanSchedule,
} from '../core/menuPlanUtils';
import { resolveCenterLocation } from '../core/gaurabdaCalendarEngine';
import { calculateWeightedAveragePrice, deductStock } from '../core/stockEngine';
import { calculateDayWiseAndShoppingRequirements } from '../core/daywiseRequirementCalculator';
import { validateMenuRepetition, RepetitionViolation } from '../core/repetitionValidator';
import { formatUserRole } from '../utils/formatters';

interface KitchenContextType {
  // Theme state
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  // Stock & Inventory (Isolated by Center, synced with Firebase)
  stockItems: IngredientStockItem[];
  stockMap: Map<string, IngredientStockItem>;
  recordStockPurchase: (data: {
    ingredientId: string;
    purchasedQty: number;
    purchasedUnitPrice: number;
    notes?: string;
  }) => Promise<void>;
  updateStockPrice: (id: string, newPrice: number) => Promise<void>;
  updateStockCount: (id: string, newCount: number) => Promise<void>;
  updateStockItemDetails: (
    id: string,
    patch: { currentStock?: number; price?: number; category?: StockCategory; brand?: string }
  ) => Promise<void>;
  toggleStockPriorityUse: (id: string, priorityUse: boolean) => Promise<void>;
  addNewStockItem: (item: Omit<IngredientStockItem, 'id' | 'centerId' | 'updatedAt'>) => Promise<IngredientStockItem>;
  // Recipes (Isolated by Center, synced with Firebase)
  recipes: Recipe[];
  recipeMap: Map<string, Recipe>;
  saveRecipe: (recipe: Recipe) => Promise<void>;
  deleteRecipe: (id: string) => Promise<void>;
  // Patterns (User / Admin / SAdmin)
  patterns: MenuPattern[];
  savePattern: (pattern: MenuPattern) => Promise<void>;
  deletePattern: (id: string) => Promise<void>;
  // Weekly Dinner Programs (User / Admin / SAdmin)
  programs: Program[];
  saveProgram: (program: Program) => Promise<void>;
  deleteProgram: (id: string) => Promise<void>;
  // 15-Day Menu Plans (Multi-Plan Advance Scheduling) & Maker-Checker Workflow
  menuPlans: FifteenDayMenuPlan[];
  activeMenuPlan: FifteenDayMenuPlan;
  selectedPlanId: string;
  selectMenuPlan: (planId: string) => void;
  createMenuPlan: (params: {
    startDate: string;
    title?: string;
    mode: 'autofill' | 'copy' | 'blank';
    sourcePlanId?: string;
  }) => Promise<{ success: boolean; plan?: FifteenDayMenuPlan; error?: string }>;
  deleteMenuPlan: (planId: string) => Promise<{ success: boolean; error?: string }>;
  saveMenuPlan: (
    plan: FifteenDayMenuPlan,
    options?: { recordAudit?: boolean; auditSummary?: string }
  ) => Promise<void>;
  approveMenuPlan: (planId: string) => Promise<{ success: boolean; error?: string }>;
  rejectMenuPlan: (planId: string, reason: string) => Promise<void>;
  canApprovePlan: (plan: FifteenDayMenuPlan) => boolean;
  canApproveActiveMenu: boolean;
  repetitionCheck: { isValid: boolean; violations: RepetitionViolation[] };
  // Requisition Summary & Meal/Daily Stock Deduction
  requisitionSummary: PeriodRequirementSummary;
  confirmMealStockUsage: (
    dayNumber: number,
    mealKey: MealSlotKey,
    items: Array<{ ingredientId: string; actualQty: number }>,
    planId?: string
  ) => Promise<void>;
  revertMealStockUsage: (
    dayNumber: number,
    mealKey: MealSlotKey,
    planId?: string
  ) => Promise<void>;
  confirmDayStockUsage: (
    dayNumber: number,
    items: Array<{ ingredientId: string; actualQty: number }>,
    planId?: string
  ) => Promise<void>;
  revertDayStockUsage: (dayNumber: number, planId?: string) => Promise<void>;
  // Audit Trail & Logging
  auditLogs: AuditLogEntry[];
  isAuditModalOpen: boolean;
  auditModalCategory?: AuditCategory;
  openAuditModal: (category?: AuditCategory) => void;
  closeAuditModal: () => void;
  refreshAuditLogs: () => Promise<void>;
  isSyncing: boolean;
  syncAllWithFirestore: () => Promise<void>;
  // In-App & Push Notifications
  notifications: AppNotification[];
  unreadNotificationCount: number;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const KitchenContext = createContext<KitchenContextType | null>(null);

export const KitchenProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentCenter, currentUser, isAdmin, isSAdmin, isUserApproved, allUsers } = useAuth();

  // Dark / Light Theme
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('kitchen_theme');
      if (saved === 'dark' || saved === 'light') return saved;
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const applyTheme = (targetTheme: 'light' | 'dark') => {
    const isDark = targetTheme === 'dark';
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
      if (document.body) {
        document.body.classList.add('dark');
        document.body.setAttribute('data-theme', 'dark');
      }
    } else {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
      if (document.body) {
        document.body.classList.remove('dark');
        document.body.setAttribute('data-theme', 'light');
      }
    }
    try {
      localStorage.setItem('kitchen_theme', targetTheme);
    } catch (e) {
      console.warn('Failed to save theme in localStorage', e);
    }
  };

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      applyTheme(next);
      return next;
    });
  };

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  // Center-scoped Stock (Synced with Firebase)
  const [stockItems, setStockItems] = useState<IngredientStockItem[]>([]);
  const stockMap = useMemo(() => new Map(stockItems.map((s) => [s.id, s])), [stockItems]);

  // Center-scoped Recipes (Synced with Firebase)
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const recipeMap = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);

  // Center-scoped Patterns
  const [patterns, setPatterns] = useState<MenuPattern[]>([]);

  // Center-scoped Weekly Dinner Programs
  const [programs, setPrograms] = useState<Program[]>([]);

  // Multi-Plan 15-Day Menu Schedule with Maker-Checker
  const [menuPlans, setMenuPlans] = useState<FifteenDayMenuPlan[]>(() => [
    createEmpty15DayMenu(currentCenter.id || 'default'),
  ]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');

  const activeMenuPlan = useMemo(() => {
    if (menuPlans.length === 0) {
      return createEmpty15DayMenu(currentCenter.id || 'default');
    }
    return (
      menuPlans.find((p) => p.id === selectedPlanId) ||
      selectDefaultActivePlan(menuPlans, formatDateISO(new Date())) ||
      menuPlans[0]
    );
  }, [menuPlans, selectedPlanId, currentCenter.id]);

  const selectMenuPlan = (planId: string) => {
    setSelectedPlanId(planId);
  };

  // Audit Logs (Center-Specific)
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [auditModalCategory, setAuditModalCategory] = useState<AuditCategory | undefined>();
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const notifInitializedRef = useRef<boolean>(false);

  // Real-time center notifications + automatic PWA/OS push alert for newly arrived unread items
  useEffect(() => {
    if (!currentCenter.id || !currentUser.uid || !isUserApproved || currentUser.needsCenterSelection) return;
    notifInitializedRef.current = false;
    seenNotifIdsRef.current = new Set();

    // Purge notifications older than current month (fire and forget)
    notificationRepository.deleteOldNotifications(currentCenter.id).catch(() => {});

    const unsub = notificationRepository.subscribeToCenterNotifications(
      currentCenter.id,
      (items) => {
        setNotifications(items);
        if (!notifInitializedRef.current) {
          items.forEach((n) => seenNotifIdsRef.current.add(n.id));
          notifInitializedRef.current = true;
          return;
        }
        items.forEach((n) => {
          if (seenNotifIdsRef.current.has(n.id)) return;
          seenNotifIdsRef.current.add(n.id);
          const isTargeted =
            n.targetUids.length === 0 || n.targetUids.includes(currentUser.uid);
          const isUnread = !n.readBy.includes(currentUser.uid);
          if (isTargeted && isUnread && n.createdByUid !== currentUser.uid) {
            const path =
              n.actionTab === 'menu_planner'
                ? '/menu-planner'
                : n.actionTab === 'admin_users'
                ? '/center-admin'
                : `/${n.actionTab}`;
            pushNotificationService.showNotification(n.title, n.message, path);
          }
        });
      }
    );

    return () => unsub();
  }, [currentCenter.id, currentUser.uid, isUserApproved, currentUser.needsCenterSelection]);

  const userNotifications = useMemo(
    () =>
      notifications.filter(
        (n) => n.targetUids.length === 0 || n.targetUids.includes(currentUser.uid)
      ),
    [notifications, currentUser.uid]
  );

  const unreadNotificationCount = useMemo(
    () => userNotifications.filter((n) => !n.readBy.includes(currentUser.uid)).length,
    [userNotifications, currentUser.uid]
  );

  const markNotificationRead = async (id: string) => {
    if (!currentCenter.id || !currentUser.uid) return;
    setNotifications((prev) =>
      prev.map((n) =>
        n.id === id && !n.readBy.includes(currentUser.uid)
          ? { ...n, readBy: [...n.readBy, currentUser.uid] }
          : n
      )
    );
    await notificationRepository.markAsRead(currentCenter.id, id, currentUser.uid);
  };

  const markAllNotificationsRead = async () => {
    if (!currentCenter.id || !currentUser.uid) return;
    const unread = userNotifications.filter((n) => !n.readBy.includes(currentUser.uid));
    setNotifications((prev) =>
      prev.map((n) =>
        !n.readBy.includes(currentUser.uid)
          ? { ...n, readBy: [...n.readBy, currentUser.uid] }
          : n
      )
    );
    await Promise.all(
      unread.map((n) => notificationRepository.markAsRead(currentCenter.id, n.id, currentUser.uid))
    );
  };

  // Load center-specific data from Firestore and local cache whenever center switches
  useEffect(() => {
    if (!currentCenter.id || !currentUser.uid || !isUserApproved || currentUser.needsCenterSelection) return;
    let isMounted = true;

    const loadCenterData = async () => {
      setIsSyncing(true);
      try {
        const [centerStock, centerRecipes, centerPatterns, centerPrograms, centerPlans, centerLogs] =
          await Promise.all([
            kitchenDbService.fetchCenterStock(currentCenter.id),
            kitchenDbService.fetchCenterRecipes(currentCenter.id),
            kitchenDbService.fetchCenterPatterns(currentCenter.id),
            kitchenDbService.fetchCenterPrograms(currentCenter.id),
            kitchenDbService.fetchCenterMenuPlans(currentCenter.id),
            kitchenDbService.fetchCenterAuditLogs(currentCenter.id),
          ]);

        if (isMounted) {
          const sanitizedPlans = sortMenuPlansChronologically(
            centerPlans.map((plan) => {
              if (!plan.approvedByName) return plan;
              const approverUid = plan.approvedBy;
              const approverUser =
                allUsers?.find((u) => u.uid === approverUid) ||
                (currentUser.uid === approverUid ? currentUser : null);
              if (approverUser) {
                const baseName = plan.approvedByName.replace(/\s*\((Super Admin|Admin|Devotee|User)\)\s*$/i, '').trim();
                return {
                  ...plan,
                  approvedByName: `${baseName || approverUser.name} (${formatUserRole(approverUser.role)})`,
                };
              }
              return plan;
            })
          );

          setStockItems(centerStock);
          setRecipes(centerRecipes);
          setPatterns(centerPatterns);
          setPrograms(centerPrograms);
          setMenuPlans(sanitizedPlans);
          setSelectedPlanId((prevId) => {
            if (prevId && sanitizedPlans.some((p) => p.id === prevId)) return prevId;
            return (
              selectDefaultActivePlan(sanitizedPlans, formatDateISO(new Date()))?.id ||
              sanitizedPlans[0]?.id ||
              ''
            );
          });
          setAuditLogs(centerLogs);

          // Asynchronously ensure all entities and center document are created in Firestore
          kitchenDbService
            .syncAllEntitiesToFirestore(currentCenter.id, currentCenter)
            .catch((e) => console.warn('Background entity Firestore sync notice:', e));
        }
      } catch (err) {
        console.warn(`Error syncing data for center ${currentCenter.id}:`, err);
      } finally {
        if (isMounted) setIsSyncing(false);
      }
    };

    loadCenterData();

    return () => {
      isMounted = false;
    };
  }, [currentCenter.id, currentUser.uid, isUserApproved, currentUser.needsCenterSelection]);

  const openAuditModal = (category?: AuditCategory) => {
    setAuditModalCategory(category);
    setIsAuditModalOpen(true);
  };

  const closeAuditModal = () => {
    setIsAuditModalOpen(false);
  };

  const refreshAuditLogs = async () => {
    const logs = await kitchenDbService.fetchCenterAuditLogs(currentCenter.id);
    setAuditLogs(logs);
  };

  // Stock Purchase & Moving Weighted Average Price Recalculation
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
      centerId: currentCenter.id,
      currentStock: newStock,
      price: newAdjustedPrice,
      lastPurchasePrice: data.purchasedUnitPrice,
      updatedAt: new Date().toISOString(),
    };

    // Update local state
    setStockItems((prev) =>
      prev.map((s) => (s.id === data.ingredientId ? updatedItem : s))
    );

    // Sync to Firestore
    await kitchenDbService.saveCenterStockItem(currentCenter.id, updatedItem);

    // Record Audit Log
    const log = await kitchenDbService.logAuditAction({
      centerId: currentCenter.id,
      centerName: currentCenter.name,
      category: 'stock',
      actionType: 'STOCK_PURCHASE',
      entityId: item.id,
      entityName: item.name,
      performedByUid: currentUser.uid,
      performedByName: currentUser.name,
      performedByRole: currentUser.role,
      details: {
        summary: `Purchased ${data.purchasedQty} ${item.measureIndex} of "${item.name}" at ₹${data.purchasedUnitPrice.toFixed(2)}/${item.measureIndex}. Moving average price adjusted: ₹${item.price.toFixed(2)} → ₹${newAdjustedPrice.toFixed(2)}. Total stock: ${item.currentStock} → ${newStock} ${item.measureIndex}`,
        previousValue: { stock: item.currentStock, price: item.price },
        newValue: { stock: newStock, price: newAdjustedPrice },
        quantity: data.purchasedQty,
        unitPrice: data.purchasedUnitPrice,
        totalCost: data.purchasedQty * data.purchasedUnitPrice,
        notes: data.notes,
      },
    });

    setAuditLogs((prev) => [log, ...prev]);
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

    setStockItems((prev) => prev.map((s) => (s.id === id ? updatedItem : s)));
    await kitchenDbService.saveCenterStockItem(currentCenter.id, updatedItem);

    const log = await kitchenDbService.logAuditAction({
      centerId: currentCenter.id,
      centerName: currentCenter.name,
      category: 'stock',
      actionType: 'STOCK_PRICE_UPDATE',
      entityId: id,
      entityName: item.name,
      performedByUid: currentUser.uid,
      performedByName: currentUser.name,
      performedByRole: currentUser.role,
      details: {
        summary: `Direct price adjustment for "${item.name}": ₹${oldPrice.toFixed(2)} → ₹${newPrice.toFixed(2)} / ${item.measureIndex}`,
        previousValue: oldPrice,
        newValue: newPrice,
      },
    });

    setAuditLogs((prev) => [log, ...prev]);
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

    setStockItems((prev) => prev.map((s) => (s.id === id ? updatedItem : s)));
    await kitchenDbService.saveCenterStockItem(currentCenter.id, updatedItem);

    const log = await kitchenDbService.logAuditAction({
      centerId: currentCenter.id,
      centerName: currentCenter.name,
      category: 'stock',
      actionType: 'STOCK_COUNT_UPDATE',
      entityId: id,
      entityName: item.name,
      performedByUid: currentUser.uid,
      performedByName: currentUser.name,
      performedByRole: currentUser.role,
      details: {
        summary: `Physical inventory count adjusted for "${item.name}": ${oldCount} → ${newCount} ${item.measureIndex}`,
        previousValue: oldCount,
        newValue: newCount,
      },
    });

    setAuditLogs((prev) => [log, ...prev]);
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

    setStockItems((prev) => prev.map((s) => (s.id === id ? updatedItem : s)));
    await kitchenDbService.saveCenterStockItem(currentCenter.id, updatedItem);

    const log = await kitchenDbService.logAuditAction({
      centerId: currentCenter.id,
      centerName: currentCenter.name,
      category: 'stock',
      actionType:
        nextPrice !== item.price && nextStock === item.currentStock
          ? 'STOCK_PRICE_UPDATE'
          : 'STOCK_COUNT_UPDATE',
      entityId: id,
      entityName: item.name,
      performedByUid: currentUser.uid,
      performedByName: currentUser.name,
      performedByRole: currentUser.role,
      details: {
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
      },
    });

    setAuditLogs((prev) => [log, ...prev]);
  };

  const toggleStockPriorityUse = async (id: string, priorityUse: boolean) => {
    const item = stockMap.get(id);
    if (!item) return;

    const updatedItem: IngredientStockItem = {
      ...item,
      priorityUse,
      updatedAt: new Date().toISOString(),
    };

    setStockItems((prev) => prev.map((s) => (s.id === id ? updatedItem : s)));
    await kitchenDbService.saveCenterStockItem(currentCenter.id, updatedItem);

    const log = await kitchenDbService.logAuditAction({
      centerId: currentCenter.id,
      centerName: currentCenter.name,
      category: 'stock',
      actionType: 'STOCK_COUNT_UPDATE',
      entityId: id,
      entityName: item.name,
      performedByUid: currentUser.uid,
      performedByName: currentUser.name,
      performedByRole: currentUser.role,
      details: {
        summary: priorityUse
          ? `Marked "${item.name}" (${item.category}) as "Use First / Surplus" for priority menu consumption.`
          : `Removed "Use First / Surplus" priority flag from "${item.name}".`,
        previousValue: Boolean(item.priorityUse),
        newValue: priorityUse,
      },
    });

    setAuditLogs((prev) => [log, ...prev]);
  };

  const addNewStockItem = async (
    itemData: Omit<IngredientStockItem, 'id' | 'centerId' | 'updatedAt'>
  ) => {
    const newItem: IngredientStockItem = {
      ...itemData,
      id: `stk_${Date.now()}`,
      centerId: currentCenter.id,
      updatedAt: new Date().toISOString(),
    };

    setStockItems((prev) => [newItem, ...prev]);

    // Sync to Firestore
    await kitchenDbService.saveCenterStockItem(currentCenter.id, newItem);

    // Record Audit Log
    const log = await kitchenDbService.logAuditAction({
      centerId: currentCenter.id,
      centerName: currentCenter.name,
      category: 'stock',
      actionType: 'STOCK_ADD',
      entityId: newItem.id,
      entityName: newItem.name,
      performedByUid: currentUser.uid,
      performedByName: currentUser.name,
      performedByRole: currentUser.role,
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

  // Recipe Operations (Synced with Firebase per Center)
  const saveRecipe = async (recipe: Recipe) => {
    const isNew = !recipes.some((r) => r.id === recipe.id);
    const recipeWithCenter: Recipe = {
      ...recipe,
      centerId: currentCenter.id,
      updatedAt: new Date().toISOString(),
    };

    setRecipes((prev) => {
      const idx = prev.findIndex((r) => r.id === recipe.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = recipeWithCenter;
        return copy;
      }
      return [recipeWithCenter, ...prev];
    });

    // Sync to Firestore
    await kitchenDbService.saveCenterRecipe(currentCenter.id, recipeWithCenter);

    // Audit Log
    const log = await kitchenDbService.logAuditAction({
      centerId: currentCenter.id,
      centerName: currentCenter.name,
      category: 'recipe',
      actionType: isNew ? 'RECIPE_CREATE' : 'RECIPE_UPDATE',
      entityId: recipeWithCenter.id,
      entityName: recipeWithCenter.name,
      performedByUid: currentUser.uid,
      performedByName: currentUser.name,
      performedByRole: currentUser.role,
      details: {
        summary: isNew
          ? `Created recipe "${recipeWithCenter.name}" (${recipeWithCenter.mealType}, ${recipeWithCenter.occasion}, base yield: ${recipeWithCenter.baseYield} ${recipeWithCenter.measurableIndex}, ${recipeWithCenter.ingredients.length} ingredients)`
          : `Updated recipe "${recipeWithCenter.name}" details and ingredient ratios`,
        newValue: recipeWithCenter,
      },
    });

    setAuditLogs((prev) => [log, ...prev]);
  };

  const deleteRecipe = async (id: string) => {
    const existing = recipes.find((r) => r.id === id);
    setRecipes((prev) => prev.filter((r) => r.id !== id));

    // Also unlink deleted menu from any patterns containing it
    const affectedPatterns = patterns.filter((p) => p.recipeIds.includes(id));
    if (affectedPatterns.length > 0) {
      setPatterns((prev) =>
        prev.map((p) =>
          p.recipeIds.includes(id)
            ? { ...p, recipeIds: p.recipeIds.filter((rId) => rId !== id), updatedAt: new Date().toISOString() }
            : p
        )
      );
      await Promise.all(
        affectedPatterns.map((p) =>
          kitchenDbService.saveCenterPattern(currentCenter.id, {
            ...p,
            recipeIds: p.recipeIds.filter((rId) => rId !== id),
            updatedAt: new Date().toISOString(),
          })
        )
      );
    }

    // Delete in Firestore
    await kitchenDbService.deleteCenterRecipe(currentCenter.id, id);

    if (existing) {
      const log = await kitchenDbService.logAuditAction({
        centerId: currentCenter.id,
        centerName: currentCenter.name,
        category: 'recipe',
        actionType: 'RECIPE_DELETE',
        entityId: id,
        entityName: existing.name,
        performedByUid: currentUser.uid,
        performedByName: currentUser.name,
        performedByRole: currentUser.role,
        details: {
          summary: `Deleted menu "${existing.name}" from ${currentCenter.name}`,
          previousValue: existing,
        },
      });
      setAuditLogs((prev) => [log, ...prev]);
    }
  };

  // Pattern Operations
  const savePattern = async (pattern: MenuPattern) => {
    const patternWithCenter: MenuPattern = {
      ...pattern,
      centerId: currentCenter.id,
      updatedAt: new Date().toISOString(),
    };

    setPatterns((prev) => {
      const idx = prev.findIndex((p) => p.id === pattern.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = patternWithCenter;
        return copy;
      }
      return [patternWithCenter, ...prev];
    });

    await kitchenDbService.saveCenterPattern(currentCenter.id, patternWithCenter);
  };

  const deletePattern = async (id: string) => {
    const existing = patterns.find((p) => p.id === id);
    setPatterns((prev) => prev.filter((p) => p.id !== id));
    await kitchenDbService.deleteCenterPattern(currentCenter.id, id);

    if (existing) {
      const log = await kitchenDbService.logAuditAction({
        centerId: currentCenter.id,
        centerName: currentCenter.name,
        category: 'recipe',
        actionType: 'PATTERN_DELETE',
        entityId: id,
        entityName: existing.name,
        performedByUid: currentUser.uid,
        performedByName: currentUser.name,
        performedByRole: currentUser.role,
        details: {
          summary: `Deleted pattern "${existing.name}" from ${currentCenter.name}`,
          previousValue: existing,
        },
      });
      setAuditLogs((prev) => [log, ...prev]);
    }
  };

  // Weekly Dinner Program Operations
  const saveProgram = async (program: Program) => {
    const isNew = !programs.some((p) => p.id === program.id);
    const programWithCenter: Program = {
      ...program,
      centerId: currentCenter.id,
      mealSlot: program.mealSlot || 'dinner',
      updatedAt: new Date().toISOString(),
    };

    setPrograms((prev) => {
      const idx = prev.findIndex((p) => p.id === program.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = programWithCenter;
        return copy;
      }
      return [programWithCenter, ...prev];
    });

    await kitchenDbService.saveCenterProgram(currentCenter.id, programWithCenter);

    const slotTitle =
      programWithCenter.mealSlot.charAt(0).toUpperCase() + programWithCenter.mealSlot.slice(1);
    const log = await kitchenDbService.logAuditAction({
      centerId: currentCenter.id,
      centerName: currentCenter.name,
      category: 'menu_planner',
      actionType: isNew ? 'PROGRAM_CREATE' : 'PROGRAM_UPDATE',
      entityId: programWithCenter.id,
      entityName: programWithCenter.name,
      performedByUid: currentUser.uid,
      performedByName: currentUser.name,
      performedByRole: currentUser.role,
      details: {
        summary: `${isNew ? 'Added' : 'Updated'} ${programWithCenter.category} ${slotTitle} Program "${programWithCenter.name}" (${programWithCenter.count} count, coordinator: ${programWithCenter.coordinatorName} ${programWithCenter.coordinatorNumber})`,
        newValue: programWithCenter,
      },
    });
    setAuditLogs((prev) => [log, ...prev]);
  };

  const deleteProgram = async (id: string) => {
    const existing = programs.find((p) => p.id === id);
    setPrograms((prev) => prev.filter((p) => p.id !== id));
    await kitchenDbService.deleteCenterProgram(currentCenter.id, id);

    if (existing) {
      const log = await kitchenDbService.logAuditAction({
        centerId: currentCenter.id,
        centerName: currentCenter.name,
        category: 'menu_planner',
        actionType: 'PROGRAM_DELETE',
        entityId: id,
        entityName: existing.name,
        performedByUid: currentUser.uid,
        performedByName: currentUser.name,
        performedByRole: currentUser.role,
        details: {
          summary: `Deleted program "${existing.name}" from ${currentCenter.name}`,
          previousValue: existing,
        },
      });
      setAuditLogs((prev) => [log, ...prev]);
    }
  };

  // Create a new advance 15-Day Menu Plan (up to 6 active/upcoming plans / 3 months ahead, zero overlap)
  const createMenuPlan = async (params: {
    startDate: string;
    title?: string;
    mode: 'autofill' | 'copy' | 'blank';
    sourcePlanId?: string;
  }): Promise<{ success: boolean; plan?: FifteenDayMenuPlan; error?: string }> => {
    if (!isUserApproved) {
      return {
        success: false,
        error: 'Your account must be approved by a Center Admin before creating menu plans.',
      };
    }
    const validation = validatePlanSchedule({
      startDate: params.startDate,
      plans: menuPlans,
      isNewPlan: true,
    });
    if (!validation.isValid) {
      return { success: false, error: validation.reason || 'Invalid schedule dates.' };
    }

    const isCreatedBySAdmin = currentUser.role === 'sadmin' || isSAdmin;
    const centerLocation = resolveCenterLocation(currentCenter);
    const sourcePlan = params.sourcePlanId
      ? menuPlans.find((p) => p.id === params.sourcePlanId)
      : undefined;

    const newPlan = buildNewMenuPlan({
      centerId: currentCenter.id,
      startDate: params.startDate,
      title: params.title,
      createdBy: currentUser.uid,
      createdByName: `${currentUser.name} (${formatUserRole(currentUser.role)})`,
      createdByRole: currentUser.role === 'sadmin' ? 'sadmin' : currentUser.role === 'admin' ? 'admin' : 'user',
      mode: params.mode,
      recipes,
      location: centerLocation,
      sourcePlan,
      stockItems,
      existingPlans: menuPlans,
      programs,
    });

    const finalizedPlan: FifteenDayMenuPlan = isCreatedBySAdmin
      ? {
          ...newPlan,
          status: 'approved',
          approvedBy: currentUser.uid,
          approvedByName: `${currentUser.name} (Super Admin)`,
          approvedAt: new Date().toISOString(),
        }
      : newPlan;

    setMenuPlans((prev) => sortMenuPlansChronologically([...prev, finalizedPlan]));
    setSelectedPlanId(finalizedPlan.id);

    await kitchenDbService.saveCenterMenuPlan(currentCenter.id, finalizedPlan);

    const log = await kitchenDbService.logAuditAction({
      centerId: currentCenter.id,
      centerName: currentCenter.name,
      category: 'menu_planner',
      actionType: 'MENU_PLAN_CREATE',
      entityId: finalizedPlan.id,
      entityName: finalizedPlan.title,
      performedByUid: currentUser.uid,
      performedByName: currentUser.name,
      performedByRole: currentUser.role,
      details: {
        summary: `Created advance 15-day menu plan "${finalizedPlan.title}" (${finalizedPlan.startDate} to ${finalizedPlan.endDate}) via ${params.mode} mode.`,
      },
    });
    setAuditLogs((prev) => [log, ...prev]);

    return { success: true, plan: finalizedPlan };
  };

  // Delete an unneeded advance plan
  const deleteMenuPlan = async (
    planId: string
  ): Promise<{ success: boolean; error?: string }> => {
    const target = menuPlans.find((p) => p.id === planId);
    if (!target) {
      return { success: false, error: 'Menu plan not found.' };
    }

    const hasStockDeduction = Object.values(target.days || {}).some(
      (d) =>
        Boolean(d?.stockDeducted) ||
        Object.values(d?.mealStockDeductions || {}).some((m) => Boolean(m?.deducted))
    );
    if (hasStockDeduction) {
      return {
        success: false,
        error: 'Cannot delete a plan with confirmed daily stock deductions. Revert stock usage first.',
      };
    }

    const canUserDelete =
      isSAdmin ||
      isAdmin ||
      (target.createdBy === currentUser.uid &&
        (target.status === 'draft' || target.status === 'rejected'));
    if (!canUserDelete) {
      return {
        success: false,
        error: 'Only Center Admins can delete submitted or approved plans.',
      };
    }

    const remaining = menuPlans.filter((p) => p.id !== planId);
    const nextList =
      remaining.length > 0 ? remaining : [createEmpty15DayMenu(currentCenter.id || 'default')];
    setMenuPlans(sortMenuPlansChronologically(nextList));
    if (selectedPlanId === planId || activeMenuPlan.id === planId) {
      const nextActive = selectDefaultActivePlan(nextList, formatDateISO(new Date())) || nextList[0];
      setSelectedPlanId(nextActive.id);
    }

    await kitchenDbService.deleteCenterMenuPlan(currentCenter.id, planId);

    const log = await kitchenDbService.logAuditAction({
      centerId: currentCenter.id,
      centerName: currentCenter.name,
      category: 'menu_planner',
      actionType: 'MENU_PLAN_DELETE',
      entityId: target.id,
      entityName: target.title,
      performedByUid: currentUser.uid,
      performedByName: currentUser.name,
      performedByRole: currentUser.role,
      details: {
        summary: `Deleted menu plan "${target.title}" (${target.startDate} to ${target.endDate}, status: ${target.status}).`,
        previousValue: { id: target.id, title: target.title, startDate: target.startDate, endDate: target.endDate, status: target.status },
      },
    });
    setAuditLogs((prev) => [log, ...prev]);

    return { success: true };
  };

  // 15-Day Menu Plan Save (Only persists to Firestore & records Audit Trail when recordAudit is true)
  const saveMenuPlan = async (
    plan: FifteenDayMenuPlan,
    options?: { recordAudit?: boolean; auditSummary?: string }
  ) => {
    if (!isUserApproved) {
      throw new Error('Your account must be approved by a Center Admin before making menu plans.');
    }
    if (options?.recordAudit) {
      const validation = validatePlanSchedule({
        startDate: plan.startDate,
        plans: menuPlans,
        excludePlanId: plan.id,
        isNewPlan: false,
      });
      if (validation.conflicts.length > 0 || validation.exceedsHorizonLimit) {
        throw new Error(validation.reason || 'Menu plan dates conflict with another scheduled cycle.');
      }
    }

    // If edited by sadmin, the menu is immediately approved and does NOT need approval again.
    // If edited by any other user or normal admin, reset status to pending_approval under Maker-Checker.
    const isEditedBySAdmin = currentUser.role === 'sadmin' || isSAdmin;

    const updatedPlan: FifteenDayMenuPlan = {
      ...plan,
      centerId: currentCenter.id,
      status: isEditedBySAdmin ? 'approved' : 'pending_approval',
      createdBy: currentUser.uid,
      createdByName: `${currentUser.name} (${formatUserRole(currentUser.role)})`,
      createdByRole: currentUser.role === 'sadmin' ? 'sadmin' : currentUser.role === 'admin' ? 'admin' : 'user',
      approvedBy: isEditedBySAdmin ? currentUser.uid : undefined,
      approvedByName: isEditedBySAdmin ? `${currentUser.name} (Super Admin)` : undefined,
      approvedAt: isEditedBySAdmin ? new Date().toISOString() : undefined,
      updatedAt: new Date().toISOString(),
    };

    setMenuPlans((prev) => {
      const exists = prev.some((p) => p.id === updatedPlan.id);
      const next = exists
        ? prev.map((p) => (p.id === updatedPlan.id ? updatedPlan : p))
        : [...prev, updatedPlan];
      return sortMenuPlansChronologically(next);
    });
    setSelectedPlanId(updatedPlan.id);

    // Only sync to Firestore and record Audit Trail when explicitly requested (e.g. clicking "Update")
    if (options?.recordAudit) {
      await kitchenDbService.saveCenterMenuPlan(currentCenter.id, updatedPlan);

      const log = await kitchenDbService.logAuditAction({
        centerId: currentCenter.id,
        centerName: currentCenter.name,
        category: 'menu_planner',
        actionType: 'MENU_PLAN_SAVE',
        entityId: plan.id,
        entityName: plan.title,
        performedByUid: currentUser.uid,
        performedByName: currentUser.name,
        performedByRole: currentUser.role,
        details: {
          summary:
            options.auditSummary ||
            (isEditedBySAdmin
              ? `Updated 15-day menu plan "${plan.title}". Auto-approved directly by Super Admin (no re-approval required).`
              : `Updated 15-day menu plan "${plan.title}". Status set to pending_approval under Maker-Checker governance.`),
        },
      });

      setAuditLogs((prev) => [log, ...prev]);

      // Notify eligible Center Admins (all admins if user submitted, or all OTHER admins if admin updated)
      if (!isEditedBySAdmin) {
        const targetAdmins = emailNotificationService.getTargetAdminRecipients(
          allUsers,
          currentCenter.id,
          currentUser.uid
        );

        // 1. Create real-time In-App Notification (+ triggers Push Notification for online admins)
        notificationRepository
          .createNotification(currentCenter.id, {
            centerId: currentCenter.id,
            title: '15-Day Menu Awaiting Approval',
            message: `${currentUser.name} (${formatUserRole(currentUser.role)}) updated "${updatedPlan.title}". Please review & approve.`,
            type: 'menu_approval',
            targetUids: targetAdmins.map((a) => a.uid),
            readBy: [currentUser.uid],
            createdByUid: currentUser.uid,
            createdByName: currentUser.name,
            actionTab: 'menu_planner',
            planId: updatedPlan.id,
          })
          .catch((err) => console.warn('[InAppNotification] Notice:', err));

        // 2. Dispatch Email + Closed-App FCM Push via Cloudflare Worker (falls back to EmailJS if Worker not configured)
        if (workerNotificationService.isConfigured()) {
          workerNotificationService
            .notifyAdminsForMenuApproval({
              allUsers,
              centerId: currentCenter.id,
              centerName: currentCenter.name,
              submitter: currentUser,
              plan: updatedPlan,
            })
            .then((res) => {
              if (!res.emailConfigured) {
                return emailNotificationService.notifyAdminsForMenuApproval({
                  allUsers,
                  centerId: currentCenter.id,
                  centerName: currentCenter.name,
                  submitter: currentUser,
                  plan: updatedPlan,
                });
              }
              return undefined;
            })
            .catch((err) => {
              console.warn('[WorkerNotification] Notice, falling back to EmailJS:', err);
              emailNotificationService
                .notifyAdminsForMenuApproval({
                  allUsers,
                  centerId: currentCenter.id,
                  centerName: currentCenter.name,
                  submitter: currentUser,
                  plan: updatedPlan,
                })
                .catch((e) => console.warn('[EmailNotification] Notice:', e));
            });
        } else {
          emailNotificationService
            .notifyAdminsForMenuApproval({
              allUsers,
              centerId: currentCenter.id,
              centerName: currentCenter.name,
              submitter: currentUser,
              plan: updatedPlan,
            })
            .catch((err) => console.warn('[EmailNotification] Notice:', err));
        }
      }
    }
  };

  // Maker-Checker Dual-Approval Rule
  // If created by admin A -> Only admin B (different admin in same center) can approve!
  const canApprovePlan = (plan: FifteenDayMenuPlan): boolean => {
    if (isSAdmin) return true; // Super admin can override
    if (!isAdmin) return false; // Normal users can never approve
    if (plan.status === 'approved') return false; // Already approved
    return plan.createdBy !== currentUser.uid;
  };

  const canApproveActiveMenu = useMemo(
    () => canApprovePlan(activeMenuPlan),
    [activeMenuPlan, currentUser.uid, isAdmin, isSAdmin]
  );

  const approveMenuPlan = async (planId: string): Promise<{ success: boolean; error?: string }> => {
    const targetPlan = menuPlans.find((p) => p.id === planId) || activeMenuPlan;
    if (!canApprovePlan(targetPlan)) {
      return {
        success: false,
        error: 'Maker-Checker policy violation: You cannot approve a menu plan created or modified by yourself. Another admin must review and approve it.',
      };
    }

    const approverRoleTitle = currentUser.role === 'sadmin' || isSAdmin ? 'Super Admin' : 'Admin';

    const approvedPlan: FifteenDayMenuPlan = {
      ...targetPlan,
      status: 'approved',
      approvedBy: currentUser.uid,
      approvedByName: `${currentUser.name} (${approverRoleTitle})`,
      approvedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setMenuPlans((prev) =>
      sortMenuPlansChronologically(prev.map((p) => (p.id === approvedPlan.id ? approvedPlan : p)))
    );

    // Sync to Firestore
    await kitchenDbService.saveCenterMenuPlan(currentCenter.id, approvedPlan);

    // Audit Log
    const log = await kitchenDbService.logAuditAction({
      centerId: currentCenter.id,
      centerName: currentCenter.name,
      category: 'menu_planner',
      actionType: 'MENU_PLAN_APPROVE',
      entityId: approvedPlan.id,
      entityName: approvedPlan.title,
      performedByUid: currentUser.uid,
      performedByName: currentUser.name,
      performedByRole: currentUser.role,
      details: {
        summary: `Maker-Checker approval: Officially approved 15-day menu plan "${approvedPlan.title}" by ${currentUser.name} (${approverRoleTitle}). Menu is live and approved.`,
      },
    });

    setAuditLogs((prev) => [log, ...prev]);

    return { success: true };
  };

  const rejectMenuPlan = async (planId: string, reason: string) => {
    if (!isAdmin && !isSAdmin) return;
    const targetPlan = menuPlans.find((p) => p.id === planId) || activeMenuPlan;
    const rejectedPlan: FifteenDayMenuPlan = {
      ...targetPlan,
      status: 'rejected',
      rejectionReason: reason,
      updatedAt: new Date().toISOString(),
    };

    setMenuPlans((prev) =>
      sortMenuPlansChronologically(prev.map((p) => (p.id === rejectedPlan.id ? rejectedPlan : p)))
    );

    // Sync to Firestore
    await kitchenDbService.saveCenterMenuPlan(currentCenter.id, rejectedPlan);

    // Audit Log
    const log = await kitchenDbService.logAuditAction({
      centerId: currentCenter.id,
      centerName: currentCenter.name,
      category: 'menu_planner',
      actionType: 'MENU_PLAN_REJECT',
      entityId: rejectedPlan.id,
      entityName: rejectedPlan.title,
      performedByUid: currentUser.uid,
      performedByName: currentUser.name,
      performedByRole: currentUser.role,
      details: {
        summary: `Maker-Checker rejection: Menu plan "${rejectedPlan.title}" rejected by ${currentUser.name}. Reason: "${reason}"`,
        notes: reason,
      },
    });

    setAuditLogs((prev) => [log, ...prev]);
  };

  // Repetition Validator
  const recipeNameMap = useMemo(
    () => new Map(recipes.map((r) => [r.id, r.name])),
    [recipes]
  );
  const ashramRecipeIds = useMemo(
    () => new Set(recipes.filter((r) => r.type === 'Ashram' || r.isAshramSpecific).map((r) => r.id)),
    [recipes]
  );
  const previousCyclePlan = useMemo(
    () => findPreviousCyclePlan(activeMenuPlan.startDate, menuPlans, activeMenuPlan.id),
    [activeMenuPlan.startDate, activeMenuPlan.id, menuPlans]
  );
  const repetitionCheck = useMemo(
    () => validateMenuRepetition(activeMenuPlan, recipeNameMap, previousCyclePlan, ashramRecipeIds),
    [activeMenuPlan, recipeNameMap, previousCyclePlan, ashramRecipeIds]
  );

  const syncAllWithFirestore = async () => {
    setIsSyncing(true);
    try {
      await kitchenDbService.syncAllEntitiesToFirestore(currentCenter.id, currentCenter);
      const [centerStock, centerRecipes, centerPatterns, centerPrograms, centerPlans] = await Promise.all([
        kitchenDbService.fetchCenterStock(currentCenter.id),
        kitchenDbService.fetchCenterRecipes(currentCenter.id),
        kitchenDbService.fetchCenterPatterns(currentCenter.id),
        kitchenDbService.fetchCenterPrograms(currentCenter.id),
        kitchenDbService.fetchCenterMenuPlans(currentCenter.id),
      ]);
      setStockItems(centerStock);
      setRecipes(centerRecipes);
      setPatterns(centerPatterns);
      setPrograms(centerPrograms);
      setMenuPlans(sortMenuPlansChronologically(centerPlans));
    } catch (err) {
      console.warn('Manual sync with Firestore error:', err);
    } finally {
      setIsSyncing(false);
    }
  };

  // Requisition & Day-wise calculations
  const requisitionSummary = useMemo(
    () => calculateDayWiseAndShoppingRequirements(activeMenuPlan, recipeMap, stockMap, programs),
    [activeMenuPlan, recipeMap, stockMap, programs]
  );

  const MEAL_LABELS: Record<MealSlotKey, string> = {
    breakfast: 'General Breakfast',
    brahmacariBreakfast: 'Ashram Breakfast',
    lunch: 'General Lunch',
    brahmacariLunch: 'Ashram Lunch',
    dinner: 'Dinner',
  };

  const confirmMealStockUsage = async (
    dayNumber: number,
    mealKey: MealSlotKey,
    items: Array<{ ingredientId: string; actualQty: number }>,
    planId?: string
  ) => {
    const targetPlan = menuPlans.find((p) => p.id === (planId || activeMenuPlan.id)) || activeMenuPlan;
    const targetDay = targetPlan.days[dayNumber];
    if (!targetDay) return;
    if (targetDay.stockDeducted || targetDay.mealStockDeductions?.[mealKey]?.deducted) return;

    const now = new Date().toISOString();
    const deductedItems: Array<{ ingredientId: string; quantity: number; cost: number }> = [];
    let totalConsumedCost = 0;

    const updatedStockMap = new Map(stockItems.map((s) => [s.id, s]));

    for (const entry of items) {
      if (entry.actualQty <= 0) continue;
      const current = updatedStockMap.get(entry.ingredientId);
      if (!current) continue;

      const updated = deductStock(current, entry.actualQty);
      updatedStockMap.set(current.id, updated);
      const itemCost = Math.round(entry.actualQty * current.price * 100) / 100;
      totalConsumedCost += itemCost;
      deductedItems.push({
        ingredientId: current.id,
        quantity: entry.actualQty,
        cost: itemCost,
      });
      await kitchenDbService.saveCenterStockItem(currentCenter.id, updated);
    }

    setStockItems(Array.from(updatedStockMap.values()));

    const updatedPlan: FifteenDayMenuPlan = {
      ...targetPlan,
      days: {
        ...targetPlan.days,
        [dayNumber]: {
          ...targetDay,
          mealStockDeductions: {
            ...(targetDay.mealStockDeductions || {}),
            [mealKey]: {
              deducted: true,
              deductedAt: now,
              deductedBy: currentUser.name,
              deductedItems,
            },
          },
        },
      },
      updatedAt: now,
    };

    setMenuPlans((prev) =>
      sortMenuPlansChronologically(prev.map((p) => (p.id === updatedPlan.id ? updatedPlan : p)))
    );
    await kitchenDbService.saveCenterMenuPlan(currentCenter.id, updatedPlan);

    const mealLabel = MEAL_LABELS[mealKey] || mealKey;
    const log = await kitchenDbService.logAuditAction({
      centerId: currentCenter.id,
      centerName: currentCenter.name,
      category: 'stock',
      actionType: 'STOCK_USAGE',
      entityId: targetPlan.id,
      entityName: `Day ${dayNumber} • ${mealLabel} (${targetDay.date})`,
      performedByUid: currentUser.uid,
      performedByName: currentUser.name,
      performedByRole: currentUser.role,
      details: {
        dayNumber,
        mealType: mealLabel,
        totalCost: Math.round(totalConsumedCost * 100) / 100,
        summary: `Confirmed ${mealLabel} usage for Day ${dayNumber} (${targetDay.date}) in "${targetPlan.title}": deducted ${deductedItems.length} ingredient(s), total value ₹${totalConsumedCost.toFixed(2)}`,
      },
    });
    setAuditLogs((prev) => [log, ...prev]);
  };

  const revertMealStockUsage = async (
    dayNumber: number,
    mealKey: MealSlotKey,
    planId?: string
  ) => {
    const targetPlan = menuPlans.find((p) => p.id === (planId || activeMenuPlan.id)) || activeMenuPlan;
    const targetDay = targetPlan.days[dayNumber];
    const mealRec = targetDay?.mealStockDeductions?.[mealKey];
    if (!targetDay || !mealRec?.deducted) return;

    const now = new Date().toISOString();
    const toRestore = mealRec.deductedItems || [];
    const updatedStockMap = new Map(stockItems.map((s) => [s.id, s]));

    for (const entry of toRestore) {
      const current = updatedStockMap.get(entry.ingredientId);
      if (!current) continue;
      const restored = {
        ...current,
        currentStock: Math.round((current.currentStock + entry.quantity) * 1000) / 1000,
        updatedAt: now,
      };
      updatedStockMap.set(current.id, restored);
      await kitchenDbService.saveCenterStockItem(currentCenter.id, restored);
    }

    setStockItems(Array.from(updatedStockMap.values()));

    const nextMealDeductions = { ...(targetDay.mealStockDeductions || {}) };
    delete nextMealDeductions[mealKey];

    const updatedPlan: FifteenDayMenuPlan = {
      ...targetPlan,
      days: {
        ...targetPlan.days,
        [dayNumber]: {
          ...targetDay,
          mealStockDeductions: nextMealDeductions,
        },
      },
      updatedAt: now,
    };

    setMenuPlans((prev) =>
      sortMenuPlansChronologically(prev.map((p) => (p.id === updatedPlan.id ? updatedPlan : p)))
    );
    await kitchenDbService.saveCenterMenuPlan(currentCenter.id, updatedPlan);

    const mealLabel = MEAL_LABELS[mealKey] || mealKey;
    const log = await kitchenDbService.logAuditAction({
      centerId: currentCenter.id,
      centerName: currentCenter.name,
      category: 'stock',
      actionType: 'STOCK_USAGE_REVERT',
      entityId: targetPlan.id,
      entityName: `Day ${dayNumber} • ${mealLabel} (${targetDay.date})`,
      performedByUid: currentUser.uid,
      performedByName: currentUser.name,
      performedByRole: currentUser.role,
      details: {
        dayNumber,
        mealType: mealLabel,
        summary: `Reverted ${mealLabel} stock deduction for Day ${dayNumber} (${targetDay.date}) in "${targetPlan.title}": restored ${toRestore.length} ingredient(s) to stock.`,
      },
    });
    setAuditLogs((prev) => [log, ...prev]);
  };

  const confirmDayStockUsage = async (
    dayNumber: number,
    items: Array<{ ingredientId: string; actualQty: number }>,
    planId?: string
  ) => {
    const targetPlan = menuPlans.find((p) => p.id === (planId || activeMenuPlan.id)) || activeMenuPlan;
    const targetDay = targetPlan.days[dayNumber];
    if (!targetDay || targetDay.stockDeducted) return;

    const now = new Date().toISOString();
    const deductedItems: Array<{ ingredientId: string; quantity: number; cost: number }> = [];
    let totalConsumedCost = 0;

    const updatedStockMap = new Map(stockItems.map((s) => [s.id, s]));

    for (const entry of items) {
      if (entry.actualQty <= 0) continue;
      const current = updatedStockMap.get(entry.ingredientId);
      if (!current) continue;

      const updated = deductStock(current, entry.actualQty);
      updatedStockMap.set(current.id, updated);
      const itemCost = Math.round(entry.actualQty * current.price * 100) / 100;
      totalConsumedCost += itemCost;
      deductedItems.push({
        ingredientId: current.id,
        quantity: entry.actualQty,
        cost: itemCost,
      });
      await kitchenDbService.saveCenterStockItem(currentCenter.id, updated);
    }

    setStockItems(Array.from(updatedStockMap.values()));

    const updatedPlan: FifteenDayMenuPlan = {
      ...targetPlan,
      days: {
        ...targetPlan.days,
        [dayNumber]: {
          ...targetDay,
          stockDeducted: true,
          stockDeductedAt: now,
          stockDeductedBy: currentUser.name,
          deductedItems,
        },
      },
      updatedAt: now,
    };

    setMenuPlans((prev) =>
      sortMenuPlansChronologically(prev.map((p) => (p.id === updatedPlan.id ? updatedPlan : p)))
    );
    await kitchenDbService.saveCenterMenuPlan(currentCenter.id, updatedPlan);

    const log = await kitchenDbService.logAuditAction({
      centerId: currentCenter.id,
      centerName: currentCenter.name,
      category: 'stock',
      actionType: 'STOCK_USAGE',
      entityId: targetPlan.id,
      entityName: `Day ${dayNumber} (${targetDay.date})`,
      performedByUid: currentUser.uid,
      performedByName: currentUser.name,
      performedByRole: currentUser.role,
      details: {
        dayNumber,
        totalCost: Math.round(totalConsumedCost * 100) / 100,
        summary: `Confirmed kitchen usage for Day ${dayNumber} (${targetDay.date}) in "${targetPlan.title}": deducted ${deductedItems.length} ingredient(s), total value ₹${totalConsumedCost.toFixed(2)}`,
      },
    });
    setAuditLogs((prev) => [log, ...prev]);
  };

  const revertDayStockUsage = async (dayNumber: number, planId?: string) => {
    const targetPlan = menuPlans.find((p) => p.id === (planId || activeMenuPlan.id)) || activeMenuPlan;
    const targetDay = targetPlan.days[dayNumber];
    if (!targetDay || !targetDay.stockDeducted) return;

    const now = new Date().toISOString();
    const toRestore = targetDay.deductedItems || [];
    const updatedStockMap = new Map(stockItems.map((s) => [s.id, s]));

    for (const entry of toRestore) {
      const current = updatedStockMap.get(entry.ingredientId);
      if (!current) continue;
      const restored = {
        ...current,
        currentStock: Math.round((current.currentStock + entry.quantity) * 1000) / 1000,
        updatedAt: now,
      };
      updatedStockMap.set(current.id, restored);
      await kitchenDbService.saveCenterStockItem(currentCenter.id, restored);
    }

    setStockItems(Array.from(updatedStockMap.values()));

    const updatedPlan: FifteenDayMenuPlan = {
      ...targetPlan,
      days: {
        ...targetPlan.days,
        [dayNumber]: {
          ...targetDay,
          stockDeducted: false,
          stockDeductedAt: undefined,
          stockDeductedBy: undefined,
          deductedItems: undefined,
        },
      },
      updatedAt: now,
    };

    setMenuPlans((prev) =>
      sortMenuPlansChronologically(prev.map((p) => (p.id === updatedPlan.id ? updatedPlan : p)))
    );
    await kitchenDbService.saveCenterMenuPlan(currentCenter.id, updatedPlan);

    const log = await kitchenDbService.logAuditAction({
      centerId: currentCenter.id,
      centerName: currentCenter.name,
      category: 'stock',
      actionType: 'STOCK_USAGE_REVERT',
      entityId: targetPlan.id,
      entityName: `Day ${dayNumber} (${targetDay.date})`,
      performedByUid: currentUser.uid,
      performedByName: currentUser.name,
      performedByRole: currentUser.role,
      details: {
        dayNumber,
        summary: `Reverted kitchen usage deduction for Day ${dayNumber} (${targetDay.date}) in "${targetPlan.title}": restored ${toRestore.length} ingredient(s) to stock.`,
      },
    });
    setAuditLogs((prev) => [log, ...prev]);
  };

  return (
    <KitchenContext.Provider
      value={{
        theme,
        toggleTheme,
        stockItems,
        stockMap,
        recordStockPurchase,
        updateStockPrice,
        updateStockCount,
        updateStockItemDetails,
        toggleStockPriorityUse,
        addNewStockItem,
        recipes,
        recipeMap,
        saveRecipe,
        deleteRecipe,
        patterns,
        savePattern,
        deletePattern,
        programs,
        saveProgram,
        deleteProgram,
        menuPlans,
        activeMenuPlan,
        selectedPlanId: activeMenuPlan.id,
        selectMenuPlan,
        createMenuPlan,
        deleteMenuPlan,
        saveMenuPlan,
        approveMenuPlan,
        rejectMenuPlan,
        canApprovePlan,
        canApproveActiveMenu,
        repetitionCheck,
        requisitionSummary,
        confirmMealStockUsage,
        revertMealStockUsage,
        confirmDayStockUsage,
        revertDayStockUsage,
        auditLogs,
        isAuditModalOpen,
        auditModalCategory,
        openAuditModal,
        closeAuditModal,
        refreshAuditLogs,
        isSyncing,
        syncAllWithFirestore,
        notifications: userNotifications,
        unreadNotificationCount,
        markNotificationRead,
        markAllNotificationsRead,
      }}
    >
      {children}
    </KitchenContext.Provider>
  );
};

export const useKitchen = () => {
  const ctx = useContext(KitchenContext);
  if (!ctx) throw new Error('useKitchen must be used within KitchenProvider');
  return ctx;
};
