import React from 'react';
import { CheckCircle2, Flame, Plus, Search, Sparkles } from 'lucide-react';
import { MenuPattern, Occasion, PatternIntensity, Recipe } from '../../types/recipe';
import { DayMenuSchedule, MealSlotKey } from '../../types/menu';
import { ProgramMealSummary } from '../../types/program';
import { PATTERN_INTENSITY_BADGE } from '../../config/constants';
import { RankedPatternSuggestion, RankedRecipeSuggestion } from '../../core/stockMenuOptimizer';
import { ModalShell } from '../common/ModalShell';

interface AddMenuToSlotModalProps {
  mealKey: MealSlotKey;
  mealTitle: string;
  selectedDay: number;
  activeDay: DayMenuSchedule;
  programSummary: ProgramMealSummary | null;
  dishModalTab: 'recipes' | 'patterns';
  setDishModalTab: (tab: 'recipes' | 'patterns') => void;
  dishSearch: string;
  setDishSearch: (q: string) => void;
  dishOccasionFilter: 'all' | 'Ashram' | Occasion;
  setDishOccasionFilter: (occ: 'all' | 'Ashram' | Occasion) => void;
  smartStockSort: boolean;
  setSmartStockSort: React.Dispatch<React.SetStateAction<boolean>>;
  patternIntensityFilter: 'All' | PatternIntensity;
  setPatternIntensityFilter: (level: 'All' | PatternIntensity) => void;
  filteredRecipesCount: number;
  totalPatternsCount: number;
  rankedModalRecipes: RankedRecipeSuggestion[];
  rankedModalPatterns: RankedPatternSuggestion[];
  recipeMap: Map<string, Recipe>;
  onAddRecipe: (mealKey: MealSlotKey, recipeId: string) => void;
  onApplyPattern: (mealKey: MealSlotKey, pattern: MenuPattern) => void;
  onClose: () => void;
}

export const AddMenuToSlotModal: React.FC<AddMenuToSlotModalProps> = ({
  mealKey,
  mealTitle,
  selectedDay,
  activeDay,
  programSummary,
  dishModalTab,
  setDishModalTab,
  dishSearch,
  setDishSearch,
  dishOccasionFilter,
  setDishOccasionFilter,
  smartStockSort,
  setSmartStockSort,
  patternIntensityFilter,
  setPatternIntensityFilter,
  filteredRecipesCount,
  totalPatternsCount,
  rankedModalRecipes,
  rankedModalPatterns,
  recipeMap,
  onAddRecipe,
  onApplyPattern,
  onClose,
}) => {
  return (
    <ModalShell
      title={
        <div className="flex flex-wrap items-center gap-2">
          <span>
            Add Menus: Day {selectedDay} — {mealTitle}
          </span>
          {activeDay.isEkadashi && (
            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-300 border border-purple-300">
              ✨ Ekadashi Day
            </span>
          )}
          {programSummary?.hasSpecialProgram && (
            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-purple-600 text-white">
              Special Program Only
            </span>
          )}
        </div>
      }
      subtitle={
        programSummary?.hasSpecialProgram
          ? 'Special Program on this weekday: choose Special category menus or Special meal patterns.'
          : 'Choose individual menus or load a pre-set meal pattern into this slot.'
      }
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      footer={
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition"
          >
            Done
          </button>
        </div>
      }
    >
      {/* Modal Tabs: Recipes vs Patterns */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
          <button
            onClick={() => setDishModalTab('recipes')}
            className={`px-3 py-1.5 rounded-lg transition ${
              dishModalTab === 'recipes'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Individual Menus ({filteredRecipesCount})
          </button>
          <button
            onClick={() => setDishModalTab('patterns')}
            className={`px-3 py-1.5 rounded-lg transition ${
              dishModalTab === 'patterns'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Meal Patterns ({totalPatternsCount})
          </button>
        </div>

        {dishModalTab === 'recipes' && (
          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search dish name..."
              value={dishSearch}
              onChange={(e) => setDishSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>
        )}
      </div>

      {/* Occasion Filter Chips & Stock-First Sort (only for recipes tab) */}
      {dishModalTab === 'recipes' && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'Ashram', 'Normal', 'Ekadashi', 'Fasting'] as const).map((occ) => (
              <button
                key={occ}
                onClick={() => setDishOccasionFilter(occ)}
                className={`px-2.5 py-1 rounded-lg font-bold text-xs transition ${
                  dishOccasionFilter === occ
                    ? 'bg-orange-500 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                }`}
              >
                {occ === 'all' ? 'All Occasions' : occ === 'Ashram' ? '🕉️ Ashram Specials' : occ}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSmartStockSort((v) => !v)}
            className={`px-2.5 py-1 rounded-lg font-bold text-[11px] inline-flex items-center gap-1 border transition ${
              smartStockSort
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
            }`}
            title="Prioritize menus using available / Use-First grocery stock without repeating recent dishes"
          >
            <Sparkles className="w-3 h-3" />
            <span>{smartStockSort ? 'Stock + Variety Sort: ON' : 'Default Order'}</span>
          </button>
        </div>
      )}

      {/* List Body */}
      <div className="space-y-2">
        {dishModalTab === 'recipes' ? (
          rankedModalRecipes.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-xs">
              {programSummary?.hasSpecialProgram
                ? 'No Special category menus found. Add Special menus in the Menu Patterns tab first.'
                : 'No menus found matching your search.'}
            </div>
          ) : (
            rankedModalRecipes.map(({ recipe: r, stockScore, variety }) => {
              const isAlreadyAdded = (activeDay[mealKey]?.recipeIds || []).includes(r.id);
              const isGrainOnEkadashi = activeDay.isEkadashi && r.occasion === 'Normal';
              const coveragePct = Math.round(stockScore.coverageRatio * 100);

              return (
                <div
                  key={r.id}
                  className="bg-slate-50 dark:bg-slate-800/80 p-3 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between hover:bg-white dark:hover:bg-slate-800 transition"
                >
                  <div className="min-w-0 flex-1 mr-3">
                    <div className="flex items-center flex-wrap gap-1.5">
                      <span className="font-extrabold text-slate-900 dark:text-white text-xs truncate">
                        {r.name}
                      </span>
                      {(r.type === 'Ashram' || r.isAshramSpecific) && (
                        <span className="text-[9px] font-black uppercase bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-200 px-1.5 py-0.2 rounded border border-amber-300 dark:border-amber-800">
                          🕉️ Ashram
                        </span>
                      )}
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                          r.occasion === 'Ekadashi'
                            ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {r.occasion}
                      </span>

                      {stockScore.totalIngredients > 0 && (
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                            stockScore.isFullyInStock
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                              : coveragePct >= 50
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                              : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                          }`}
                          title={`Covers ₹${stockScore.coveredCost} from existing stock; approx ₹${stockScore.missingCost} extra needed`}
                        >
                          {stockScore.isFullyInStock
                            ? `100% In Stock${stockScore.coveredCost > 0 ? ` (₹${stockScore.coveredCost})` : ''}`
                            : `${coveragePct}% Stock (${stockScore.missingCount} to buy)`}
                        </span>
                      )}

                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                          variety.tone === 'fresh'
                            ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
                            : variety.tone === 'ok'
                            ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                            : variety.tone === 'cooldown'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                            : 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                        }`}
                      >
                        {variety.label}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1 flex items-center flex-wrap gap-x-2 gap-y-0.5">
                      <span>{r.type} &bull; {r.mealType}</span>
                      <span>&bull;</span>
                      <span>{r.ingredients.length} ingredients</span>
                      {stockScore.priorityMatches.length > 0 && (
                        <span className="text-orange-600 dark:text-orange-400 font-bold inline-flex items-center gap-0.5">
                          <Flame className="w-2.5 h-2.5" />
                          Uses Use-First: {stockScore.priorityMatches.slice(0, 2).join(', ')}
                          {stockScore.priorityMatches.length > 2
                            ? ` +${stockScore.priorityMatches.length - 2}`
                            : ''}
                        </span>
                      )}
                      {stockScore.priorityMatches.length === 0 && stockScore.surplusMatches.length > 0 && (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          Uses surplus: {stockScore.surplusMatches.slice(0, 2).join(', ')}
                        </span>
                      )}
                      {isGrainOnEkadashi && (
                        <span className="text-rose-600 dark:text-rose-400 font-bold">
                          ⚠️ Non-Ekadashi Grain
                        </span>
                      )}
                    </div>
                  </div>

                  {isAlreadyAdded ? (
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center space-x-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Added</span>
                    </span>
                  ) : (
                    <button
                      onClick={() => onAddRecipe(mealKey, r.id)}
                      className="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-sm transition flex items-center space-x-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  )}
                </div>
              );
            })
          )
        ) : totalPatternsCount === 0 ? (
          <div className="py-12 text-center text-slate-400 text-xs">
            No meal patterns configured yet. Create patterns in the Menu Patterns tab.
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-1.5 text-xs pb-1">
              {(['All', 'Light', 'Medium', 'Heavy'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setPatternIntensityFilter(level)}
                  className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition ${
                    patternIntensityFilter === level
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                  }`}
                >
                  {level === 'All' ? 'All Categories' : level}
                </button>
              ))}
            </div>

            {rankedModalPatterns.length === 0 ? (
              <div className="py-10 text-center text-slate-400 text-xs">
                No {patternIntensityFilter} patterns found.
              </div>
            ) : (
              rankedModalPatterns.map(({ pattern: pat, intensity, isMealMatch, isEkadashiValid, worstVariety, stockScore }) => {
                const covPct = Math.round(stockScore.coverageRatio * 100);
                return (
                  <div
                    key={pat.id}
                    className="bg-slate-50 dark:bg-slate-800/80 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1 mr-2">
                      <div className="flex items-center flex-wrap gap-1.5">
                        <span className="font-extrabold text-slate-900 dark:text-white text-xs">
                          {pat.name}
                        </span>
                        <span
                          className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded border ${PATTERN_INTENSITY_BADGE[intensity]}`}
                        >
                          {intensity}
                        </span>
                        {!isMealMatch && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                            {pat.mealType}
                          </span>
                        )}
                        {stockScore.totalIngredients > 0 && (
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                              stockScore.isFullyInStock
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                                : covPct >= 50
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                                : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {stockScore.isFullyInStock ? '100% In Stock' : `${covPct}% Stock`}
                          </span>
                        )}
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                            !isEkadashiValid
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                              : worstVariety.tone === 'fresh'
                              ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
                              : worstVariety.tone === 'ok'
                              ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                              : worstVariety.tone === 'cooldown'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                              : 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                          }`}
                        >
                          {!isEkadashiValid ? '⚠️ Non-Ekadashi' : worstVariety.label}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {pat.recipeIds.map((rId) => {
                          const r = recipeMap.get(rId);
                          return (
                            <span
                              key={rId}
                              className="text-[9px] bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-1.5 py-0.5 rounded"
                            >
                              {r?.name || 'Dish'}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      onClick={() => onApplyPattern(mealKey, pat)}
                      className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold shadow-sm transition flex-shrink-0"
                    >
                      Apply Pattern
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </ModalShell>
  );
};
