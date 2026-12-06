import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command';

/**
 * A dropdown with a type-to-filter box. options: [{ value, label }].
 */
export function SearchableSelect({ value, onValueChange, options, placeholder = 'Select…', searchPlaceholder = 'Search…', emptyText = 'No matches found.', ariaLabel, className = '', disabled = false, id }) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          role="combobox"
          disabled={disabled}
          aria-expanded={open}
          aria-label={ariaLabel || placeholder}
          className={`submission-detail-select-trigger searchable-select-trigger ${className}`}
        >
          <span className={selected ? '' : 'is-placeholder'}>{selected ? selected.label : placeholder}</span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="searchable-select-content" align="start" sideOffset={6}>
        <Command>
          <CommandInput placeholder={searchPlaceholder} aria-label={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            {options.map((option) => (
              <CommandItem
                key={option.value}
                value={option.label}
                onSelect={() => { onValueChange(option.value); setOpen(false); }}
              >
                <span>{option.label}</span>
                {option.value === value && <Check size={14} aria-hidden="true" />}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
