import React, { useEffect, useState } from 'react';
import { sanitizeNumericString } from '../../utils/numberInput';

export interface NumericInputProps {
  value: number;
  onChange: (value: number) => void;
  allowDecimal?: boolean;
  min?: number;
  max?: number;
  blankWhenZero?: boolean;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
  title?: string;
  'aria-label'?: string;
}

/**
 * Controlled numeric text input free of `<input type="number">` pre-0 quirks:
 * - Never leaves a stray leading `0` when typing (e.g. `05` -> `5`, `00.5` -> `0.5`).
 * - Allows temporarily clearing the field or typing `0.` / `0.5` smoothly while focused.
 * - Normalizes cleanly on blur.
 */
export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onChange,
  allowDecimal = false,
  min = 0,
  max,
  blankWhenZero = true,
  placeholder = '0',
  disabled = false,
  className = '',
  id,
  title,
  'aria-label': ariaLabel,
}) => {
  const formatPropValue = (num: number): string => {
    if (!Number.isFinite(num)) return '';
    if (num === 0 && blankWhenZero) return '';
    return String(num);
  };

  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState<string>(() => formatPropValue(value));

  useEffect(() => {
    if (!isFocused) {
      setDraft(formatPropValue(value));
    }
  }, [value, isFocused, blankWhenZero]);

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(true);
    const initial = value === 0 && blankWhenZero ? '' : String(value);
    setDraft(initial);
    const input = e.currentTarget;
    window.requestAnimationFrame(() => {
      try {
        input.select();
      } catch {
        // Ignore selection errors on unsupported elements
      }
    });
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value;

    // Keep only digits (and at most one decimal dot when allowDecimal is enabled)
    if (allowDecimal) {
      raw = raw.replace(/[^\d.]/g, '');
      const firstDot = raw.indexOf('.');
      if (firstDot !== -1) {
        raw = raw.slice(0, firstDot + 1) + raw.slice(firstDot + 1).replace(/\./g, '');
      }
      if (raw.startsWith('.')) {
        raw = `0${raw}`;
      }
    } else {
      raw = raw.replace(/\D/g, '');
    }

    const clean = sanitizeNumericString(raw);
    setDraft(clean);

    if (clean === '' || clean === '.') {
      onChange(0);
      return;
    }

    let parsed = allowDecimal ? parseFloat(clean) : parseInt(clean, 10);
    if (!Number.isFinite(parsed)) parsed = 0;
    if (typeof min === 'number' && parsed < min) parsed = min;
    if (typeof max === 'number' && parsed > max) parsed = max;
    onChange(parsed);
  };

  const handleBlur = () => {
    setIsFocused(false);
    let finalNum = Number.isFinite(value) ? value : 0;
    if (typeof min === 'number' && finalNum < min) finalNum = min;
    if (typeof max === 'number' && finalNum > max) finalNum = max;
    if (finalNum !== value) {
      onChange(finalNum);
    }
    setDraft(formatPropValue(finalNum));
  };

  return (
    <input
      id={id}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      pattern={allowDecimal ? '[0-9]*[.]?[0-9]*' : '[0-9]*'}
      placeholder={placeholder}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      value={isFocused ? draft : formatPropValue(value)}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      className={className}
    />
  );
};
