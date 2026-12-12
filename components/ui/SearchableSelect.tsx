'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Search, X, Plus, Check } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  subLabel?: string;
  badge?: string;
  disabled?: boolean;
}

export interface SearchableSelectProps {
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  buttonClassName?: string;
  onAddNew?: () => void;
  addNewLabel?: string;
  clearable?: boolean;
  emptyText?: string;
  id?: string;
  name?: string;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  options = [],
  value,
  onChange,
  placeholder = 'Select option...',
  searchPlaceholder = 'Type to search...',
  disabled = false,
  required = false,
  className = '',
  buttonClassName = '',
  onAddNew,
  addNewLabel = 'Add New',
  clearable = false,
  emptyText = 'No matching options found',
  id,
  name,
}) => {
  const cleanAddNewLabel = addNewLabel.replace(/^\+\s*/, '');
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Selected Option Object
  const selectedOption = useMemo(() => {
    return options.find((opt) => opt.value === value) || null;
  }, [options, value]);

  // Filtered Options
  const filteredOptions = useMemo(() => {
    if (!searchQuery.trim()) return options;
    const q = searchQuery.toLowerCase().trim();
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.subLabel && opt.subLabel.toLowerCase().includes(q)) ||
        (opt.badge && opt.badge.toLowerCase().includes(q)) ||
        opt.value.toLowerCase().includes(q)
    );
  }, [options, searchQuery]);

  // Reset highlight when filtered options change
  useEffect(() => {
    setHighlightedIndex(0);
  }, [filteredOptions.length, searchQuery]);

  // Handle outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Focus search input when dropdown opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    } else {
      setSearchQuery('');
    }
  }, [isOpen]);

  // Scroll highlighted item into view
  useEffect(() => {
    if (isOpen && listRef.current) {
      const items = listRef.current.querySelectorAll('li');
      if (items[highlightedIndex]) {
        items[highlightedIndex].scrollIntoView({ block: 'nearest' });
      }
    }
  }, [highlightedIndex, isOpen]);

  // Handle Keyboard Navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;

    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightedIndex((prev) =>
          prev < filteredOptions.length - 1 ? prev + 1 : prev
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : 0));
        break;
      case 'Enter':
        e.preventDefault();
        if (filteredOptions[highlightedIndex] && !filteredOptions[highlightedIndex].disabled) {
          onChange(filteredOptions[highlightedIndex].value);
          setIsOpen(false);
        }
        break;
      case 'Escape':
        e.preventDefault();
        setIsOpen(false);
        break;
      case 'Tab':
        setIsOpen(false);
        break;
      default:
        break;
    }
  };

  const handleSelect = (val: string) => {
    onChange(val);
    setIsOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full text-xs font-sans ${className}`}
      onKeyDown={handleKeyDown}
    >
      {/* Hidden input for HTML form validation */}
      {required && (
        <input
          tabIndex={-1}
          autoComplete="off"
          style={{ opacity: 0, position: 'absolute', height: 0, width: 0, pointerEvents: 'none' }}
          value={value}
          required={required}
          onChange={() => {}}
          name={name}
          id={id}
        />
      )}

      {/* Main Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-left transition-all ${
          isOpen
            ? 'border-[#A66A35] ring-2 ring-[#A66A35]/15 bg-[#FFFFFF]'
            : 'border-[#D4CCC0] bg-[#FFFFFF] hover:border-[#A66A35]'
        } ${
          disabled
            ? 'bg-[#F2EEE8] text-[#8A8278] cursor-not-allowed border-[#E5DFD7]'
            : 'text-[#222222] cursor-pointer'
        } ${buttonClassName}`}
      >
        <span className="truncate flex-1 pr-2">
          {selectedOption ? (
            <span className="flex items-center gap-1.5">
              <span className="font-medium text-[#222222]">{selectedOption.label}</span>
              {selectedOption.badge && (
                <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-[#F5ECE2] text-[#805025] rounded border border-[#E5DFD7]">
                  {selectedOption.badge}
                </span>
              )}
              {selectedOption.subLabel && (
                <span className="text-[11px] text-[#5C5852] truncate">
                  ({selectedOption.subLabel})
                </span>
              )}
            </span>
          ) : (
            <span className="text-[#8A8278]">{placeholder}</span>
          )}
        </span>

        <span className="flex items-center gap-1 shrink-0 text-[#8A8278]">
          {clearable && value && !disabled && (
            <span
              role="button"
              tabIndex={0}
              onClick={handleClear}
              className="p-0.5 rounded hover:bg-[#F2EEE8] hover:text-[#B91C1C] transition-colors"
              title="Clear selection"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-200 ${
              isOpen ? 'transform rotate-180 text-[#A66A35]' : 'text-[#8A8278]'
            }`}
          />
        </span>
      </button>

      {/* Dropdown Popover */}
      {isOpen && (
        <div className="absolute z-50 left-0 right-0 mt-1 bg-[#FFFFFF] border border-[#E5DFD7] rounded-xl shadow-lg overflow-hidden animate-in fade-in-50 zoom-in-95 duration-100 min-w-[200px]">
          {/* Inside Search Box */}
          <div className="p-2 border-b border-[#E5DFD7] bg-[#FAF8F5]">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-[#8A8278] absolute left-2.5 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full pl-8 pr-7 py-1.5 bg-[#FFFFFF] border border-[#D4CCC0] rounded-md text-xs text-[#222222] placeholder:text-[#8A8278] focus:outline-hidden focus:border-[#A66A35]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 p-0.5 text-[#8A8278] hover:text-[#222222]"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Inline Quick Add New Trigger (Optional) */}
          {onAddNew && (
            <div className="p-1.5 border-b border-[#E5DFD7] bg-[#FAF8F5]">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onAddNew();
                }}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-[#F5ECE2] hover:bg-[#EBDDCF] text-[#805025] font-bold text-xs border border-[#E5DFD7] transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{cleanAddNewLabel}</span>
              </button>
            </div>
          )}

          {/* Options List */}
          <ul
            ref={listRef}
            className="max-h-56 overflow-y-auto py-1 divide-y divide-[#FAF8F5]"
          >
            {filteredOptions.length === 0 ? (
              <li className="px-3 py-6 text-center text-[#5C5852] text-xs">
                {emptyText}
                {onAddNew && (
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        onAddNew();
                      }}
                      className="inline-flex items-center gap-1 text-[#A66A35] hover:underline font-semibold cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{cleanAddNewLabel}</span>
                    </button>
                  </div>
                )}
              </li>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIndex;

                return (
                  <li
                    key={opt.value}
                    onClick={() => !opt.disabled && handleSelect(opt.value)}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={`px-3 py-2 flex items-center justify-between cursor-pointer transition-colors ${
                      opt.disabled
                        ? 'opacity-50 cursor-not-allowed bg-transparent'
                        : isHighlighted
                        ? 'bg-[#FAF8F5] text-[#222222]'
                        : 'text-[#222222]'
                    } ${isSelected ? 'font-semibold bg-[#F5ECE2]/40 text-[#805025]' : ''}`}
                  >
                    <div className="flex flex-col truncate pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate">{opt.label}</span>
                        {opt.badge && (
                          <span className="px-1.5 py-0.2 text-[9px] font-mono font-bold bg-[#F2EEE8] text-[#5C5852] rounded border border-[#E5DFD7]">
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      {opt.subLabel && (
                        <span className="text-[10px] text-[#5C5852] truncate">
                          {opt.subLabel}
                        </span>
                      )}
                    </div>

                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-[#A66A35] shrink-0" />
                    )}
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
};
