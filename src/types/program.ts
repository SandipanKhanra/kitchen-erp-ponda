export type ProgramCategory = 'General' | 'Special';
export type ProgramMealSlot = 'breakfast' | 'lunch' | 'dinner';
export type DayOfWeekNumber = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday .. 6 = Saturday

export interface Program {
  id: string;
  centerId: string;
  name: string;
  coordinatorName: string;
  coordinatorNumber: string;
  count: number;
  dayOfWeek: DayOfWeekNumber;
  category: ProgramCategory; // 'General' | 'Special'
  mealSlot: ProgramMealSlot; // 'breakfast' | 'lunch' | 'dinner' (legacy defaults to 'dinner')
  isActive: boolean;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProgramMealSummary {
  programs: Program[];
  extraCount: number;
  hasSpecialProgram: boolean;
  hasGeneralProgram: boolean;
}

/**
 * Resolve UTC day-of-week (0=Sunday .. 6=Saturday) from a YYYY-MM-DD date string.
 */
export function getDayOfWeekFromISODate(dateStr: string): DayOfWeekNumber | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCDay() as DayOfWeekNumber;
}

/**
 * Filter active programs scheduled on a given YYYY-MM-DD date (optionally scoped by mealSlot).
 */
export function getProgramsForDate(
  programs: Program[],
  dateStr: string,
  mealSlot?: ProgramMealSlot
): Program[] {
  const dow = getDayOfWeekFromISODate(dateStr);
  if (dow === null || !programs || programs.length === 0) return [];
  return programs.filter((p) => {
    if (p.isActive === false || p.dayOfWeek !== dow) return false;
    if (!mealSlot) return true;
    return (p.mealSlot || 'dinner') === mealSlot;
  });
}

/**
 * Determine effective program requirements for a specific date + general meal slot.
 */
export function getProgramSummaryForDateAndMeal(
  programs: Program[],
  dateStr: string,
  mealSlot: ProgramMealSlot
): ProgramMealSummary {
  const matching = getProgramsForDate(programs, dateStr, mealSlot);
  const extraCount = matching.reduce((sum, p) => sum + Math.max(0, Number(p.count) || 0), 0);
  const hasSpecialProgram = matching.some((p) => p.category === 'Special');
  const hasGeneralProgram = matching.some((p) => p.category === 'General');
  return {
    programs: matching,
    extraCount,
    hasSpecialProgram,
    hasGeneralProgram,
  };
}

/**
 * Aggregate all meal summaries for a date across breakfast, lunch, and dinner.
 */
export function getProgramSummaryByMealForDate(
  programs: Program[],
  dateStr: string
): Record<ProgramMealSlot, ProgramMealSummary> {
  return {
    breakfast: getProgramSummaryForDateAndMeal(programs, dateStr, 'breakfast'),
    lunch: getProgramSummaryForDateAndMeal(programs, dateStr, 'lunch'),
    dinner: getProgramSummaryForDateAndMeal(programs, dateStr, 'dinner'),
  };
}
