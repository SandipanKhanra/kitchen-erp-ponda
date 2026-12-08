import React, { useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useKitchen } from '../../context/KitchenContext';
import { useToast } from '../../context/ToastContext';
import { useModalClose } from '../../hooks/useModalClose';
import { DAYS_OF_WEEK } from '../../config/constants';
import {
  DayOfWeekNumber,
  Program,
  ProgramCategory,
  ProgramMealSlot,
} from '../../types/program';
import {
  Plus,
  Edit3,
  Trash2,
  Search,
  Users,
  Phone,
  User,
  CalendarDays,
  Sparkles,
  Utensils,
  ChevronDown,
} from 'lucide-react';
import { Pagination } from '../common/Pagination';
import { NumericInput } from '../common/NumericInput';
import { ModalShell } from '../common/ModalShell';

const MEAL_SLOT_OPTIONS: Array<{ value: ProgramMealSlot; label: string }> = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
];

export const ProgramsManagement: React.FC = () => {
  const { currentUser, currentCenter } = useAuth();
  const { programs, saveProgram, deleteProgram } = useKitchen();
  const { showToast } = useToast();

  const [categoryFilter, setCategoryFilter] = useState<'All' | ProgramCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);
  const [focusedMobileId, setFocusedMobileId] = useState<string | null>(null);

  // Add / Edit Program Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [coordinatorName, setCoordinatorName] = useState('');
  const [coordinatorNumber, setCoordinatorNumber] = useState('');
  const [count, setCount] = useState<number>(25);
  const [dayOfWeek, setDayOfWeek] = useState<DayOfWeekNumber>(0);
  const [mealSlot, setMealSlot] = useState<ProgramMealSlot>('dinner');
  const [category, setCategory] = useState<ProgramCategory>('General');
  const [isActive, setIsActive] = useState(true);

  useModalClose(isModalOpen, () => setIsModalOpen(false));

  const dayLabelMap = useMemo(
    () => new Map(DAYS_OF_WEEK.map((d) => [d.value, d.label])),
    []
  );
  const mealLabelMap = useMemo(
    () => new Map(MEAL_SLOT_OPTIONS.map((m) => [m.value, m.label])),
    []
  );

  const openCreateModal = () => {
    setEditingId(null);
    setName('');
    setCoordinatorName('');
    setCoordinatorNumber('');
    setCount(25);
    setDayOfWeek(0);
    setMealSlot('dinner');
    setCategory('General');
    setIsActive(true);
    setIsModalOpen(true);
  };

  const openEditModal = (prog: Program) => {
    setEditingId(prog.id);
    setName(prog.name);
    setCoordinatorName(prog.coordinatorName);
    setCoordinatorNumber(prog.coordinatorNumber);
    setCount(prog.count);
    setDayOfWeek(prog.dayOfWeek);
    setMealSlot(prog.mealSlot || 'dinner');
    setCategory(prog.category);
    setIsActive(prog.isActive !== false);
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      showToast('Please enter a Program Name.', 'warning');
      return;
    }
    if (!coordinatorName.trim()) {
      showToast('Please enter the Co-ordinator Name.', 'warning');
      return;
    }
    if (!coordinatorNumber.trim()) {
      showToast('Please enter the Co-ordinator Phone Number.', 'warning');
      return;
    }
    if (!count || count <= 0) {
      showToast('Program count must be greater than 0.', 'warning');
      return;
    }

    const existing = editingId ? programs.find((p) => p.id === editingId) : undefined;
    const now = new Date().toISOString();
    const prog: Program = {
      id: editingId || `prog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      centerId: currentCenter.id,
      name: name.trim(),
      coordinatorName: coordinatorName.trim(),
      coordinatorNumber: coordinatorNumber.trim(),
      count: Math.round(count),
      dayOfWeek,
      mealSlot,
      category,
      isActive,
      createdBy: existing?.createdBy || currentUser.uid,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    try {
      await saveProgram(prog);
      const mLabel = mealLabelMap.get(prog.mealSlot) || 'Dinner';
      showToast(
        editingId
          ? `Program "${prog.name}" updated!`
          : `Program "${prog.name}" added for ${dayLabelMap.get(prog.dayOfWeek)} ${mLabel}!`,
        'success'
      );
      setIsModalOpen(false);
    } catch (err: any) {
      showToast(err?.message || 'Failed to save program.', 'error');
    }
  };

  const handleDelete = async (prog: Program) => {
    if (!window.confirm(`Delete program "${prog.name}"?`)) return;
    try {
      await deleteProgram(prog.id);
      showToast(`Deleted program "${prog.name}".`, 'info');
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete program.', 'error');
    }
  };

  const filteredPrograms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...programs]
      .filter((p) => {
        const matchCat = categoryFilter === 'All' || p.category === categoryFilter;
        const dayName = (dayLabelMap.get(p.dayOfWeek) || '').toLowerCase();
        const slotName = (p.mealSlot || 'dinner').toLowerCase();
        const matchSearch =
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.coordinatorName.toLowerCase().includes(q) ||
          p.coordinatorNumber.toLowerCase().includes(q) ||
          dayName.includes(q) ||
          slotName.includes(q) ||
          p.category.toLowerCase().includes(q);
        return matchCat && matchSearch;
      })
      .sort((a, b) => {
        if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
        return a.name.localeCompare(b.name);
      });
  }, [programs, categoryFilter, searchQuery, dayLabelMap]);

  const paginatedPrograms = filteredPrograms.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Weekly Programs
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Schedule programs for <strong>Breakfast, Lunch, or Dinner</strong> &bull; General meal &amp; Program meal share the same rotating menu.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="modern-btn-primary bg-gradient-to-b from-orange-500 to-orange-600 text-white"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Program</span>
        </button>
      </div>

      {/* Category Filter Pills & Search */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(['All', 'General', 'Special'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategoryFilter(cat);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl font-bold transition border ${
                categoryFilter === cat
                  ? 'bg-orange-500 text-white border-orange-500 shadow-sm'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-orange-300'
              }`}
            >
              {cat === 'All'
                ? `All Programs (${programs.length})`
                : `${cat} (${programs.filter((p) => p.category === cat).length})`}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search program, meal, day..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            className="w-full h-9 pl-9 pr-3 bg-white/90 dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/90 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-orange-500 text-slate-900 dark:text-white placeholder-slate-400"
          />
        </div>
      </div>

      {/* Program Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 desk:grid-cols-3 gap-4">
        {paginatedPrograms.length === 0 ? (
          <div className="col-span-full py-12 text-center text-slate-400 text-xs modern-card rounded-2xl">
            No weekly programs configured yet. Click &ldquo;Add Program&rdquo; to schedule a program.
          </div>
        ) : (
          paginatedPrograms.map((prog, idx) => {
            const dayName = dayLabelMap.get(prog.dayOfWeek) || 'Sunday';
            const mealName = mealLabelMap.get(prog.mealSlot || 'dinner') || 'Dinner';
            const isSpecial = prog.category === 'Special';
            const isMobileExpanded =
              focusedMobileId === prog.id || (focusedMobileId === null && idx === 0);

            return (
              <div
                key={prog.id}
                onClick={() => setFocusedMobileId(prog.id)}
                className={`modern-card p-4 sm:p-5 rounded-2xl space-y-3 hover:-translate-y-0.5 hover:shadow-lg cursor-pointer desk:cursor-default ${
                  prog.isActive === false ? 'opacity-65' : ''
                }`}
              >
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <div className="flex items-center flex-wrap gap-1.5">
                      <span
                        className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border inline-flex items-center gap-1 ${
                          isSpecial
                            ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                            : 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                        }`}
                      >
                        {isSpecial && <Sparkles className="w-2.5 h-2.5" />}
                        {prog.category}
                      </span>
                      <span className="text-[10px] font-black uppercase bg-orange-100 dark:bg-orange-950 text-orange-700 dark:text-orange-400 px-2 py-0.5 rounded inline-flex items-center gap-1">
                        <CalendarDays className="w-2.5 h-2.5" />
                        {dayName}
                      </span>
                      <span className="text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded inline-flex items-center gap-1">
                        <Utensils className="w-2.5 h-2.5" />
                        {mealName}
                      </span>
                      {prog.isActive === false && (
                        <span className="text-[10px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded">
                          Paused
                        </span>
                      )}
                    </div>
                    <h3 className="font-extrabold text-slate-900 dark:text-white text-base mt-1.5">
                      {prog.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditModal(prog);
                      }}
                      className="text-slate-400 hover:text-orange-500 p-1.5 rounded-lg hover:bg-orange-50 dark:hover:bg-orange-950/40 transition"
                      title="Edit program"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(prog);
                      }}
                      className="text-rose-500 hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                      title="Delete program"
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

                <div className={`${isMobileExpanded ? 'block' : 'hidden desk:block'} space-y-2 pt-2 border-t border-slate-100 dark:border-slate-700/60 text-xs`}>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <Users className="w-3.5 h-3.5 text-orange-500" />
                      <span>Program Count</span>
                    </span>
                    <strong className="text-slate-900 dark:text-white">{prog.count} Pax</strong>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <User className="w-3.5 h-3.5 text-indigo-500" />
                      <span>Co-ordinator</span>
                    </span>
                    <strong className="text-slate-800 dark:text-slate-200 truncate max-w-[160px]">
                      {prog.coordinatorName}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <Phone className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Number</span>
                    </span>
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                      {prog.coordinatorNumber}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 dark:text-slate-500 pt-1">
                    {isSpecial
                      ? `Uses Special category menus/patterns for ${mealName}.`
                      : `Uses all non-Special menus/patterns for ${mealName}.`}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <Pagination
        currentPage={page}
        totalItems={filteredPrograms.length}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        pageSizeOptions={[6, 12, 18]}
      />

      {/* Modal: Add / Edit Program */}
      {isModalOpen && (
        <ModalShell
          title={editingId ? 'Edit Program' : 'Add New Program'}
          subtitle="Assign day of week, meal timing, and category."
          maxWidthClass="max-w-md"
          onClose={() => setIsModalOpen(false)}
          footer={
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-full sm:w-auto px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="w-full sm:w-auto px-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20 transition"
              >
                {editingId ? 'Update Program' : 'Save Program'}
              </button>
            </div>
          }
        >
          <div className="space-y-3.5 text-xs">
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300">Program Name</label>
              <input
                type="text"
                placeholder="e.g. Sunday Youth Satsang Feast"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full mt-1 p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 dark:text-white text-sm sm:text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Co-ordinator Name</label>
                <input
                  type="text"
                  placeholder="e.g. Govinda Das"
                  value={coordinatorName}
                  onChange={(e) => setCoordinatorName(e.target.value)}
                  className="w-full mt-1 p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 dark:text-white text-sm sm:text-xs"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Co-ordinator Number</label>
                <input
                  type="tel"
                  placeholder="e.g. 9876543210"
                  value={coordinatorNumber}
                  onChange={(e) => setCoordinatorNumber(e.target.value)}
                  className="w-full mt-1 p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 dark:text-white text-sm sm:text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Day of Week</label>
                <select
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(Number(e.target.value) as DayOfWeekNumber)}
                  className="w-full h-10 mt-1 px-2.5 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 dark:text-white font-semibold text-sm sm:text-xs"
                >
                  {DAYS_OF_WEEK.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Program Count (Pax)</label>
                <NumericInput
                  value={count}
                  onChange={setCount}
                  min={1}
                  placeholder="25"
                  className="w-full h-10 mt-1 px-3 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 dark:text-white font-bold text-sm sm:text-xs"
                />
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Meal Timing
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                {MEAL_SLOT_OPTIONS.map((slot) => (
                  <button
                    key={slot.value}
                    type="button"
                    onClick={() => setMealSlot(slot.value)}
                    className={`py-2 rounded-lg font-bold transition ${
                      mealSlot === slot.value
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
                    }`}
                  >
                    {slot.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Program Category
              </label>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                {(['General', 'Special'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`py-2 rounded-lg font-bold transition ${
                      category === cat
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
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                {category === 'Special'
                  ? 'Special programs only allow Special category menus & patterns on that meal.'
                  : 'General programs rotate through all menus & patterns except Special category.'}
              </p>
            </div>

            <label className="flex items-center space-x-2.5 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 rounded text-orange-500"
              />
              <span className="font-bold text-slate-700 dark:text-slate-300">
                Program Active (Included in meal rotation &amp; count)
              </span>
            </label>
          </div>
        </ModalShell>
      )}
    </div>
  );
};
