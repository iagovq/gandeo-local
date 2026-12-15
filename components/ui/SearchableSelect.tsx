'use client';

import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import type {
  CSSProperties,
  InputHTMLAttributes,
  KeyboardEvent,
  ReactElement,
  ReactNode,
} from 'react';
import { Check, ChevronDown } from 'lucide-react';

import { filterSearchableOptions, type SearchableOption } from '@/lib/ui/searchable-options';
import {
  resolveSearchableSelectMenuPosition,
  type SearchableSelectMenuPosition,
} from '@/lib/ui/searchable-select-position';

type OptionProps = {
  value?: string | number;
  label?: string;
  disabled?: boolean;
  children?: ReactNode;
};

type SearchableSelectProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'children' | 'defaultValue' | 'name' | 'onChange' | 'type' | 'value'
> & {
  children: ReactNode;
  name?: string;
  defaultValue?: string | number | null;
  value?: string | number | null;
  onValueChange?: (value: string) => void;
  allowCustomValue?: boolean;
  menuPlacement?: 'auto' | 'bottom' | 'top';
  selectedFirst?: boolean;
  preserveRoundedCorners?: boolean;
  wrapOptions?: boolean;
};

function textFromNode(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textFromNode).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) return textFromNode(node.props.children);
  return '';
}

function optionFromElement(element: ReactElement<OptionProps>): SearchableOption {
  const value = element.props.value === undefined ? textFromNode(element.props.children) : String(element.props.value);
  const label = element.props.label ?? textFromNode(element.props.children);
  return { value, label, disabled: element.props.disabled };
}

function readOptions(children: ReactNode): SearchableOption[] {
  const options: SearchableOption[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement<OptionProps>(child)) return;
    if (child.type === 'option') {
      options.push(optionFromElement(child));
      return;
    }
    if (child.type === 'optgroup') {
      Children.forEach(child.props.children, (groupChild) => {
        if (isValidElement<OptionProps>(groupChild) && groupChild.type === 'option') {
          options.push(optionFromElement(groupChild));
        }
      });
    }
  });
  return options;
}

export function SearchableSelect({
  children,
  name,
  defaultValue,
  value,
  onValueChange,
  allowCustomValue = false,
  menuPlacement = 'auto',
  selectedFirst = false,
  preserveRoundedCorners = false,
  wrapOptions = false,
  className = '',
  required = false,
  disabled = false,
  readOnly = false,
  id,
  placeholder,
  ...inputProps
}: SearchableSelectProps) {
  const options = useMemo(() => readOptions(children), [children]);
  const menuId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const isControlled = value !== undefined;
  const initialValue = defaultValue === null || defaultValue === undefined ? '' : String(defaultValue);
  const [internalValue, setInternalValue] = useState(initialValue);
  const selectedValue = isControlled ? String(value ?? '') : internalValue;
  const selectedOption = options.find((option) => option.value === selectedValue);
  const committedLabel = selectedValue === '' ? '' : selectedOption?.label ?? selectedValue;
  const [query, setQuery] = useState(committedLabel);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [menuPosition, setMenuPosition] = useState<SearchableSelectMenuPosition | null>(null);
  const filteredOptions = useMemo(() => filterSearchableOptions(options, query), [options, query]);
  const visibleOptions = useMemo(() => {
    if (!selectedFirst) return filteredOptions;
    const selected = filteredOptions.find((option) => option.value === selectedValue);
    if (!selected) return filteredOptions;
    return [selected, ...filteredOptions.filter((option) => option.value !== selectedValue)];
  }, [filteredOptions, selectedFirst, selectedValue]);
  const firstEmptyOption = options.find((option) => option.value === '');
  const inputPlaceholder = placeholder ?? firstEmptyOption?.label ?? '';

  useEffect(() => {
    function closeOnOutsidePointer(event: MouseEvent) {
      const target = event.target as Node;
      if (!wrapperRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    }

    document.addEventListener('mousedown', closeOnOutsidePointer);
    return () => document.removeEventListener('mousedown', closeOnOutsidePointer);
  }, []);

  useEffect(() => {
    if (!open) return;

    function updateMenuPosition() {
      const anchor = inputRef.current;
      if (!anchor) return;

      const rect = anchor.getBoundingClientRect();
      setMenuPosition(resolveSearchableSelectMenuPosition({
        anchor: {
          top: rect.top,
          bottom: rect.bottom,
          left: rect.left,
          width: rect.width,
        },
        viewport: {
          width: window.innerWidth,
          height: window.innerHeight,
        },
        menuPlacement,
      }));
    }

    updateMenuPosition();
    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', updateMenuPosition, true);
    return () => {
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', updateMenuPosition, true);
    };
  }, [open, menuPlacement]);

  function updateValue(nextValue: string) {
    if (!isControlled) setInternalValue(nextValue);
    onValueChange?.(nextValue);
  }

  function openList(nextQuery = open ? query : '') {
    if (disabled) return;
    if (!open) {
      setQuery('');
      setMenuPosition(null);
    }
    const nextOptions = filterSearchableOptions(options, nextQuery);
    const visibleOptions = selectedFirst
      ? (() => {
          const selected = nextOptions.find((option) => option.value === selectedValue);
          return selected ? [selected, ...nextOptions.filter((option) => option.value !== selectedValue)] : nextOptions;
        })()
      : nextOptions;
    setOpen(true);
    const selectedIndex = visibleOptions.findIndex((option) => option.value === selectedValue);
    const firstEnabledIndex = visibleOptions.findIndex((option) => !option.disabled);
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : firstEnabledIndex >= 0 ? firstEnabledIndex : null);
  }

  function handleFocus() {
    if (!open) {
      setQuery('');
      openList('');
    } else {
      openList();
    }
    window.requestAnimationFrame(() => inputRef.current?.select());
  }

  function handleQueryChange(nextQuery: string) {
    setQuery(nextQuery);
    if (allowCustomValue) updateValue(nextQuery);
    setOpen(true);
    const nextOptions = filterSearchableOptions(options, nextQuery);
    const visibleNextOptions = selectedFirst
      ? (() => {
          const selected = nextOptions.find((option) => option.value === selectedValue);
          return selected ? [selected, ...nextOptions.filter((option) => option.value !== selectedValue)] : nextOptions;
        })()
      : nextOptions;
    const firstEnabledIndex = visibleNextOptions.findIndex((option) => !option.disabled);
    setActiveIndex(firstEnabledIndex >= 0 ? firstEnabledIndex : null);
  }

  function chooseOption(option: SearchableOption) {
    if (option.disabled) return;
    updateValue(option.value);
    setQuery(option.label);
    setOpen(false);
    setActiveIndex(null);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) openList();
      else setActiveIndex((current) => {
        const next = current === null ? 0 : current + 1;
        return Math.min(next, visibleOptions.length - 1);
      });
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) openList();
      else setActiveIndex((current) => Math.max(0, (current ?? visibleOptions.length) - 1));
      return;
    }
    if (event.key === 'Enter' && open && activeIndex !== null) {
      event.preventDefault();
      const option = visibleOptions[activeIndex];
      if (option) chooseOption(option);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      setQuery(committedLabel);
      setOpen(false);
      setActiveIndex(null);
      return;
    }
    if (event.key === 'Tab') setOpen(false);
  }

  const menuStyle: CSSProperties | undefined = menuPosition
    ? {
        top: menuPosition.top ?? 'auto',
        bottom: menuPosition.bottom ?? 'auto',
        left: menuPosition.left,
        width: menuPosition.width,
        maxHeight: menuPosition.maxHeight,
      }
    : undefined;

  const attachedInputClass = open && menuPosition && !preserveRoundedCorners
    ? menuPosition.placement === 'bottom' ? 'rounded-b-none' : 'rounded-t-none'
    : '';
  const attachedMenuClass = preserveRoundedCorners
    ? ''
    : menuPosition?.placement === 'bottom' ? 'rounded-t-none' : 'rounded-b-none';

  const menu = open && menuPosition && typeof document !== 'undefined'
    ? createPortal(
        <div
          ref={menuRef}
          id={menuId}
          role="listbox"
          data-searchable-select-menu="true"
          data-menu-placement={menuPosition.placement}
          data-motion-placement={menuPosition.placement}
          style={menuStyle}
          className={`gandeo-motion-menu fixed z-[300] min-w-0 overflow-y-auto rounded-2xl border border-border bg-card p-1 shadow-2xl ${attachedMenuClass}`}
        >
          {visibleOptions.map((option, index) => (
            <div
              key={`${option.value}-${index}`}
              id={`${menuId}-option-${index}`}
              role="option"
              aria-selected={option.value === selectedValue}
              aria-disabled={option.disabled || undefined}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => chooseOption(option)}
              className={`flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm text-foreground ${index === activeIndex ? 'bg-primary/10' : 'hover:bg-muted'} ${selectedFirst && option.value === selectedValue ? 'font-semibold' : ''} ${option.disabled ? 'cursor-not-allowed opacity-50' : ''}`}
            >
              <span className={wrapOptions ? 'min-w-0 break-words' : 'min-w-0 truncate'}>{option.label}</span>
              {selectedFirst && option.value === selectedValue ? <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> : null}
            </div>
          ))}
          {visibleOptions.length === 0 ? <div className="px-3 py-2 text-sm text-muted-foreground">—</div> : null}
        </div>,
        document.body,
      )
    : null;

  return (
    <div
      ref={wrapperRef}
      className="relative min-w-0 w-full"
      onClick={() => {
        if (readOnly && !disabled && !open) {
          inputRef.current?.focus();
        }
      }}
    >
      <input
        {...inputProps}
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-controls={menuId}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-activedescendant={open && activeIndex !== null ? `${menuId}-option-${activeIndex}` : undefined}
        autoComplete="off"
        disabled={disabled}
        readOnly={readOnly}
        required={required}
        value={open ? query : committedLabel}
        placeholder={inputPlaceholder}
        onPointerDown={() => {
          // Keep the native pointerdown path immediate on touch devices.
          if (!open && !disabled) openList('');
        }}
        onFocus={handleFocus}
        onChange={(event) => handleQueryChange(event.target.value)}
        onKeyDown={handleKeyDown}
        className={`w-full ${className} pr-10 ${attachedInputClass}`}
      />
      {name ? <input type="hidden" name={name} value={selectedValue} readOnly /> : null}
      <ChevronDown
        aria-hidden="true"
        className="gandeo-motion-chevron pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        strokeWidth={2}
      />
      {menu}
    </div>
  );
}
