import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { listSelectableSpecifications } from "../../domain/ingredients/ingredientSpecificationCatalog";
import type { IngredientMasterSnapshot } from "../../domain/ingredients/types";

export interface IngredientSpecificationSelection {
  specificationId: string;
  displayLabel: string;
}

export function IngredientSpecificationPicker({
  snapshot,
  value,
  onSelect,
  createHref,
  disabled = false,
  label = "วัตถุดิบ",
  initialLabel = "",
}: {
  snapshot: IngredientMasterSnapshot | null;
  value: string | null;
  onSelect(selection: IngredientSpecificationSelection): void;
  createHref: string;
  disabled?: boolean;
  label?: string;
  initialLabel?: string;
}) {
  const inputId = useId();
  const listId = useId();
  const selected = useMemo(() => snapshot === null ? null : listSelectableSpecifications(snapshot, "")
    .find(({ specificationId }) => specificationId === value) ?? null, [snapshot, value]);
  const previousValue = useRef(value);
  const [optimisticSelection, setOptimisticSelection] = useState<IngredientSpecificationSelection | null>(null);
  const [searchQuery, setSearchQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const effectiveSpecificationId = optimisticSelection?.specificationId ?? value;
  const selectedLabel = optimisticSelection?.displayLabel
    ?? (value === null ? "" : selected?.label ?? initialLabel);
  const query = searchQuery ?? (selectedLabel || initialLabel);
  const results = useMemo(() => snapshot === null ? [] : listSelectableSpecifications(snapshot, query), [snapshot, query]);

  useEffect(() => {
    if (previousValue.current === value) return;
    previousValue.current = value;
    setOptimisticSelection(null);
    setSearchQuery(null);
    setOpen(false);
    setActiveIndex(-1);
  }, [value]);

  const select = (selection: IngredientSpecificationSelection) => {
    setOptimisticSelection(selection);
    setSearchQuery(null);
    setOpen(false);
    setActiveIndex(-1);
    onSelect(selection);
  };

  const closeAndRestoreSelection = () => {
    setSearchQuery(null);
    setOpen(false);
    setActiveIndex(-1);
  };

  return <div className="ingredient-picker">
    <label htmlFor={inputId}>{label}</label>
    <input
      id={inputId}
      role="combobox"
      aria-expanded={open && !disabled}
      aria-controls={listId}
      aria-autocomplete="list"
      aria-activedescendant={open && activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined}
      value={query}
      disabled={disabled}
      onFocus={() => { setOpen(true); setActiveIndex(-1); }}
      onChange={(event) => {
        setSearchQuery(event.target.value);
        setOpen(true);
        setActiveIndex(-1);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          closeAndRestoreSelection();
          return;
        }
        if (results.length === 0) return;
        if (event.key === "ArrowDown") {
          event.preventDefault();
          setOpen(true);
          setActiveIndex((current) => current < 0 ? 0 : (current + 1) % results.length);
          return;
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          setOpen(true);
          setActiveIndex((current) => current < 0 ? results.length - 1 : (current - 1 + results.length) % results.length);
          return;
        }
        if (event.key === "Enter" && open && activeIndex >= 0) {
          event.preventDefault();
          const activeResult = results[activeIndex];
          if (activeResult) select({ specificationId: activeResult.specificationId, displayLabel: activeResult.label });
        }
      }}
    />
    {selectedLabel !== "" && <p className="ingredient-picker__selected">เลือกแล้ว: {selectedLabel}</p>}
    {open && !disabled && <ul id={listId} role="listbox">
      {results.map((item, index) => {
        const selection = { specificationId: item.specificationId, displayLabel: item.label };
        return <li
          key={item.specificationId}
          id={`${listId}-option-${index}`}
          role="option"
          aria-selected={item.specificationId === effectiveSpecificationId}
          data-active={index === activeIndex}
          onMouseDown={(event) => event.preventDefault()}
          onMouseEnter={() => setActiveIndex(index)}
          onClick={() => select(selection)}
        ><strong>{item.label}</strong><span>{item.ingredientName}</span></li>;
      })}
    </ul>}
    {!disabled && <Link className="ingredient-picker__create" to={createHref}>เพิ่มในทะเบียนวัตถุดิบ</Link>}
  </div>;
}
