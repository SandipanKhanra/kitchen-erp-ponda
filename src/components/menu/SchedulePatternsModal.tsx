import React from 'react';
import { Sparkles } from 'lucide-react';
import { FifteenDayMenuPlan } from '../../types/menu';
import { MenuPattern, PatternIntensity } from '../../types/recipe';
import { Program, getProgramSummaryByMealForDate } from '../../types/program';
import { GeneralMealSlotKey, isPatternCompatibleWithSlot } from '../../core/stockMenuOptimizer';
import { ModalShell } from '../common/ModalShell';

export type ScheduleMealConfig = Record<GeneralMealSlotKey, { enabled: boolean; intensity: PatternIntensity }>;

interface SchedulePatternsModalProps {
  activeMenuPlan: FifteenDayMenuPlan;
  selectedDay: number;
  scheduleDays: number[];
  setScheduleDays: React.Dispatch<React.SetStateAction<number[]>>;
  toggleScheduleDay: (day: number) => void;
  scheduleMealConfig: ScheduleMealConfig;
  setScheduleMealConfig: React.Dispatch<React.SetStateAction<ScheduleMealConfig>>;
  patterns: MenuPattern[];
  programs: Program[];
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

export const SchedulePatternsModal: React.FC<SchedulePatternsModalProps> = ({
  activeMenuPlan,
  selectedDay,
  scheduleDays,
  setScheduleDays,
  toggleScheduleDay,
  scheduleMealConfig,
  setScheduleMealConfig,
  patterns,
  programs,
  onSubmit,
  onClose,
}) => {
  return (
    <ModalShell
      asForm
      onSubmit={onSubmit}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      title="Schedule Patterns by Category"
      subtitle="Auto-picks matching patterns using Ekadashi, non-repetition, and stock rules."
      footer={
        <div className="flex justify-end gap-2 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl font-bold bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white shadow-md shadow-purple-600/20 flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Pick &amp; Apply by Rules</span>
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {/* Day Selection */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-slate-700 dark:text-slate-200">
              1. Select Day(s) ({scheduleDays.length} selected)
            </span>
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => setScheduleDays([selectedDay])}
                className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
              >
                Day {selectedDay} Only
              </button>
              <button
                type="button"
                onClick={() => setScheduleDays(Array.from({ length: 15 }, (_, i) => i + 1))}
                className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
              >
                All 15 Days
              </button>
              <button
                type="button"
                onClick={() => setScheduleDays([])}
                className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-rose-600"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: 15 }, (_, i) => i + 1).map((d) => {
              const dayObj = activeMenuPlan.days?.[d];
              const isSel = scheduleDays.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => toggleScheduleDay(d)}
                  className={`py-1.5 rounded-xl font-bold border transition flex items-center justify-center gap-1 ${
                    isSel
                      ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-purple-300'
                  }`}
                >
                  <span>D{d}</span>
                  {dayObj?.isEkadashi && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${isSel ? 'bg-amber-300' : 'bg-purple-500'}`}
                      title="Ekadashi"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Meal & Category Configuration */}
        <div className="space-y-2">
          <span className="font-bold text-slate-700 dark:text-slate-200 block">
            2. Choose Meal(s) &amp; Pattern Category
          </span>
          <div className="space-y-2">
            {(
              [
                { key: 'breakfast', label: 'Breakfast' },
                { key: 'lunch', label: 'Lunch' },
                { key: 'dinner', label: 'Dinner' },
              ] as const
            ).map(({ key, label }) => {
              const cfg = scheduleMealConfig[key];
              const anySpecialOnMeal = scheduleDays.some((d) => {
                const day = activeMenuPlan.days[d];
                return Boolean(day && getProgramSummaryByMealForDate(programs, day.date)[key].hasSpecialProgram);
              });
              const matchCount = patterns.filter(
                (p) =>
                  isPatternCompatibleWithSlot(p.mealType, key) &&
                  (p.intensity || 'Medium') === cfg.intensity &&
                  (p.menuCategory || 'General') === (anySpecialOnMeal ? 'Special' : 'General')
              ).length;

              return (
                <div
                  key={key}
                  className={`p-2.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition ${
                    cfg.enabled
                      ? 'bg-purple-50/60 dark:bg-purple-950/30 border-purple-300 dark:border-purple-800'
                      : 'bg-slate-50/80 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/70 opacity-75'
                  }`}
                >
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800 dark:text-slate-100">
                    <input
                      type="checkbox"
                      checked={cfg.enabled}
                      onChange={(e) =>
                        setScheduleMealConfig((prev) => ({
                          ...prev,
                          [key]: { ...prev[key], enabled: e.target.checked },
                        }))
                      }
                      className="rounded text-purple-600 focus:ring-purple-500"
                    />
                    <span>{label}</span>
                    {cfg.enabled && (
                      <span
                        className={`text-[10px] font-semibold ${
                          matchCount > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        ({matchCount} {cfg.intensity})
                      </span>
                    )}
                  </label>

                  <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 w-full sm:w-48">
                    {(['Light', 'Medium', 'Heavy'] as const).map((level) => (
                      <button
                        key={level}
                        type="button"
                        onClick={() =>
                          setScheduleMealConfig((prev) => ({
                            ...prev,
                            [key]: { enabled: true, intensity: level },
                          }))
                        }
                        className={`py-1 rounded-lg font-bold text-[11px] transition ${
                          cfg.enabled && cfg.intensity === level
                            ? 'bg-purple-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {level}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </ModalShell>
  );
};
