/**
 * A styled replacement for a native select.
 *
 * The browser draws a native option list itself, at the operating system's
 * mercy, so it cannot be made to match anything around it. Replacing it means
 * taking on everything it gave for free: arrow keys, Home and End, Escape,
 * closing on an outside click, and returning focus to the trigger afterwards.
 * All of that is here - a dropdown that looks right but cannot be operated from
 * the keyboard is a worse dropdown than the ugly one.
 */

import { useEffect, useId, useRef, useState } from 'react';
import { CaretDownIcon, CheckIcon } from '@phosphor-icons/react';

export interface DropdownOption<T extends string> {
  value: T;
  label: string;
  /** Optional second line, for when the label alone does not explain the choice. */
  hint?: string;
}

interface DropdownProps<T extends string> {
  /** Empty means nothing chosen yet, which is what `placeholder` is for. */
  value: T | '';
  options: ReadonlyArray<DropdownOption<T>>;
  onChange: (value: T) => void;
  /** Announced to screen readers, since the trigger shows only the current value. */
  label: string;
  /** Given only when a visible <label htmlFor> names this control, which then wins. */
  id?: string;
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
  /** Fills the width it is given, for form fields rather than toolbars. */
  block?: boolean;
}

export function Dropdown<T extends string>({
  value,
  options,
  onChange,
  label,
  id,
  placeholder,
  invalid,
  describedBy,
  block,
}: DropdownProps<T>) {
  const [open, setOpen] = useState(false);
  /** Which option the keyboard is on, which is not always the selected one. */
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, options.findIndex((option) => option.value === value))
  );

  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const listId = useId();

  const selected = options.find((option) => option.value === value) ?? null;

  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) trigger.current?.focus();
  }

  function choose(index: number) {
    const option = options[index];
    if (option) onChange(option.value);
    close();
  }

  // Opening always starts on the current choice, wherever the keyboard was left.
  useEffect(() => {
    if (open) {
      setActiveIndex(Math.max(0, options.findIndex((option) => option.value === value)));
    }
  }, [open, options, value]);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  function onKeyDown(event: React.KeyboardEvent) {
    if (!open) {
      // Down, Up and Enter all open it, the way a native select does.
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }

    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        close();
        break;
      case 'ArrowDown':
        event.preventDefault();
        setActiveIndex((current) => (current + 1) % options.length);
        break;
      case 'ArrowUp':
        event.preventDefault();
        setActiveIndex((current) => (current - 1 + options.length) % options.length);
        break;
      case 'Home':
        event.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        event.preventDefault();
        setActiveIndex(options.length - 1);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        choose(activeIndex);
        break;
      case 'Tab':
        // Tabbing away is a dismissal, but the focus is already leaving.
        close(false);
        break;
    }
  }

  return (
    <div ref={container} className="relative" onKeyDown={onKeyDown}>
      <button
        ref={trigger}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={id ? undefined : `${label}: ${selected?.label ?? placeholder ?? ''}`}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onClick={() => setOpen((current) => !current)}
        className={[
          'flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm font-medium',
          'transition-[transform,border-color,background-color] duration-150 active:scale-[0.97]',
          block ? 'w-full justify-between text-base font-normal' : '',
          invalid ? 'border-rose text-ink' : '',
          open && !invalid ? 'border-matcha bg-matcha-soft text-matcha-deep' : '',
          !open && !invalid ? 'border-line text-ink hover:border-stone/50' : '',
        ].join(' ')}
      >
        <span className={selected ? '' : 'text-stone'}>{selected?.label ?? placeholder}</span>
        <CaretDownIcon
          size={14}
          weight="bold"
          aria-hidden="true"
          className={`shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          aria-activedescendant={`${listId}-${activeIndex}`}
          tabIndex={-1}
          // Grows from the trigger rather than from nothing: 0.97 and not 0,
          // because nothing in the real world appears out of thin air.
          className={[
            'absolute left-0 z-40 mt-1 origin-top overflow-hidden rounded-xl border border-line bg-surface py-1',
            'shadow-[0_16px_40px_-12px_rgba(28,35,33,0.28)]',
            'motion-safe:animate-[dropdown-in_150ms_cubic-bezier(0.23,1,0.32,1)]',
            block ? 'w-full' : 'min-w-[13rem]',
          ].join(' ')}
        >
          {options.map((option, index) => {
            const isSelected = option.value === value;
            const isActive = index === activeIndex;
            return (
              <li
                key={option.value}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={isSelected}
                onPointerEnter={() => setActiveIndex(index)}
                onClick={() => choose(index)}
                className={[
                  'flex min-h-11 cursor-pointer items-center gap-2 px-3 text-sm',
                  isActive ? 'bg-matcha-soft' : '',
                  isSelected ? 'font-medium text-matcha-deep' : 'text-ink',
                ].join(' ')}
              >
                <CheckIcon
                  size={14}
                  weight="bold"
                  aria-hidden="true"
                  className={isSelected ? 'text-matcha' : 'invisible'}
                />
                <span className="flex flex-col">
                  {option.label}
                  {option.hint && <span className="text-xs text-stone">{option.hint}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
