import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';

/**
 * Category picker you can type into to filter the list.
 *
 * Props:
 * - categories: [{ id, name, color }]
 * - value / onChange(id): selected category id ('' = none)
 * - placeholder: text shown when nothing is selected
 * - emptyOptionLabel: if set, adds a first option with value '' (e.g. "All Categories")
 * - onCreate(name): if set, offers "Add "<typed text>"" when no category matches exactly;
 *   must return the created category ({ id, ... }) or null
 * - renderSuffix(category): optional extra text after a category name
 */
export default function CategoryCombobox({
  categories = [],
  value = '',
  onChange,
  placeholder = 'Select category...',
  emptyOptionLabel = null,
  onCreate = null,
  renderSuffix = null,
  disabled = false,
  id,
  className = 'form-control',
  style,
  dataTour
}) {
  const generatedId = useId();
  const inputId = id || `category-combobox-${generatedId}`;
  const listId = `${inputId}-list`;
  const inputRef = useRef(null);
  const containerRef = useRef(null);

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleOutsidePointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [isOpen]);

  const selected = categories.find((c) => c.id === value) || null;
  const selectedLabel = selected ? selected.name : emptyOptionLabel && !value ? emptyOptionLabel : '';

  const trimmed = query.trim();
  const options = useMemo(() => {
    const q = trimmed.toLowerCase();
    const matches = categories.filter((c) => !q || (c.name || '').toLowerCase().includes(q));
    const list = [];
    if (emptyOptionLabel && !q) list.push({ kind: 'empty', id: '', name: emptyOptionLabel });
    matches.forEach((c) => list.push({ kind: 'category', ...c }));
    const exact = categories.some((c) => (c.name || '').trim().toLowerCase() === q);
    if (onCreate && q && !exact) list.push({ kind: 'create', id: '__create__', name: trimmed });
    return list;
  }, [categories, trimmed, emptyOptionLabel, onCreate]);

  const open = () => {
    if (disabled) return;
    setQuery('');
    setHighlight(Math.max(0, options.findIndex((o) => o.id === value)));
    setIsOpen(true);
  };

  const close = () => {
    setIsOpen(false);
    setQuery('');
  };

  const choose = (option) => {
    if (!option) return;
    if (option.kind === 'create') {
      const created = onCreate ? onCreate(option.name) : null;
      if (created?.id) onChange?.(created.id);
    } else {
      onChange?.(option.id);
    }
    close();
    inputRef.current?.blur();
  };

  const handleKeyDown = (e) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      e.preventDefault();
      open();
      return;
    }
    if (!isOpen) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlight((h) => Math.min(options.length - 1, h + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight((h) => Math.max(0, h - 1));
    } else if (e.key === 'Enter') {
      // Keep Enter from submitting the surrounding form while choosing
      e.preventDefault();
      choose(options[highlight]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };

  const activeOption = isOpen ? options[highlight] : null;

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%', maxWidth: '100%', minWidth: 0 }}>
      <input
        ref={inputRef}
        id={inputId}
        type="text"
        role="combobox"
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeOption ? `${listId}-${highlight}` : undefined}
        autoComplete="off"
        data-tour={dataTour}
        className={className}
        style={{ paddingRight: '2.2rem', ...style }}
        disabled={disabled}
        placeholder={isOpen ? selectedLabel || 'Type to search...' : placeholder}
        value={isOpen ? query : selectedLabel}
        onFocus={open}
        onClick={() => { if (!isOpen) open(); }}
        onChange={(e) => {
          setQuery(e.target.value);
          setHighlight(0);
          if (!isOpen) setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
      />
      <ChevronDown
        size={16}
        aria-hidden="true"
        style={{
          position: 'absolute',
          right: '0.75rem',
          top: '50%',
          transform: `translateY(-50%) rotate(${isOpen ? 180 : 0}deg)`,
          transition: 'transform 0.15s ease',
          color: 'var(--text-muted)',
          pointerEvents: 'none'
        }}
      />

      {isOpen && (
        <ul
          id={listId}
          role="listbox"
          // Prevent the input from blurring before a click registers
          onMouseDown={(e) => e.preventDefault()}
          style={{
            position: 'absolute',
            zIndex: 50,
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            maxHeight: '220px',
            overflowY: 'auto',
            margin: 0,
            padding: '0.3rem',
            listStyle: 'none',
            background: 'var(--surface-solid, var(--bg-card))',
            border: '1px solid var(--border-light)',
            borderRadius: 'var(--radius-md, 10px)',
            boxShadow: 'var(--shadow-modal)'
          }}
        >
          {options.length === 0 ? (
            <li style={{ padding: '0.55rem 0.7rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              No matching category
            </li>
          ) : (
            options.map((opt, idx) => {
              const isActive = idx === highlight;
              const isSelected = opt.kind !== 'create' && opt.id === value;
              return (
                <li
                  key={`${opt.kind}-${opt.id}`}
                  id={`${listId}-${idx}`}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlight(idx)}
                  onClick={() => choose(opt)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.55rem',
                    padding: '0.55rem 0.7rem',
                    minHeight: '40px',
                    borderRadius: 'var(--radius-sm, 6px)',
                    cursor: 'pointer',
                    fontSize: '0.88rem',
                    fontWeight: isSelected ? 700 : 500,
                    color: opt.kind === 'create' ? 'var(--primary)' : 'var(--text-main)',
                    background: isActive ? 'var(--bg-card-subtle)' : 'transparent'
                  }}
                >
                  {opt.kind === 'create' ? (
                    <>
                      <Plus size={15} aria-hidden="true" />
                      <span>Add &ldquo;{opt.name}&rdquo; as new category</span>
                    </>
                  ) : (
                    <>
                      {opt.kind === 'category' && (
                        <span
                          aria-hidden="true"
                          style={{ width: '10px', height: '10px', borderRadius: '50%', flexShrink: 0, background: opt.color || 'var(--text-muted)' }}
                        />
                      )}
                      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {opt.name}
                        {opt.kind === 'category' && renderSuffix ? renderSuffix(opt) : null}
                      </span>
                    </>
                  )}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
