import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useKitchen } from '../../context/KitchenContext';
import { useToast } from '../../context/ToastContext';
import { Plus, Trash2, Layers, Utensils, Sparkles, Check, Edit3, Search, History, Building2, ChevronDown } from 'lucide-react';
import { Recipe, MenuPattern, Occasion, MealType, RecipeType, MeasurableIndex, YieldConversionMode } from '../../types/recipe';
import { MEAL_TYPES } from '../../config/constants';
import { Pagination } from '../common/Pagination';
import { sanitizeNumericChange } from '../../utils/numberInput';
import { useModalClose } from '../../hooks/useModalClose';
import {
  computePersonsFromPortion,
  computePortionFromPersons,
  getDefaultPortionUnit,
  getEffectiveServingsPerYield,
} from '../../core/patternScaler';

export const RecipeAndPatternManagement: React.FC = () => {
  const { currentCenter, isAdmin, isSAdmin } = useAuth();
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
  const [measurableIndex, setMeasurableIndex] = useState<MeasurableIndex>('per person');
  const [baseYield, setBaseYield] = useState<number>(10);
  const [conversionMode, setConversionMode] = useState<YieldConversionMode>('persons_fed');
  const [personsPerYield, setPersonsPerYield] = useState<number>(0);
  const [servingSizePerPerson, setServingSizePerPerson] = useState<number>(0);
  const [servingSizeUnit, setServingSizeUnit] = useState<string>('ml');
  const [prepTime, setPrepTime] = useState<number>(15);
  const [cookTime, setCookTime] = useState<number>(30);
  const [description, setDescription] = useState('');
  const [ingredientsList, setIngredientsList] = useState<Array<{ ingredientId: string; quantity: number; unit: string; customName?: string }>>([]);

  // New / Edit Pattern Form state
  const [isPatternModalOpen, setIsPatternModalOpen] = useState(false);
  useModalClose(isRecipeModalOpen, () => setIsRecipeModalOpen(false));
  useModalClose(isPatternModalOpen, () => setIsPatternModalOpen(false));
  const [editingPatternId, setEditingPatternId] = useState<string | null>(null);
  const [patternName, setPatternName] = useState('');
  const [patternMealType, setPatternMealType] = useState<MealType>('Lunch');
  const [selectedRecipeIds, setSelectedRecipeIds] = useState<string[]>([]);
  const [patternDesc, setPatternDesc] = useState('');

  const openCreateRecipeModal = () => {
    setEditingRecipeId(null);
    setRecipeName('');
    setOccasion('Normal');
    setMealType('Lunch');
    setRecipeType('Rice');
    setIsAshramSpecific(false);
    setMeasurableIndex('per person');
    setBaseYield(10);
    setConversionMode('persons_fed');
    setPersonsPerYield(0);
    setServingSizePerPerson(0);
    setServingSizeUnit('ml');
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
    setMeasurableIndex(rec.measurableIndex);
    setBaseYield(rec.baseYield);
    const defaultPortionUnit = rec.servingSizeUnit || getDefaultPortionUnit(rec.measurableIndex) || 'ml';
    setConversionMode(rec.conversionMode || (rec.servingSizePerPerson && !rec.personsPerYield ? 'serving_size' : 'persons_fed'));
    setServingSizeUnit(defaultPortionUnit);
    if (rec.measurableIndex !== 'per person') {
      const resolvedPersons =
        rec.personsPerYield && rec.personsPerYield > 0
          ? rec.personsPerYield
          : rec.servingSizePerPerson && rec.servingSizePerPerson > 0
          ? computePersonsFromPortion(rec.baseYield, rec.measurableIndex, rec.servingSizePerPerson, defaultPortionUnit)
          : 0;
      const resolvedPortion =
        rec.servingSizePerPerson && rec.servingSizePerPerson > 0
          ? rec.servingSizePerPerson
          : resolvedPersons > 0
          ? computePortionFromPersons(rec.baseYield, rec.measurableIndex, resolvedPersons, defaultPortionUnit)
          : 0;
      setPersonsPerYield(resolvedPersons);
      setServingSizePerPerson(resolvedPortion);
    } else {
      setPersonsPerYield(0);
      setServingSizePerPerson(0);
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
    setSelectedRecipeIds([]);
    setPatternDesc('');
    setIsPatternModalOpen(true);
  };

  const openEditPatternModal = (pat: MenuPattern) => {
    setEditingPatternId(pat.id);
    setPatternName(pat.name);
    setPatternMealType(pat.mealType);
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
      showToast('Please provide a Recipe Name.', 'warning');
      return;
    }
    if (!baseYield || baseYield <= 0) {
      showToast('Please enter a valid Base Yield greater than 0.', 'warning');
      return;
    }
    if (measurableIndex !== 'per person') {
      const hasPersons = personsPerYield > 0;
      const hasPortion = servingSizePerPerson > 0;
      if (!hasPersons && !hasPortion) {
        showToast(
          `For "${measurableIndex}" recipes, enter either how many persons this yield feeds OR the quantity per person.`,
          'warning'
        );
        return;
      }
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
              brand: 'Generic',
              category: 'Grocery',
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

      const resolvedPersonsPerYield =
        measurableIndex !== 'per person'
          ? conversionMode === 'serving_size' && servingSizePerPerson > 0
            ? computePersonsFromPortion(baseYield, measurableIndex, servingSizePerPerson, servingSizeUnit)
            : personsPerYield > 0
            ? personsPerYield
            : computePersonsFromPortion(baseYield, measurableIndex, servingSizePerPerson, servingSizeUnit)
          : 0;

      const resolvedServingPerPerson =
        measurableIndex !== 'per person'
          ? conversionMode === 'persons_fed' && personsPerYield > 0
            ? computePortionFromPersons(baseYield, measurableIndex, personsPerYield, servingSizeUnit)
            : servingSizePerPerson > 0
            ? servingSizePerPerson
            : computePortionFromPersons(baseYield, measurableIndex, personsPerYield, servingSizeUnit)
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
              personsPerYield: resolvedPersonsPerYield,
              servingSizePerPerson: resolvedServingPerPerson,
              servingSizeUnit,
              conversionMode,
            }
          : {}),
        prepTimeMinutes: prepTime,
        cookTimeMinutes: cookTime,
        description,
        isAshramSpecific: isAshramSpecific || recipeType === 'Ashram',
        ingredients: resolvedIngredients,
        createdAt: existingRecipe?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await saveRecipe(newRec);
      showToast(
        editingRecipeId ? `Recipe "${newRec.name}" updated!` : `Recipe "${newRec.name}" saved!`,
        'success'
      );
      setIsRecipeModalOpen(false);
      setEditingRecipeId(null);
      setRecipeName('');
      setDescription('');
      setIsAshramSpecific(false);
      setIngredientsList([]);
    } catch (err: any) {
      showToast(err?.message || 'Failed to save recipe. Please try again.', 'error');
    }
  };

  const handleSavePattern = async () => {
    if (!patternName.trim() || selectedRecipeIds.length === 0) {
      showToast('Please provide Pattern Name and select at least one recipe.', 'warning');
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

  const filteredPatterns = patterns.filter(
    (p) =>
      !searchQuery.trim() ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.mealType.toLowerCase().includes(searchQuery.toLowerCase())
  );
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
            Recipes & Menu Patterns
          </h1>
        </div>

        <div className="toolbar-btn-row">
          <button
            onClick={() => openAuditModal('recipe')}
            className="modern-btn-secondary"
            title="View recipe audit trail"
          >
            <History className="w-3.5 h-3.5 text-purple-500" />
            <span>Audit History</span>
          </button>

          <button
            onClick={() => (activeTab === 'recipes' ? openCreateRecipeModal() : openCreatePatternModal())}
            className="modern-btn-primary bg-gradient-to-b from-orange-500 to-orange-600 text-white"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{activeTab === 'recipes' ? 'Add Recipe' : 'Create Pattern'}</span>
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
            Recipes ({recipes.length})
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
            placeholder={`Search ${activeTab}...`}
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

      {/* View 1: Recipes */}
      {activeTab === 'recipes' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {paginatedRecipes.length === 0 ? (
              <div className="col-span-full py-12 text-center text-slate-400 text-xs">
                No recipes found matching your search.
              </div>
            ) : (
              paginatedRecipes.map((rec, idx) => {
                const isMobileExpanded =
                  focusedRecipeIdMobile === rec.id || (focusedRecipeIdMobile === null && idx === 0);
                return (
                <div
                  key={rec.id}
                  onClick={() => setFocusedRecipeIdMobile(rec.id)}
                  className="modern-card p-4 sm:p-5 rounded-2xl space-y-3 hover:-translate-y-0.5 hover:shadow-lg cursor-pointer md:cursor-default"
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
                        title="Edit recipe"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 md:hidden transition-transform ${
                          isMobileExpanded ? 'rotate-180 text-orange-500' : ''
                        }`}
                      />
                    </div>
                  </div>

                  <div className={`${isMobileExpanded ? 'block' : 'hidden md:block'} space-y-3`}>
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

      {/* View 2: Patterns (Only Admin) */}
      {activeTab === 'patterns' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {paginatedPatterns.length === 0 ? (
              <div className="col-span-full py-12 text-center text-slate-400 text-xs">
                No patterns found matching your search.
              </div>
            ) : (
              paginatedPatterns.map((pat, idx) => {
                const isMobileExpanded =
                  focusedPatternIdMobile === pat.id || (focusedPatternIdMobile === null && idx === 0);
                return (
                <div
                  key={pat.id}
                  onClick={() => setFocusedPatternIdMobile(pat.id)}
                  className="modern-card p-4 sm:p-5 rounded-2xl space-y-3 hover:-translate-y-0.5 hover:shadow-lg cursor-pointer md:cursor-default"
                >
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <span className="text-[10px] font-black uppercase bg-orange-100 dark:bg-orange-950 text-orange-700 dark:text-orange-400 px-2 py-0.5 rounded">
                        {pat.mealType} Pattern
                      </span>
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
                      {(isAdmin || isSAdmin) && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deletePattern(pat.id);
                          }}
                          className="text-rose-500 hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                          title="Delete pattern"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 md:hidden transition-transform ${
                          isMobileExpanded ? 'rotate-180 text-orange-500' : ''
                        }`}
                      />
                    </div>
                  </div>

                  <div className={`${isMobileExpanded ? 'block' : 'hidden md:block'} space-y-3`}>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{pat.description}</p>

                  <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-700">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Contains Recipes:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {pat.recipeIds.map((rId) => {
                        const r = recipes.find((item) => item.id === rId);
                        return (
                          <span
                            key={rId}
                            className="bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs px-2 py-1 rounded-lg font-medium"
                          >
                            {r?.name || 'Recipe'}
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

      {/* Modal: Add / Edit Recipe */}
      {isRecipeModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsRecipeModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              {editingRecipeId ? 'Edit Recipe' : 'Add New Recipe'}
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Recipe Name</label>
                <input
                  type="text"
                  placeholder="e.g. Sabudana Kheer (Ekadashi)"
                  value={recipeName}
                  onChange={(e) => setRecipeName(e.target.value)}
                  className="w-full mt-1 p-2 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">Occasion</label>
                  <select
                    value={occasion}
                    onChange={(e) => setOccasion(e.target.value as Occasion)}
                    className="w-full h-9 mt-1 px-2.5 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-900 dark:text-white"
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
                    className="w-full h-9 mt-1 px-2.5 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-900 dark:text-white"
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
                    className="w-full h-9 mt-1 px-2.5 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-900 dark:text-white"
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-1">
                  <input
                    type="number"
                    min="0.1"
                    step={measurableIndex === 'piece' || measurableIndex === 'per person' ? '1' : 'any'}
                    value={baseYield === 0 ? '' : baseYield}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const allowDecimal = measurableIndex === 'kg' || measurableIndex === 'litre';
                      const { numValue } = sanitizeNumericChange(e, allowDecimal);
                      const nextYield = allowDecimal ? numValue : Math.round(numValue);
                      setBaseYield(nextYield);
                      if (measurableIndex !== 'per person') {
                        if (conversionMode === 'persons_fed' && personsPerYield > 0) {
                          setServingSizePerPerson(
                            computePortionFromPersons(nextYield, measurableIndex, personsPerYield, servingSizeUnit)
                          );
                        } else if (conversionMode === 'serving_size' && servingSizePerPerson > 0) {
                          setPersonsPerYield(
                            computePersonsFromPortion(nextYield, measurableIndex, servingSizePerPerson, servingSizeUnit)
                          );
                        }
                      }
                    }}
                    placeholder="10"
                    className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-900 dark:text-white font-semibold"
                  />
                  <select
                    value={measurableIndex}
                    onChange={(e) => {
                      const nextUnit = e.target.value as MeasurableIndex;
                      setMeasurableIndex(nextUnit);
                      const adjustedYield =
                        (nextUnit === 'piece' || nextUnit === 'per person') && baseYield
                          ? Math.max(1, Math.round(baseYield))
                          : baseYield;
                      if (adjustedYield !== baseYield) {
                        setBaseYield(adjustedYield);
                      }
                      if (nextUnit !== 'per person') {
                        const defaultSub = getDefaultPortionUnit(nextUnit) || nextUnit;
                        setServingSizeUnit(defaultSub);
                        if (conversionMode === 'persons_fed' && personsPerYield > 0) {
                          setServingSizePerPerson(
                            computePortionFromPersons(adjustedYield, nextUnit, personsPerYield, defaultSub)
                          );
                        } else if (conversionMode === 'serving_size' && servingSizePerPerson > 0) {
                          setPersonsPerYield(
                            computePersonsFromPortion(adjustedYield, nextUnit, servingSizePerPerson, defaultSub)
                          );
                        }
                      }
                    }}
                    className="w-full h-9 px-3 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-900 dark:text-white font-semibold"
                  >
                    <option value="per person">per person</option>
                    <option value="piece">piece</option>
                    <option value="litre">litre</option>
                    <option value="kg">kg</option>
                  </select>
                </div>

                {/* Full-width Uniform Batch-to-Person Auto Calculator */}
                {measurableIndex !== 'per person' && (
                  <div className="mt-3 p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700/80 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-slate-700/60">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100">
                          Batch Scaling
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                          {baseYield || 0} {measurableIndex} → Headcount
                        </span>
                      </div>
                      <div className="grid grid-cols-2 p-0.5 rounded-xl bg-slate-200/80 dark:bg-slate-800 text-[11px] font-bold w-full sm:w-auto">
                        <button
                          type="button"
                          onClick={() => setConversionMode('persons_fed')}
                          className={`px-3 py-1 rounded-lg transition text-center whitespace-nowrap ${
                            conversionMode === 'persons_fed'
                              ? 'bg-white dark:bg-slate-700 text-orange-600 dark:text-orange-400 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          By People Fed
                        </button>
                        <button
                          type="button"
                          onClick={() => setConversionMode('serving_size')}
                          className={`px-3 py-1 rounded-lg transition text-center whitespace-nowrap ${
                            conversionMode === 'serving_size'
                              ? 'bg-white dark:bg-slate-700 text-orange-600 dark:text-orange-400 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          By Portion / Person
                        </button>
                      </div>
                    </div>

                    {conversionMode === 'persons_fed' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                            People Fed ({baseYield || 0} {measurableIndex})
                          </label>
                          <input
                            type="number"
                            min="1"
                            step="any"
                            value={personsPerYield === 0 ? '' : personsPerYield}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => {
                              const { numValue } = sanitizeNumericChange(e, true);
                              setPersonsPerYield(numValue);
                              setServingSizePerPerson(
                                computePortionFromPersons(baseYield, measurableIndex, numValue, servingSizeUnit)
                              );
                            }}
                            placeholder="e.g. 30"
                            className="w-full h-9 mt-1 px-3 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white font-bold text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                            Auto-Calculated Portion
                          </label>
                          <div className="w-full h-9 mt-1 px-3 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/70 flex items-center justify-between text-xs font-extrabold text-emerald-800 dark:text-emerald-200">
                            <span>
                              {personsPerYield > 0 && baseYield > 0
                                ? `${computePortionFromPersons(baseYield, measurableIndex, personsPerYield, servingSizeUnit)} ${servingSizeUnit}`
                                : '—'}
                            </span>
                            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                              per person
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                            Portion per Person
                          </label>
                          <div className="flex items-center gap-1.5 mt-1">
                            <input
                              type="number"
                              min="0.1"
                              step="any"
                              value={servingSizePerPerson === 0 ? '' : servingSizePerPerson}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => {
                                const { numValue } = sanitizeNumericChange(e, true);
                                setServingSizePerPerson(numValue);
                                setPersonsPerYield(
                                  computePersonsFromPortion(baseYield, measurableIndex, numValue, servingSizeUnit)
                                );
                              }}
                              placeholder={measurableIndex === 'litre' ? 'e.g. 150' : measurableIndex === 'kg' ? 'e.g. 200' : 'e.g. 2'}
                              className="flex-1 min-w-0 h-9 px-3 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white font-bold text-xs"
                            />
                            <select
                              value={servingSizeUnit}
                              onChange={(e) => {
                                const nextSub = e.target.value;
                                setServingSizeUnit(nextSub);
                                if (servingSizePerPerson > 0) {
                                  setPersonsPerYield(
                                    computePersonsFromPortion(baseYield, measurableIndex, servingSizePerPerson, nextSub)
                                  );
                                }
                              }}
                              className="w-20 h-9 px-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 dark:text-white font-bold text-xs"
                            >
                              {measurableIndex === 'litre' && (
                                <>
                                  <option value="ml">ml</option>
                                  <option value="litre">litre</option>
                                </>
                              )}
                              {measurableIndex === 'kg' && (
                                <>
                                  <option value="g">g</option>
                                  <option value="kg">kg</option>
                                </>
                              )}
                              {measurableIndex === 'piece' && <option value="piece">piece</option>}
                            </select>
                          </div>
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                            Auto-Calculated People Fed
                          </label>
                          <div className="w-full h-9 mt-1 px-3 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/70 flex items-center justify-between text-xs font-extrabold text-emerald-800 dark:text-emerald-200">
                            <span>
                              {servingSizePerPerson > 0 && baseYield > 0
                                ? `${computePersonsFromPortion(baseYield, measurableIndex, servingSizePerPerson, servingSizeUnit)} persons`
                                : '—'}
                            </span>
                            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                              per batch
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Dedicated Ashram Recipe Toggle */}
              <label className="flex items-center space-x-2 p-2 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAshramSpecific || recipeType === 'Ashram'}
                  onChange={(e) => setIsAshramSpecific(e.target.checked)}
                  className="rounded text-amber-600 focus:ring-amber-500"
                />
                <span className="font-bold text-amber-900 dark:text-amber-200 text-xs">
                  🕉️ Dedicated for Brahmacari Ashram (Weekly Rotation)
                </span>
              </label>

              {/* Dynamic Ingredients List */}
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-slate-700 dark:text-slate-300">Ingredients List</span>
                  <button
                    type="button"
                    onClick={handleAddIngredientToRecipe}
                    className="px-3 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 dark:bg-orange-950/50 dark:hover:bg-orange-900/50 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-800 font-bold transition"
                  >
                    + Add Item
                  </button>
                </div>

                {ingredientsList.length === 0 && (
                  <p className="text-[11px] text-slate-400 italic py-1">
                    Click "+ Add Item" to add ingredients to this recipe.
                  </p>
                )}

                {ingredientsList.map((ing, idx) => (
                  <div key={idx} className="flex gap-2 items-center flex-wrap sm:flex-nowrap">
                    {ing.ingredientId === '__custom__' ? (
                      <div className="flex-1 min-w-[130px] flex items-center gap-1">
                        <input
                          type="text"
                          placeholder="Ingredient name (e.g. Basmati Rice)"
                          value={ing.customName || ''}
                          onChange={(e) => {
                            const copy = [...ingredientsList];
                            copy[idx].customName = e.target.value;
                            setIngredientsList(copy);
                          }}
                          className="w-full p-2 border border-orange-300 dark:border-orange-700 rounded-xl dark:bg-slate-900 dark:text-white text-xs"
                        />
                        {stockItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const copy = [...ingredientsList];
                              copy[idx].ingredientId = stockItems[0].id;
                              copy[idx].customName = undefined;
                              setIngredientsList(copy);
                            }}
                            className="text-[10px] font-bold text-slate-500 hover:text-orange-500 px-1.5"
                            title="Switch to existing stock item"
                          >
                            List
                          </button>
                        )}
                      </div>
                    ) : (
                      <select
                        value={ing.ingredientId}
                        onChange={(e) => {
                          const copy = [...ingredientsList];
                          if (e.target.value === '__custom__') {
                            copy[idx].ingredientId = '__custom__';
                            copy[idx].customName = '';
                          } else {
                            const chosen = stockItems.find((s) => s.id === e.target.value);
                            copy[idx].ingredientId = e.target.value;
                            if (chosen && !copy[idx].unit) {
                              copy[idx].unit = chosen.measureIndex || 'kg';
                            }
                          }
                          setIngredientsList(copy);
                        }}
                        className="flex-1 min-w-[130px] p-2 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-900 dark:text-white text-xs"
                      >
                        {stockItems.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.category})
                          </option>
                        ))}
                        <option value="__custom__">+ Type New Ingredient...</option>
                      </select>
                    )}

                    <input
                      type="number"
                      step={ing.unit === 'piece' ? '1' : 'any'}
                      min="0"
                      placeholder="0"
                      value={ing.quantity === 0 ? '' : ing.quantity}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        const isPiece = ing.unit === 'piece';
                        const { numValue } = sanitizeNumericChange(e, !isPiece);
                        const copy = [...ingredientsList];
                        copy[idx].quantity = isPiece ? Math.round(numValue) : numValue;
                        setIngredientsList(copy);
                      }}
                      className="w-20 p-2 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-900 dark:text-white text-xs font-semibold"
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
                      className="w-24 p-2 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-900 dark:text-white text-xs font-bold cursor-pointer"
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
                      onClick={() => setIngredientsList(ingredientsList.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-rose-500 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                      title="Remove ingredient"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-3">
                <button
                  onClick={() => setIsRecipeModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveRecipe}
                  className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20 transition"
                >
                  {editingRecipeId ? 'Update Recipe' : 'Save Recipe'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Create / Edit Pattern */}
      {isPatternModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsPatternModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              {editingPatternId ? 'Edit Menu Pattern' : 'Create Menu Pattern'}
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Pattern Name</label>
                <input
                  type="text"
                  placeholder="e.g. Pattern 1 - Jeera rice, dal, mix-veg, sweet rice"
                  value={patternName}
                  onChange={(e) => setPatternName(e.target.value)}
                  className="w-full mt-1 p-2 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Meal Slot</label>
                <select
                  value={patternMealType}
                  onChange={(e) => setPatternMealType(e.target.value as MealType)}
                  className="w-full mt-1 p-2 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-900 dark:text-white"
                >
                  <option value="Breakfast">Breakfast</option>
                  <option value="Lunch">Lunch</option>
                  <option value="Dinner">Dinner</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Select Recipes</label>
                <div className="mt-1 max-h-40 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl p-2 space-y-1">
                  {recipes.map((r) => (
                    <label key={r.id} className="flex items-center space-x-2 p-1 hover:bg-slate-50 dark:hover:bg-slate-700 rounded cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedRecipeIds.includes(r.id)}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedRecipeIds([...selectedRecipeIds, r.id]);
                          else setSelectedRecipeIds(selectedRecipeIds.filter((id) => id !== r.id));
                        }}
                      />
                      <span className="text-slate-800 dark:text-white">{r.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-3">
                <button
                  onClick={() => setIsPatternModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSavePattern}
                  className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20 transition"
                >
                  {editingPatternId ? 'Update Pattern' : 'Save Pattern'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
