import React, { useMemo, useState } from 'react';
import {
  Flame,
  Layers,
  ShoppingBag,
  Package,
  Calendar,
  UserCheck,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  X,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { NavTab } from '../layout/Navbar';
import { useAuth } from '../../context/AuthContext';
import { useModalClose } from '../../hooks/useModalClose';
import { AppLogo } from './AppLogo';

const TourBrandMark: React.FC<{ className?: string }> = ({ className }) => (
  <AppLogo variant="mark" className={className} />
);

interface GuidedTourModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateTab: (tab: NavTab) => void;
  onTourTabChange?: (tab: NavTab | null) => void;
}

interface TourStep {
  id: string;
  badge: string;
  title: string;
  description: string;
  tips: string[];
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
  tab?: NavTab;
}

export const GuidedTourModal: React.FC<GuidedTourModalProps> = ({
  isOpen,
  onClose,
  onNavigateTab,
  onTourTabChange,
}) => {
  const { currentUser, currentCenter, isAdmin, isSAdmin } = useAuth();
  const [stepIndex, setStepIndex] = useState(0);

  useModalClose(isOpen, onClose);

  const steps: TourStep[] = useMemo(() => {
    const base: TourStep[] = [
      {
        id: 'welcome',
        badge: 'Welcome',
        title: `Hare Krishna, ${currentUser.name || 'Devotee'}!`,
        description: `Welcome to ${currentCenter?.name || 'Ponda Kitchen ERP'}. This quick 1-minute tour walks you through planning Prasadam menus, managing recipes, tracking stock, and viewing Vaishnava fasting dates.`,
        tips: [
          'Everything is scoped to your assigned Kitchen Center.',
          'You can replay this tour anytime using the "?" button in the top bar.',
        ],
        icon: TourBrandMark,
        accentClass: 'from-orange-500 to-amber-500',
        tab: 'menu_planner',
      },
      {
        id: 'menu_planner',
        badge: 'Step 1 • Planning',
        title: '15-Day Menu Planner (Stock-First & Variety)',
        description:
          'Plan up to 6 non-overlapping 15-day cycles (3 months ahead). Auto-Fill 2 Weeks resets default headcounts (15/10/15/10/30) and prioritizes existing & Use-First stock without dish repeats or Ekadashi violations.',
        tips: [
          'Use "Schedule Patterns" to bulk-apply Light, Medium, or Heavy patterns across selected days and meals.',
          'Use "Add Menus" for individual picks ranked by In-Stock % and Freshness, then click "Update" to save and notify admins.',
        ],
        icon: Flame,
        accentClass: 'from-orange-500 to-rose-500',
        tab: 'menu_planner',
      },
      {
        id: 'recipes_patterns',
        badge: 'Step 2 • Menus',
        title: 'Menu Patterns',
        description:
          'Create, edit, or delete Vaishnava menus with General/Special categories and Base Yield in per person, piece, litre, or kg, and bundle them into Light/Medium/Heavy Patterns.',
        tips: [
          'Ingredients are grouped by Grocery, Vegetables, Fruits & Dairy, with searchable ISKCON & Sattvic brand options.',
          'For litre, kg, or piece menus, enter People Fed to auto-calculate exact per-person portions.',
        ],
        icon: Layers,
        accentClass: 'from-amber-500 to-orange-500',
        tab: 'recipes_patterns',
      },
      {
        id: 'programs',
        badge: 'Step 3 • Programs',
        title: 'Weekly Programs',
        description:
          'Schedule recurring weekly programs for Breakfast, Lunch, or Dinner with co-ordinator details, attendee counts, and General or Special categories.',
        tips: [
          'Special programs use only Special category menus & patterns for that meal.',
          'General meal and Program meal share the same rotating menu and combine headcounts automatically.',
        ],
        icon: Calendar,
        accentClass: 'from-purple-500 to-indigo-500',
        tab: 'programs',
      },
      {
        id: 'daywise_shopping',
        badge: 'Step 4 • Procurement',
        title: 'Day-wise & Shopping List',
        description:
          'Calculates exact daily ingredient requirements, per-plate costs, and net quantities to buy after deducting your current stock—with meal-wise & day-wise confirmation before deducting inventory.',
        tips: [
          'Confirm individual meals or full days with actual quantities to deduct stock (with Revert support if needed).',
          'Export a clean Purchase Order (CSV) from the Shopping List tab with one click.',
        ],
        icon: ShoppingBag,
        accentClass: 'from-emerald-500 to-teal-500',
        tab: 'daywise_shopping',
      },
      {
        id: 'stock',
        badge: 'Step 5 • Inventory',
        title: 'Stock & Price Adjuster',
        description:
          'Monitor inventory value, search & pick ISKCON/Sattvic brands, flag surplus items as "Use First", and adjust stock, category, brand, or Moving Weighted Average prices inline.',
        tips: [
          'Click "Use First" on any grocery item row to prioritize consuming it first in 15-day menu suggestions.',
          'Click "Adjust" to update stock, price, Category, or Brand inline, or "Purchase" to preview weighted averages.',
        ],
        icon: Package,
        accentClass: 'from-teal-500 to-cyan-500',
        tab: 'stock',
      },
      {
        id: 'vaishnava_calendar',
        badge: 'Step 6 • Calendar',
        title: 'Vaishnava Calendar',
        description:
          'View Ekadashi dates, Parana break-fast windows, and Vaishnava Acharya appearance/disappearance days powered by the GCAL engine.',
        tips: [
          'Ekadashi days automatically enforce Ekadashi-only Prasadam in the Menu Planner.',
        ],
        icon: Calendar,
        accentClass: 'from-purple-500 to-indigo-500',
        tab: 'vaishnava_calendar',
      },
    ];

    if (isAdmin && !isSAdmin) {
      base.push({
        id: 'admin',
        badge: 'Admin Tools',
        title: 'Center Cost Analytics & Devotees',
        description:
          'Approve newly registered devotees for your center, inspect monthly and previous-day kitchen costs, export cost ledgers, or request new centers.',
        tips: [
          'Review Pending Devotee Approvals at the top before devotees can create plans.',
          'Use "Yesterday", "Last 7 Days", or "Pick Date" filters to audit past costs.',
        ],
        icon: UserCheck,
        accentClass: 'from-indigo-500 to-purple-500',
        tab: 'admin_users',
      });
    } else if (isSAdmin) {
      base.push({
        id: 'sadmin',
        badge: 'Super Admin HQ',
        title: 'Center-Wise Analytics & Governance',
        description:
          'Compare 15-day menu costs and stock valuations across all ISKCON centers, approve pending center requests, and switch centers anytime.',
        tips: [
          'Use the Center switcher in the top bar to inspect any center directly.',
        ],
        icon: ShieldCheck,
        accentClass: 'from-purple-600 to-indigo-600',
        tab: 'sadmin_dashboard',
      });
    }

    return base;
  }, [currentUser.name, currentCenter?.name, isAdmin, isSAdmin]);

  if (!isOpen) return null;

  const currentStep = steps[stepIndex] || steps[0];
  const Icon = currentStep.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;

  const goToStep = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(steps.length - 1, nextIdx));
    setStepIndex(clamped);
    const targetTab = steps[clamped]?.tab || null;
    if (targetTab) {
      onNavigateTab(targetTab);
    }
    onTourTabChange?.(targetTab);
  };

  const handleClose = () => {
    onTourTabChange?.(null);
    onClose();
  };

  const handleFinish = () => {
    setStepIndex(0);
    onTourTabChange?.(null);
    onNavigateTab('menu_planner');
    onClose();
  };

  return (
    <div className="fixed bottom-20 desk:bottom-4 right-3 left-3 sm:left-auto sm:w-[400px] z-50 animate-fade-in pointer-events-auto">
      <div className="relative w-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-3xl shadow-[0_20px_50px_rgba(15,23,42,0.28)] border-x border-slate-200/90 dark:border-slate-700/90 border-t-2 border-t-orange-500 border-b-2 border-b-indigo-500/60 p-5 space-y-3.5">
        <button
          type="button"
          onClick={handleClose}
          className="absolute top-3.5 right-3.5 p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          aria-label="Close guided tour"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="flex items-start space-x-3 pr-6">
          <div
            className={`p-2.5 rounded-2xl bg-gradient-to-tr ${currentStep.accentClass} text-white shadow-lg flex-shrink-0`}
          >
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <span className="inline-flex items-center space-x-1 text-[10px] font-black uppercase tracking-wider text-orange-600 dark:text-orange-400">
              <Sparkles className="w-3 h-3" />
              <span>{currentStep.badge}</span>
            </span>
            <h2 className="text-base font-black text-slate-900 dark:text-white leading-tight mt-0.5">
              {currentStep.title}
            </h2>
          </div>
        </div>

        {/* Description */}
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {currentStep.description}
        </p>

        {/* Key Tips */}
        <div className="bg-slate-50/90 dark:bg-slate-800/70 rounded-2xl p-3 border-l-4 border-l-orange-500 space-y-1.5">
          {currentStep.tips.map((tip, i) => (
            <div key={i} className="flex items-start space-x-2 text-[11px] text-slate-700 dark:text-slate-200">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0 mt-0.5" />
              <span>{tip}</span>
            </div>
          ))}
        </div>

        {/* Progress Dots */}
        <div className="flex items-center justify-between pt-0.5">
          <div className="flex items-center space-x-1.5">
            {steps.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => goToStep(idx)}
                className={`h-2 rounded-full transition-all ${
                  idx === stepIndex
                    ? 'w-5 bg-orange-500'
                    : 'w-2 bg-slate-300 dark:bg-slate-700 hover:bg-orange-300'
                }`}
                aria-label={`Go to step ${idx + 1}`}
              />
            ))}
          </div>
          <span className="text-[11px] font-bold text-slate-400">
            Step {stepIndex + 1} of {steps.length}
          </span>
        </div>

        {/* Navigation Buttons */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={handleClose}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 px-2 py-1.5"
          >
            Skip Tour
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => goToStep(stepIndex - 1)}
                className="modern-btn-secondary"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                onClick={handleFinish}
                className="modern-btn-primary bg-gradient-to-b from-emerald-500 to-emerald-600 border-emerald-600/80 text-white"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Get Started</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goToStep(stepIndex + 1)}
                className="modern-btn-primary bg-gradient-to-b from-orange-500 to-orange-600 text-white"
              >
                <span>Next</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
