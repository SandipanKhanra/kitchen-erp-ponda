import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Check, ChevronDown, Search, Plus } from 'lucide-react';
import { IngredientStockItem, StockCategory } from '../../types/stock';
import { getFilteredBrandGroups } from '../../utils/sattvicBrands';

interface BrandSelectorInputProps {
  value: string;
  onChange: (brand: string) => void;
  category?: StockCategory;
  stockItems?: IngredientStockItem[];
  placeholder?: string;
  className?: string;
  compact?: boolean;
  'aria-label'?: string;
}

/**
 * Searchable brand selector with curated ISKCON / Sattvic brands + free-type custom brand support.
 */
export const BrandSelectorInput: React.FC<BrandSelectorInputProps> = ({
  value,
  onChange,
  category,
  stockItems = [],
  placeholder = 'Search or type brand (e.g. Gowardhan, Tata Sampann)...',
  className = '',
  compact = false,
  'aria-label': ariaLabel = 'Brand',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setSearchTerm('');
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  const effectiveQuery = isOpen && searchTerm !== '' ? searchTerm : value;
  const groups = useMemo(
    () =>
      getFilteredBrandGroups({
        query: searchTerm,
        category,
        stockItems,
      }),
    [searchTerm, category, stockItems]
  );

  const exactMatchExists = useMemo(() => {
    const normalized = (effectiveQuery || '').trim().toLowerCase();
    if (!normalized) return true;
    return groups.some((g) => g.brands.some((b) => b.toLowerCase() === normalized));
  }, [groups, effectiveQuery]);

  const handleSelect = (brandName: string) => {
    onChange(brandName);
    setSearchTerm('');
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
        <input
          type="text"
          value={value}
          aria-label={ariaLabel}
          placeholder={placeholder}
          onFocus={() => {
            setIsOpen(true);
            setSearchTerm('');
          }}
          onChange={(e) => {
            const next = e.target.value;
            onChange(next);
            setSearchTerm(next);
            if (!isOpen) setIsOpen(true);
          }}
          className={`w-full pl-8 pr-7 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-900 dark:text-white ${
            compact ? 'h-9 text-xs' : 'p-2.5 text-xs'
          } ${className}`}
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => {
            setIsOpen((prev) => !prev);
            setSearchTerm('');
          }}
          aria-label="Toggle brand list"
          className="absolute right-2 p-0.5 text-slate-400 hover:text-orange-500 transition"
        >
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {isOpen && (
        <div className="absolute left-0 right-0 mt-1 z-50 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl max-h-56 overflow-y-auto p-1.5 space-y-1 text-xs animate-fade-in">
          {groups.map((group) => (
            <div key={group.label}>
              <div className="px-2 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {group.label}
              </div>
              {group.brands.map((brandName) => {
                const isSelected = value.trim().toLowerCase() === brandName.toLowerCase();
                return (
                  <button
                    key={`${group.label}-${brandName}`}
                    type="button"
                    onClick={() => handleSelect(brandName)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 transition ${
                      isSelected
                        ? 'bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 font-bold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="truncate">{brandName}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-orange-500 flex-shrink-0" />}
                  </button>
                );
              })}
            </div>
          ))}

          {value.trim() && !exactMatchExists && (
            <button
              type="button"
              onClick={() => handleSelect(value.trim())}
              className="w-full text-left px-2.5 py-2 rounded-xl bg-orange-50/80 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 font-bold flex items-center gap-1.5 hover:bg-orange-100 dark:hover:bg-orange-950/70 transition"
            >
              <Plus className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="truncate">Use custom brand: &ldquo;{value.trim()}&rdquo;</span>
            </button>
          )}

          {groups.length === 0 && !value.trim() && (
            <div className="px-3 py-4 text-center text-slate-400 text-[11px]">
              Type to search or add a custom brand.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
