import React, { useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useKitchen } from '../../context/KitchenContext';
import { useToast } from '../../context/ToastContext';
import { Plus, Trash2, Edit3, Search, History, ChevronDown } from 'lucide-react';
import { Recipe, MenuPattern, Occasion, MealType, RecipeType, MeasurableIndex, PatternIntensity, MenuCategory } from '../../types/recipe';
import { StockCategory } from '../../types/stock';
import { PATTERN_INTENSITY_BADGE } from '../../config/constants';
import { STOCK_CATEGORIES, inferStockCategory, groupStockItemsByCategory } from '../../utils/stockCategories';
import { Pagination } from '../common/Pagination';
import { NumericInput } from '../common/NumericInput';
import { ModalShell } from '../common/ModalShell';
import { BrandSelectorInput } from '../common/BrandSelectorInput';
import { useModalClose } from '../../hooks/useModalClose';
import {
  computePersonsFromPortion,
  computePortionFromPersons,
  getDefaultPortionUnit,
  getEffectiveServingsPerYield,
} from '../../core/patternScaler';

export const RecipeAndPatternManagement: React.FC = () => {
  const { currentCenter } = useAuth();
  const { recipes, patterns, stockItems, saveRecipe, deleteRecipe, savePattern, deletePattern, addNewStockItem, openAuditModal } = useKitchen();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'recipes' | 'patterns'>('recipes');
  const [searchQuery, setSearchQuery] = useState('');
  const [recipePage, setRecipePage] = useState(1);
  const [recipePageSize, setRecipePageSize] = useState(6);
  const [patternPage, setPatternPage] = useState(1);
  const [patternPageSize, setPatternPageSize] = useState(6);
  const [focusedRecipeIdMobile, setFocusedRecipeIdMobile] = useState<string | null>(null);
  const [focusedPatternIdMobile, setFocusedPatternIdMobile] = useState<string | null>(null);

  // New / Edit Recipe Form state
  const [isRecipeModalOpen, setIsRecipeModalOpen] = useState(false);
  const [editingRecipeId, setEditingRecipeId] = useState<string | null>(null);
  const [recipeName, setRecipeName] = useState('');
  const [occasion, setOccasion] = useState<Occasion>('Normal');
  const [mealType, setMealType] = useState<MealType>('Lunch');
  const [recipeType, setRecipeType] = useState<RecipeType>('Rice');
  const [isAshramSpecific, setIsAshramSpecific] = useState<boolean>(false);
  const [recipeMenuCategory, setRecipeMenuCategory] = useState<MenuCategory>('General');
  const [measurableIndex, setMeasurableIndex] = useState<MeasurableIndex>('per person');
  const [baseYield, setBaseYield] = useState<number>(10);
  const [personsPerYield, setPersonsPerYield] = useState<number>(0);
  const [prepTime, setPrepTime] = useState<number>(15);
  const [cookTime, setCookTime] = useState<number>(30);
  const [description, setDescription] = useState('');
  const [ingredientsList, setIngredientsList] = useState<
    Array<{
      ingredientId: string;
      quantity: number;
      unit: string;
      customName?: string;
      customCategory?: StockCategory;
      customCategoryPinned?: boolean;
      customBrand?: string;
    }>
  >([]);

  const groupedStockItems = useMemo(() => groupStockItemsByCategory(stockItems), [stockItems]);

  // New / Edit Pattern Form state
  const [isPatternModalOpen, setIsPatternModalOpen] = useState(false);
  useModalClose(isRecipeModalOpen, () => setIsRecipeModalOpen(false));
  useModalClose(isPatternModalOpen, () => setIsPatternModalOpen(false));
  const [editingPatternId, setEditingPatternId] = useState<string | null>(null);
  const [patternName, setPatternName] = useState('');
  const [patternMealType, setPatternMealType] = useState<MealType>('Lunch');
  const [patternIntensity, setPatternIntensity] = useState<PatternIntensity>('Medium');
  const [patternMenuCategory, setPatternMenuCategory] = useState<MenuCategory>('General');
  const [patternIntensityFilter, setPatternIntensityFilter] = useState<'All' | PatternIntensity>('All');
  const [selectedRecipeIds, setSelectedRecipeIds] = useState<string[]>([]);
  const [patternDesc, setPatternDesc] = useState('');

  const openCreateRecipeModal = () => {
    setEditingRecipeId(null);
    setRecipeName('');
    setOccasion('Normal');
    setMealType('Lunch');
    setRecipeType('Rice');
    setIsAshramSpecific(false);
    setRecipeMenuCategory('General');
    setMeasurableIndex('per person');
    setBaseYield(10);
    setPersonsPerYield(0);
    setPrepTime(15);
    setCookTime(30);
    setDescription('');
    setIngredientsList([]);
    setIsRecipeModalOpen(true);
  };

  const openEditRecipeModal = (rec: Recipe) => {
    setEditingRecipeId(rec.id);
    setRecipeName(rec.name);
    setOccasion(rec.occasion);
    setMealType(rec.mealType);
    setRecipeType(rec.type);
    setIsAshramSpecific(Boolean(rec.isAshramSpecific || rec.type === 'Ashram'));
    setRecipeMenuCategory(rec.menuCategory || 'General');
    setMeasurableIndex(rec.measurableIndex);
    setBaseYield(rec.baseYield);
    if (rec.measurableIndex !== 'per person') {
      const defaultPortionUnit = rec.servingSizeUnit || getDefaultPortionUnit(rec.measurableIndex) || 'ml';
      const resolvedPersons =
        rec.personsPerYield && rec.personsPerYield > 0
          ? rec.personsPerYield
          : rec.servingSizePerPerson && rec.servingSizePerPerson > 0
          ? computePersonsFromPortion(rec.baseYield, rec.measurableIndex, rec.servingSizePerPerson, defaultPortionUnit)
          : 0;
      setPersonsPerYield(resolvedPersons);
    } else {
      setPersonsPerYield(0);
    }
    setPrepTime(rec.prepTimeMinutes || 15);
    setCookTime(rec.cookTimeMinutes || 30);
    setDescription(rec.description || '');
    setIngredientsList(
      rec.ingredients.map((ing) => ({
        ingredientId: ing.ingredientId,
        quantity: ing.quantity,
        unit: ing.unit,
      }))
    );
    setIsRecipeModalOpen(true);
  };

  const openCreatePatternModal = () => {
    setEditingPatternId(null);
    setPatternName('');
    setPatternMealType('Lunch');
    setPatternIntensity('Medium');
    setPatternMenuCategory('General');
    setSelectedRecipeIds([]);
    setPatternDesc('');
    setIsPatternModalOpen(true);
  };

  const openEditPatternModal = (pat: MenuPattern) => {
    setEditingPatternId(pat.id);
    setPatternName(pat.name);
    setPatternMealType(pat.mealType);
    setPatternIntensity(pat.intensity || 'Medium');
    setPatternMenuCategory(pat.menuCategory || 'General');
    setSelectedRecipeIds([...pat.recipeIds]);
    setPatternDesc(pat.description || '');
    setIsPatternModalOpen(true);
  };

  const handleAddIngredientToRecipe = () => {
    if (stockItems.length === 0) {
      setIngredientsList((prev) => [
        ...prev,
        {
          ingredientId: '__custom__',
          quantity: 1,
          unit: 'kg',
          customName: '',
          customCategory: 'Grocery',
          customCategoryPinned: false,
        },
      ]);
      return;
    }
    const defaultStock = stockItems[0];
    setIngredientsList((prev) => [
      ...prev,
      {
        ingredientId: defaultStock.id,
        quantity: 1,
        unit: defaultStock.measureIndex || 'kg',
      },
    ]);
  };

  const handleSaveRecipe = async () => {
    if (!recipeName.trim()) {
      showToast('Please provide a Menu Name.', 'warning');
      return;
    }
    if (!baseYield || baseYield <= 0) {
      showToast('Please enter a valid Base Yield greater than 0.', 'warning');
      return;
    }
    if (measurableIndex !== 'per person' && (!personsPerYield || personsPerYield <= 0)) {
      showToast(
        `Please enter how many people ${baseYield} ${measurableIndex} feeds.`,
        'warning'
      );
      return;
    }
    if (ingredientsList.length === 0) {
      showToast('Please click "+ Add Item" to add at least one ingredient.', 'warning');
      return;
    }
    for (const ing of ingredientsList) {
      if (ing.ingredientId === '__custom__' && !ing.customName?.trim()) {
        showToast('Please enter a name for every custom ingredient.', 'warning');
        return;
      }
    }

    try {
      const resolvedIngredients: Array<{ ingredientId: string; quantity: number; unit: string }> = [];
      for (const ing of ingredientsList) {
        if (ing.ingredientId === '__custom__') {
          const cleanName = (ing.customName || '').trim();
          const existing = stockItems.find(
            (s) => s.name.toLowerCase() === cleanName.toLowerCase()
          );
          if (existing) {
            resolvedIngredients.push({
              ingredientId: existing.id,
              quantity: ing.quantity,
              unit: ing.unit,
            });
          } else {
            const measureIndex =
              ing.unit === 'litre' || ing.unit === 'ml'
                ? 'litre'
                : ing.unit === 'piece'
                ? 'piece'
                : 'kg';
            const created = await addNewStockItem({
              name: cleanName,
              brand: (ing.customBrand || '').trim() || 'Generic',
              category: ing.customCategory || inferStockCategory(cleanName),
              measureIndex,
              price: 0,
              currentStock: 0,
              reorderLevel: 10,
            });
            resolvedIngredients.push({
              ingredientId: created.id,
              quantity: ing.quantity,
              unit: ing.unit,
            });
          }
        } else {
          resolvedIngredients.push({
            ingredientId: ing.ingredientId,
            quantity: ing.quantity,
            unit: ing.unit,
          });
        }
      }

      const existingRecipe = editingRecipeId
        ? recipes.find((r) => r.id === editingRecipeId)
        : undefined;

      const portionUnit = getDefaultPortionUnit(measurableIndex) || measurableIndex;
      const computedPortion =
        measurableIndex !== 'per person'
          ? computePortionFromPersons(baseYield, measurableIndex, personsPerYield, portionUnit)
          : 0;

      const newRec: Recipe = {
        id: editingRecipeId || `rec_${Date.now()}`,
        centerId: currentCenter.id,
        name: recipeName.trim(),
        occasion,
        mealType,
        type: recipeType,
        measurableIndex,
        baseYield,
        ...(measurableIndex !== 'per person'
          ? {
              personsPerYield,
              servingSizePerPerson: computedPortion,
              servingSizeUnit: portionUnit,
              conversionMode: 'persons_fed' as const,
            }
          : {}),
        prepTimeMinutes: prepTime,
        cookTimeMinutes: cookTime,
        description,
        isAshramSpecific: isAshramSpecific || recipeType === 'Ashram',
        menuCategory: recipeMenuCategory,
        ingredients: resolvedIngredients,
        createdAt: existingRecipe?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await saveRecipe(newRec);
      showToast(
        editingRecipeId ? `Menu "${newRec.name}" updated!` : `Menu "${newRec.name}" saved!`,
        'success'
      );
      setIsRecipeModalOpen(false);
      setEditingRecipeId(null);
      setRecipeName('');
      setDescription('');
      setIsAshramSpecific(false);
      setRecipeMenuCategory('General');
      setIngredientsList([]);
    } catch (err: any) {
      showToast(err?.message || 'Failed to save menu. Please try again.', 'error');
    }
  };

  const handleDeleteRecipeItem = async (rec: Recipe) => {
    if (!window.confirm(`Delete menu "${rec.name}"? Any patterns using it will also be updated.`)) {
      return;
    }
    try {
      await deleteRecipe(rec.id);
      showToast(`Deleted menu "${rec.name}".`, 'info');
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete menu.', 'error');
    }
  };

  const handleSavePattern = async () => {
    if (!patternName.trim() || selectedRecipeIds.length === 0) {
      showToast('Please provide Pattern Name and select at least one menu.', 'warning');
      return;
    }

    try {
      const existingPattern = editingPatternId
        ? patterns.find((p) => p.id === editingPatternId)
        : undefined;

      const newPat: MenuPattern = {
        id: editingPatternId || `pat_${Date.now()}`,
        centerId: currentCenter.id,
        name: patternName.trim(),
        mealType: patternMealType,
        intensity: patternIntensity,
        menuCategory: patternMenuCategory,
        recipeIds: selectedRecipeIds,
        description: patternDesc,
        createdAt: existingPattern?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await savePattern(newPat);
      showToast(
        editingPatternId ? `Pattern "${newPat.name}" updated!` : `Pattern "${newPat.name}" saved!`,
        'success'
      );
      setIsPatternModalOpen(false);
      setEditingPatternId(null);
      setPatternName('');
      setPatternDesc('');
      setSelectedRecipeIds([]);
    } catch (err: any) {
      showToast(err?.message || 'Failed to save pattern. Please try again.', 'error');
    }
  };

  const filteredRecipes = recipes.filter(
    (r) =>
      !searchQuery.trim() ||
      r.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.type.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.occasion.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const paginatedRecipes = filteredRecipes.slice(
    (recipePage - 1) * recipePageSize,
    recipePage * recipePageSize
  );

  const filteredPatterns = patterns.filter((p) => {
    const intensity = p.intensity || 'Medium';
    const matchIntensity =
      patternIntensityFilter === 'All' || intensity === patternIntensityFilter;
    const matchSearch =
      !searchQuery.trim() ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.mealType.toLowerCase().includes(searchQuery.toLowerCase()) ||
      intensity.toLowerCase().includes(searchQuery.toLowerCase());
    return matchIntensity && matchSearch;
  });
  const paginatedPatterns = filteredPatterns.slice(
    (patternPage - 1) * patternPageSize,
    patternPage * patternPageSize
  );

  return (
    <div className="space-y-6">
      {/* Row 1: Page Header & Primary Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Menu Patterns
          </h1>
        </div>

        <div className="toolbar-btn-row">
          <button
            onClick={() => openAuditModal('recipe')}
            className="modern-btn-secondary"
            title="View menu audit trail"
          >
            <History className="w-3.5 h-3.5 text-purple-500" />
            <span>Audit History</span>
          </button>

          <button
            onClick={() => (activeTab === 'recipes' ? openCreateRecipeModal() : openCreatePatternModal())}
            className="modern-btn-primary bg-gradient-to-b from-orange-500 to-orange-600 text-white"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{activeTab === 'recipes' ? 'Add Menu' : 'Create Pattern'}</span>
          </button>
        </div>
      </div>

      {/* Row 2: View Switcher & Search Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
        <div className="toolbar-pill-group text-xs font-semibold">
          <button
            onClick={() => setActiveTab('recipes')}
            className={`px-3.5 py-1.5 rounded-lg transition-all ${
              activeTab === 'recipes'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Menus ({recipes.length})
          </button>
          <button
            onClick={() => setActiveTab('patterns')}
            className={`px-3.5 py-1.5 rounded-lg transition-all ${
              activeTab === 'patterns'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Patterns ({patterns.length})
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder={`Search ${activeTab === 'recipes' ? 'menus' : 'patterns'}...`}
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setRecipePage(1);
              setPatternPage(1);
            }}
            className="w-full h-9 pl-9 pr-3 bg-white/90 dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/90 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900 dark:text-white placeholder-slate-400"
          />
        </div>
      </div>

      {/* View 1: Menus */}
      {activeTab === 'recipes' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 desk:grid-cols-3 gap-4">
            {paginatedRecipes.length === 0 ? (
              <div className="col-span-full py-12 text-center text-slate-400 text-xs">
                No menus found matching your search.
              </div>
            ) : (
              paginatedRecipes.map((rec, idx) => {
                const isMobileExpanded =
                  focusedRecipeIdMobile === rec.id || (focusedRecipeIdMobile === null && idx === 0);
                return (
                <div
                  key={rec.id}
                  onClick={() => setFocusedRecipeIdMobile(rec.id)}
                  className="modern-card p-4 sm:p-5 rounded-2xl space-y-3 hover:-translate-y-0.5 hover:shadow-lg cursor-pointer desk:cursor-default"
                >
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <div className="flex items-center space-x-1.5 flex-wrap gap-1">
                        <span
                          className={`text-[9px] font-black uppercase px-2 py-0.5 rounded ${
                            rec.occasion === 'Ekadashi'
                              ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                              : rec.occasion === 'Fasting'
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {rec.occasion}
                        </span>
                        {(rec.type === 'Ashram' || rec.isAshramSpecific) && (
                          <span className="text-[9px] font-black uppercase bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-200 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-800">
                            🕉️ Ashram
                          </span>
                        )}
                        {(rec.menuCategory || 'General') === 'Special' && (
                          <span className="text-[9px] font-black uppercase bg-purple-100 text-purple-700 dark:bg-purple-950/80 dark:text-purple-300 px-2 py-0.5 rounded border border-purple-200 dark:border-purple-800">
                            Special Program
                          </span>
                        )}
                        <span className="text-[9px] font-bold text-slate-400 bg-slate-50 dark:bg-slate-900 px-1.5 py-0.5 rounded">
                          {rec.type}
                        </span>
                        <span className="text-[9px] font-bold text-slate-400 bg-slate-50 dark:bg-slate-900 px-1.5 py-0.5 rounded">
                          {rec.mealType}
                        </span>
                      </div>
                      <h3 className="font-extrabold text-slate-900 dark:text-white text-base mt-1.5">{rec.name}</h3>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditRecipeModal(rec);
                        }}
                        className="text-slate-400 hover:text-orange-500 p-1.5 rounded-lg hover:bg-orange-50 dark:hover:bg-orange-950/40 transition flex-shrink-0"
                        title="Edit menu"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteRecipeItem(rec);
                        }}
                        className="text-rose-500 hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition flex-shrink-0"
                        title="Delete menu"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 desk:hidden transition-transform ${
                          isMobileExpanded ? 'rotate-180 text-orange-500' : ''
                        }`}
                      />
                    </div>
                  </div>

                  <div className={`${isMobileExpanded ? 'block' : 'hidden desk:block'} space-y-3`}>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{rec.description}</p>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-700/60 text-xs space-y-1.5">
                    <div className="flex justify-between items-center text-slate-500">
                      <span>
                        Base Yield: <strong className="text-slate-700 dark:text-slate-300">{rec.baseYield} {rec.measurableIndex}</strong>
                        {rec.measurableIndex !== 'per person' && (rec.personsPerYield || rec.servingSizePerPerson) && (
                          <span className="ml-1.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            (Feeds {Math.round(getEffectiveServingsPerYield(rec) * 10) / 10}
                            {rec.servingSizePerPerson
                              ? ` • ${rec.servingSizePerPerson} ${rec.servingSizeUnit || rec.measurableIndex}/person`
                              : ''}
                            )
                          </span>
                        )}
                      </span>
                      <span>{rec.ingredients.length} Ingredients</span>
                    </div>
                    {rec.ingredients.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {rec.ingredients.slice(0, 4).map((ing, i) => {
                          const stockItem = stockItems.find((s) => s.id === ing.ingredientId);
                          return (
                            <span key={i} className="text-[10px] bg-slate-100 dark:bg-slate-700/70 text-slate-700 dark:text-slate-300 px-1.5 py-0.5 rounded font-medium">
                              {ing.quantity} {ing.unit} {stockItem?.name || 'Item'}
                            </span>
                          );
                        })}
                        {rec.ingredients.length > 4 && (
                          <span className="text-[10px] text-slate-400">+{rec.ingredients.length - 4} more</span>
                        )}
                      </div>
                    )}
                  </div>
                  </div>
                </div>
                );
              })
            )}
          </div>

          <Pagination
            currentPage={recipePage}
            totalItems={filteredRecipes.length}
            pageSize={recipePageSize}
            onPageChange={setRecipePage}
            onPageSizeChange={(size) => {
              setRecipePageSize(size);
              setRecipePage(1);
            }}
            pageSizeOptions={[6, 12, 18]}
          />
        </div>
      )}

      {/* View 2: Patterns */}
      {activeTab === 'patterns' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(['All', 'Light', 'Medium', 'Heavy'] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => {
                  setPatternIntensityFilter(level);
                  setPatternPage(1);
                }}
                className={`px-3 py-1 rounded-xl font-bold transition border ${
                  patternIntensityFilter === level
                    ? 'bg-orange-500 text-white border-orange-500 shadow-sm'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-orange-300'
                }`}
              >
                {level === 'All'
                  ? `All Categories (${patterns.length})`
                  : `${level} (${patterns.filter((p) => (p.intensity || 'Medium') === level).length})`}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {paginatedPatterns.length === 0 ? (
              <div className="col-span-full py-12 text-center text-slate-400 text-xs">
                No patterns found matching your search.
              </div>
            ) : (
              paginatedPatterns.map((pat, idx) => {
                const isMobileExpanded =
                  focusedPatternIdMobile === pat.id || (focusedPatternIdMobile === null && idx === 0);
                const patIntensity: PatternIntensity = pat.intensity || 'Medium';
                const patMenuCat: MenuCategory = pat.menuCategory || 'General';
                return (
                <div
                  key={pat.id}
                  onClick={() => setFocusedPatternIdMobile(pat.id)}
                  className="modern-card p-4 sm:p-5 rounded-2xl space-y-3 hover:-translate-y-0.5 hover:shadow-lg cursor-pointer desk:cursor-default"
                >
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <div className="flex items-center flex-wrap gap-1.5">
                        <span className="text-[10px] font-black uppercase bg-orange-100 dark:bg-orange-950 text-orange-700 dark:text-orange-400 px-2 py-0.5 rounded">
                          {pat.mealType} Pattern
                        </span>
                        <span
                          className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border ${PATTERN_INTENSITY_BADGE[patIntensity]}`}
                        >
                          {patIntensity}
                        </span>
                        <span
                          className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border ${
                            patMenuCat === 'Special'
                              ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                              : 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                          }`}
                        >
                          {patMenuCat}
                        </span>
                      </div>
                      <h3 className="font-extrabold text-slate-900 dark:text-white text-base mt-1">
                        {pat.name}
                      </h3>
                    </div>
                    <div className="flex items-center space-x-1 flex-shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditPatternModal(pat);
                        }}
                        className="text-slate-400 hover:text-orange-500 p-1.5 rounded-lg hover:bg-orange-50 dark:hover:bg-orange-950/40 transition"
                        title="Edit pattern"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (window.confirm(`Delete pattern "${pat.name}"?`)) {
                            deletePattern(pat.id);
                            showToast(`Deleted pattern "${pat.name}".`, 'info');
                          }
                        }}
                        className="text-rose-500 hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                        title="Delete pattern"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 desk:hidden transition-transform ${
                          isMobileExpanded ? 'rotate-180 text-orange-500' : ''
                        }`}
                      />
                    </div>
                  </div>

                  <div className={`${isMobileExpanded ? 'block' : 'hidden desk:block'} space-y-3`}>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{pat.description}</p>

                  <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-700">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Contains Menus:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {pat.recipeIds.map((rId) => {
                        const r = recipes.find((item) => item.id === rId);
                        return (
                          <span
                            key={rId}
                            className="bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs px-2 py-1 rounded-lg font-medium"
                          >
                            {r?.name || 'Menu'}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                  </div>
                </div>
                );
              })
            )}
          </div>

          <Pagination
            currentPage={patternPage}
            totalItems={filteredPatterns.length}
            pageSize={patternPageSize}
            onPageChange={setPatternPage}
            onPageSizeChange={(size) => {
              setPatternPageSize(size);
              setPatternPage(1);
            }}
            pageSizeOptions={[4, 6, 12]}
          />
        </div>
      )}

      {/* Modal: Add / Edit Menu */}
      {isRecipeModalOpen && (
        <ModalShell
          title={editingRecipeId ? 'Edit Menu' : 'Add New Menu'}
          subtitle="Configure meal type, base yield, and ingredient quantities."
          maxWidthClass="max-w-xl"
          onClose={() => setIsRecipeModalOpen(false)}
          footer={
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsRecipeModalOpen(false)}
                className="w-full sm:w-auto px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveRecipe}
                className="w-full sm:w-auto px-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20 transition"
              >
                {editingRecipeId ? 'Update Menu' : 'Save Menu'}
              </button>
            </div>
          }
        >
            <div className="space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Menu Name</label>
                <input
                  type="text"
                  placeholder="e.g. Sabudana Kheer (Ekadashi)"
                  value={recipeName}
                  onChange={(e) => setRecipeName(e.target.value)}
                  className="w-full mt-1 p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 dark:text-white text-sm sm:text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">Occasion</label>
                  <select
                    value={occasion}
                    onChange={(e) => setOccasion(e.target.value as Occasion)}
                    className="w-full h-10 mt-1 px-2.5 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 dark:text-white text-sm sm:text-xs"
                  >
                    <option value="Normal">Normal</option>
                    <option value="Ekadashi">Ekadashi</option>
                    <option value="Fasting">Fasting</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">Meal Type</label>
                  <select
                    value={mealType}
                    onChange={(e) => setMealType(e.target.value as MealType)}
                    className="w-full h-10 mt-1 px-2.5 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 dark:text-white text-sm sm:text-xs"
                  >
                    <option value="Breakfast">Breakfast</option>
                    <option value="Lunch">Lunch</option>
                    <option value="Dinner">Dinner</option>
                    <option value="Ashram Breakfast">Ashram Breakfast</option>
                    <option value="Ashram Lunch">Ashram Lunch</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">Dish Type</label>
                  <select
                    value={recipeType}
                    onChange={(e) => {
                      const val = e.target.value as RecipeType;
                      setRecipeType(val);
                      if (val === 'Ashram') setIsAshramSpecific(true);
                    }}
                    className="w-full h-10 mt-1 px-2.5 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 dark:text-white text-sm sm:text-xs"
                  >
                    <option value="Ashram">🕉️ Ashram Special</option>
                    <option value="Rice">Rice</option>
                    <option value="Dal">Dal</option>
                    <option value="Curry">Curry</option>
                    <option value="Bread">Bread / Roti</option>
                    <option value="Snack">Snack</option>
                    <option value="Sweet">Sweet</option>
                    <option value="Beverage">Beverage</option>
                    <option value="Salad">Salad</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block">Base Yield &amp; Unit</label>
                <div className="grid grid-cols-2 gap-2.5 mt-1">
                  <NumericInput
                    value={baseYield}
                    allowDecimal={measurableIndex === 'kg' || measurableIndex === 'litre'}
                    min={0}
                    onChange={(nextYield) => setBaseYield(nextYield)}
                    placeholder="10"
                    className="w-full h-10 px-3 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 dark:text-white font-semibold text-sm sm:text-xs"
                  />
                  <select
                    value={measurableIndex}
                    onChange={(e) => {
                      const nextUnit = e.target.value as MeasurableIndex;
                      setMeasurableIndex(nextUnit);
                      if ((nextUnit === 'piece' || nextUnit === 'per person') && baseYield) {
                        setBaseYield(Math.max(1, Math.round(baseYield)));
                      }
                    }}
                    className="w-full h-10 px-3 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 dark:text-white font-semibold text-sm sm:text-xs"
                  >
                    <option value="per person">per person</option>
                    <option value="piece">piece</option>
                    <option value="litre">litre</option>
                    <option value="kg">kg</option>
                  </select>
                </div>

                {/* Single People-Fed Input + Auto-Calculated Portion when measurableIndex is litre / kg / piece */}
                {measurableIndex !== 'per person' && (() => {
                  const portionUnit = getDefaultPortionUnit(measurableIndex) || measurableIndex;
                  const portionPerPerson = computePortionFromPersons(
                    baseYield,
                    measurableIndex,
                    personsPerYield,
                    portionUnit
                  );
                  return (
                    <div className="mt-2.5 p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                          People Fed ({baseYield || 0} {measurableIndex})
                        </label>
                        <NumericInput
                          value={personsPerYield}
                          allowDecimal={true}
                          min={0}
                          onChange={setPersonsPerYield}
                          placeholder="e.g. 30"
                          className="w-full h-10 mt-1 px-3 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 dark:text-white font-bold text-sm sm:text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                          Auto-Calculated Portion
                        </label>
                        <div className="w-full h-10 mt-1 px-3 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/70 flex items-center justify-between text-xs font-extrabold text-emerald-800 dark:text-emerald-200">
                          <span>{portionPerPerson > 0 ? `${portionPerPerson} ${portionUnit}` : '—'}</span>
                          <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                            per person
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Dedicated Ashram Recipe Toggle */}
              <label className="flex items-center space-x-2.5 p-2.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAshramSpecific || recipeType === 'Ashram'}
                  onChange={(e) => setIsAshramSpecific(e.target.checked)}
                  className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500"
                />
                <span className="font-bold text-amber-900 dark:text-amber-200 text-xs">
                  🕉️ Dedicated for Brahmacari Ashram (Weekly Rotation)
                </span>
              </label>

              {/* Program Usage Category */}
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Program Usage Category
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {(['General', 'Special'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setRecipeMenuCategory(cat)}
                      className={`py-2 rounded-lg font-bold transition ${
                        recipeMenuCategory === cat
                          ? cat === 'Special'
                            ? 'bg-purple-600 text-white shadow-sm'
                            : 'bg-orange-500 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  {recipeMenuCategory === 'Special'
                    ? 'Reserved for Special Programs only.'
                    : 'Used across regular meals & General Programs.'}
                </p>
              </div>

              {/* Dynamic Ingredients List */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-300">Ingredients List</span>
                  <span className="text-[11px] font-semibold text-slate-400">
                    {ingredientsList.length} item{ingredientsList.length === 1 ? '' : 's'}
                  </span>
                </div>

                {ingredientsList.length === 0 && (
                  <p className="text-[11px] text-slate-400 italic py-1">
                    Click &ldquo;+ Add Item&rdquo; below to add ingredients to this menu.
                  </p>
                )}

                {ingredientsList.map((ing, idx) =>
                  ing.ingredientId === '__custom__' ? (
                    <div
                      key={idx}
                      className="p-2.5 rounded-2xl bg-orange-50/50 dark:bg-slate-800/60 border border-orange-200/80 dark:border-orange-900/50 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Ingredient name (e.g. Tomato, Paneer)"
                          value={ing.customName || ''}
                          onChange={(e) => {
                            const nextName = e.target.value;
                            const copy = [...ingredientsList];
                            copy[idx].customName = nextName;
                            if (!copy[idx].customCategoryPinned) {
                              copy[idx].customCategory = inferStockCategory(nextName);
                            }
                            setIngredientsList(copy);
                          }}
                          className="flex-1 min-w-0 h-10 sm:h-9 px-2.5 border border-orange-300 dark:border-orange-700 rounded-xl bg-white dark:bg-slate-900 dark:text-white text-sm sm:text-xs"
                        />
                        {stockItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const copy = [...ingredientsList];
                              copy[idx].ingredientId = stockItems[0].id;
                              copy[idx].customName = undefined;
                              copy[idx].customCategory = undefined;
                              copy[idx].customCategoryPinned = undefined;
                              setIngredientsList(copy);
                            }}
                            className="h-10 sm:h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-orange-500 flex-shrink-0"
                            title="Switch to existing stock item"
                          >
                            List
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setIngredientsList(ingredientsList.filter((_, i) => i !== idx))}
                          className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center text-slate-400 hover:text-rose-500 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 transition flex-shrink-0"
                          title="Remove ingredient"
                          aria-label="Remove ingredient"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-12 gap-2">
                        <select
                          value={ing.customCategory || 'Grocery'}
                          onChange={(e) => {
                            const copy = [...ingredientsList];
                            copy[idx].customCategory = e.target.value as StockCategory;
                            copy[idx].customCategoryPinned = true;
                            setIngredientsList(copy);
                          }}
                          title="Ingredient stock category"
                          aria-label="Ingredient stock category"
                          className="col-span-2 sm:col-span-6 w-full min-w-0 h-10 sm:h-9 px-2.5 border border-orange-300 dark:border-orange-700 rounded-xl bg-white dark:bg-slate-900 text-orange-800 dark:text-orange-300 text-xs font-bold cursor-pointer"
                        >
                          {STOCK_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>

                        <div className="col-span-2 sm:col-span-6 w-full min-w-0">
                          <BrandSelectorInput
                            compact
                            value={ing.customBrand || ''}
                            onChange={(val) => {
                              const copy = [...ingredientsList];
                              copy[idx].customBrand = val;
                              setIngredientsList(copy);
                            }}
                            category={ing.customCategory || 'Grocery'}
                            stockItems={stockItems}
                            placeholder="Brand (e.g. Tata Sampann, Gowardhan)"
                            aria-label="Ingredient brand"
                          />
                        </div>

                        <NumericInput
                          value={ing.quantity}
                          allowDecimal={ing.unit !== 'piece'}
                          min={0}
                          onChange={(numValue) => {
                            const isPiece = ing.unit === 'piece';
                            const copy = [...ingredientsList];
                            copy[idx].quantity = isPiece ? Math.round(numValue) : numValue;
                            setIngredientsList(copy);
                          }}
                          placeholder="0"
                          className="col-span-1 sm:col-span-6 w-full min-w-0 h-10 sm:h-9 px-2.5 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 dark:text-white text-sm sm:text-xs font-semibold"
                        />

                        <select
                          value={ing.unit || 'kg'}
                          onChange={(e) => {
                            const copy = [...ingredientsList];
                            const chosenUnit = e.target.value;
                            copy[idx].unit = chosenUnit;
                            if (chosenUnit === 'piece' && copy[idx].quantity) {
                              copy[idx].quantity = Math.round(copy[idx].quantity);
                            }
                            setIngredientsList(copy);
                          }}
                          className="col-span-1 sm:col-span-6 w-full min-w-0 h-10 sm:h-9 px-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 dark:text-white text-sm sm:text-xs font-bold cursor-pointer"
                          title="Measuring index for this ingredient (kg, litre, etc.)"
                        >
                          <option value="kg">kg</option>
                          <option value="g">g</option>
                          <option value="litre">litre</option>
                          <option value="ml">ml</option>
                          <option value="piece">piece</option>
                          <option value="cup">cup</option>
                          <option value="tbsp">tbsp</option>
                          <option value="tsp">tsp</option>
                        </select>
                      </div>
                    </div>
                  ) : (
                    <div
                      key={idx}
                      className="p-2.5 sm:p-0 rounded-2xl sm:rounded-none bg-slate-50/80 sm:bg-transparent dark:bg-slate-800/40 sm:dark:bg-transparent border sm:border-0 border-slate-200/80 dark:border-slate-700/70 flex flex-col sm:flex-row gap-2 sm:items-center"
                    >
                      <select
                        value={ing.ingredientId}
                        onChange={(e) => {
                          const copy = [...ingredientsList];
                          if (e.target.value === '__custom__') {
                            copy[idx].ingredientId = '__custom__';
                            copy[idx].customName = '';
                            copy[idx].customCategory = 'Grocery';
                            copy[idx].customCategoryPinned = false;
                          } else {
                            const chosen = stockItems.find((s) => s.id === e.target.value);
                            copy[idx].ingredientId = e.target.value;
                            if (chosen && !copy[idx].unit) {
                              copy[idx].unit = chosen.measureIndex || 'kg';
                            }
                          }
                          setIngredientsList(copy);
                        }}
                        className="w-full sm:flex-1 min-w-0 h-10 sm:h-9 px-2.5 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white text-sm sm:text-xs"
                      >
                        {groupedStockItems.map((group) => (
                          <optgroup key={group.category} label={group.category}>
                            {group.items.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                        <option value="__custom__">+ Type New Ingredient...</option>
                      </select>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <NumericInput
                          value={ing.quantity}
                          allowDecimal={ing.unit !== 'piece'}
                          min={0}
                          onChange={(numValue) => {
                            const isPiece = ing.unit === 'piece';
                            const copy = [...ingredientsList];
                            copy[idx].quantity = isPiece ? Math.round(numValue) : numValue;
                            setIngredientsList(copy);
                          }}
                          placeholder="0"
                          className="flex-1 sm:flex-none sm:w-20 min-w-0 h-10 sm:h-9 px-2.5 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white text-sm sm:text-xs font-semibold"
                        />

                        {/* Choose measuring index individually whether kg, litre, g, ml, piece, etc. */}
                        <select
                          value={ing.unit || 'kg'}
                          onChange={(e) => {
                            const copy = [...ingredientsList];
                            const chosenUnit = e.target.value;
                            copy[idx].unit = chosenUnit;
                            if (chosenUnit === 'piece' && copy[idx].quantity) {
                              copy[idx].quantity = Math.round(copy[idx].quantity);
                            }
                            setIngredientsList(copy);
                          }}
                          className="w-24 sm:w-20 h-10 sm:h-9 px-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white text-sm sm:text-xs font-bold cursor-pointer flex-shrink-0"
                          title="Measuring index for this ingredient (kg, litre, etc.)"
                        >
                          <option value="kg">kg</option>
                          <option value="g">g</option>
                          <option value="litre">litre</option>
                          <option value="ml">ml</option>
                          <option value="piece">piece</option>
                          <option value="cup">cup</option>
                          <option value="tbsp">tbsp</option>
                          <option value="tsp">tsp</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => setIngredientsList(ingredientsList.filter((_, i) => i !== idx))}
                          className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center text-slate-400 hover:text-rose-500 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 transition flex-shrink-0"
                          title="Remove ingredient"
                          aria-label="Remove ingredient"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )
                )}

                <button
                  type="button"
                  onClick={handleAddIngredientToRecipe}
                  className="w-full py-2.5 px-3 rounded-xl bg-orange-50 hover:bg-orange-100 dark:bg-orange-950/50 dark:hover:bg-orange-900/50 text-orange-600 dark:text-orange-400 border border-dashed border-orange-300 dark:border-orange-800 font-bold text-xs transition flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Item</span>
                </button>
              </div>
            </div>
        </ModalShell>
      )}

      {/* Modal: Create / Edit Pattern */}
      {isPatternModalOpen && (
        <ModalShell
          title={editingPatternId ? 'Edit Menu Pattern' : 'Create Menu Pattern'}
          subtitle="Group menus into a meal pattern with Light/Medium/Heavy intensity."
          maxWidthClass="max-w-md"
          onClose={() => setIsPatternModalOpen(false)}
          footer={
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsPatternModalOpen(false)}
                className="w-full sm:w-auto px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSavePattern}
                className="w-full sm:w-auto px-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20 transition"
              >
                {editingPatternId ? 'Update Pattern' : 'Save Pattern'}
              </button>
            </div>
          }
        >
            <div className="space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Pattern Name</label>
                <input
                  type="text"
                  placeholder="e.g. Pattern 1 - Jeera rice, dal, mix-veg, sweet rice"
                  value={patternName}
                  onChange={(e) => setPatternName(e.target.value)}
                  className="w-full mt-1 p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 dark:text-white text-sm sm:text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">Meal Slot</label>
                  <select
                    value={patternMealType}
                    onChange={(e) => setPatternMealType(e.target.value as MealType)}
                    className="w-full h-10 mt-1 px-2.5 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 dark:text-white font-semibold text-sm sm:text-xs"
                  >
                    <option value="Breakfast">Breakfast</option>
                    <option value="Lunch">Lunch</option>
                    <option value="Dinner">Dinner</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">Pattern Intensity</label>
                  <div className="grid grid-cols-3 gap-1 mt-1 p-0.5 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    {(['Light', 'Medium', 'Heavy'] as const).map((level) => (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setPatternIntensity(level)}
                        className={`rounded-lg font-bold text-[11px] transition ${
                          patternIntensity === level
                            ? 'bg-orange-500 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
                        }`}
                      >
                        {level}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Program Category
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-0.5 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {(['General', 'Special'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setPatternMenuCategory(cat);
                        setSelectedRecipeIds((prev) =>
                          prev.filter((id) => {
                            const r = recipes.find((item) => item.id === id);
                            const rCat = r?.menuCategory || 'General';
                            return cat === 'Special' ? rCat === 'Special' : rCat !== 'Special';
                          })
                        );
                      }}
                      className={`rounded-lg font-bold text-[11px] transition ${
                        patternMenuCategory === cat
                          ? cat === 'Special'
                            ? 'bg-purple-600 text-white shadow-sm'
                            : 'bg-orange-500 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  {patternMenuCategory === 'Special'
                    ? 'Only Special category menus can be added to a Special pattern.'
                    : 'Uses all non-Special menus.'}
                </p>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">
                  Select Menus ({patternMenuCategory})
                </label>
                <div className="mt-1 max-h-48 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl p-2 space-y-1 bg-slate-50/50 dark:bg-slate-800/40">
                  {(() => {
                    const eligibleMenus = recipes.filter((r) => {
                      const rCat = r.menuCategory || 'General';
                      return patternMenuCategory === 'Special' ? rCat === 'Special' : rCat !== 'Special';
                    });
                    if (eligibleMenus.length === 0) {
                      return (
                        <div className="py-4 text-center text-[11px] text-slate-400">
                          {patternMenuCategory === 'Special'
                            ? 'No Special category menus found. Add a Special menu first.'
                            : 'No General menus available.'}
                        </div>
                      );
                    }
                    return eligibleMenus.map((r) => (
                      <label key={r.id} className="flex items-center space-x-2.5 p-1.5 hover:bg-white dark:hover:bg-slate-800 rounded-lg cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedRecipeIds.includes(r.id)}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedRecipeIds([...selectedRecipeIds, r.id]);
                            else setSelectedRecipeIds(selectedRecipeIds.filter((id) => id !== r.id));
                          }}
                          className="w-4 h-4 rounded text-orange-500"
                        />
                        <span className="text-slate-800 dark:text-white">{r.name}</span>
                      </label>
                    ));
                  })()}
                </div>
              </div>
            </div>
        </ModalShell>
      )}
    </div>
  );
};
