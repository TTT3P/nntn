import { useId, useMemo, useState } from "react";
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
  const [query, setQuery] = useState(selected?.label ?? initialLabel);
  const [chosenLabel, setChosenLabel] = useState(selected?.label ?? "");
  const [open, setOpen] = useState(false);
  const results = useMemo(() => snapshot === null ? [] : listSelectableSpecifications(snapshot, query), [snapshot, query]);

  return <div className="ingredient-picker">
    <label htmlFor={inputId}>{label}</label>
    <input
      id={inputId}
      role="combobox"
      aria-expanded={open && !disabled}
      aria-controls={listId}
      aria-autocomplete="list"
      value={query}
      disabled={disabled}
      onFocus={() => setOpen(true)}
      onChange={(event) => { setQuery(event.target.value); setChosenLabel(""); setOpen(true); }}
    />
    {chosenLabel !== "" && <p className="ingredient-picker__selected">เลือกแล้ว: {chosenLabel}</p>}
    {open && !disabled && results.length > 0 && <ul id={listId} role="listbox">
      {results.map((item) => {
        const select = () => {
          setQuery(item.label);
          setChosenLabel(item.label);
          setOpen(false);
          onSelect({ specificationId: item.specificationId, displayLabel: item.label });
        };
        return <li
          key={item.specificationId}
          role="option"
          aria-selected={item.specificationId === value}
          tabIndex={-1}
          onClick={select}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") select();
          }}
        ><button type="button" tabIndex={-1}><strong>{item.label}</strong><span>{item.ingredientName}</span></button></li>;
      })}
    </ul>}
    {!disabled && <Link className="ingredient-picker__create" to={createHref}>เพิ่มในทะเบียนวัตถุดิบ</Link>}
  </div>;
}
