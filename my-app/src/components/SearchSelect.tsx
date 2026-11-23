import { useMemo, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
export type SearchOption = {
  value: string | number;
  label: string;
  description?: string;
};
export function SearchSelect({
  name,
  value,
  onChange,
  options,
  placeholder = "Select",
  searchPlaceholder = "Type to search…",
  required = false,
}: {
  name?: string;
  value?: string | number;
  onChange?: (value: string) => void;
  options: SearchOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  required?: boolean;
}) {
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState("");
  const selected = options.find((x) => String(x.value) === String(value ?? ""));
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return q
      ? options.filter((x) =>
          `${x.label} ${x.description || ""}`.toLocaleLowerCase().includes(q),
        )
      : options;
  }, [options, query]);
  return (
    <div className="search-select">
      {name && (
        <input
          type="hidden"
          name={name}
          value={value ?? ""}
          required={required}
        />
      )}
      <button
        type="button"
        className="search-select-trigger"
        onClick={() => setOpen((x) => !x)}
      >
        <span>
          {selected?.label || placeholder}
          {selected?.description && <small>{selected.description}</small>}
        </span>
        <ChevronDown />
      </button>
      {open && (
        <div className="search-select-menu">
          <label>
            <Search />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
            />
          </label>
          <div>
            {filtered.map((option) => (
              <button
                type="button"
                key={option.value}
                className={
                  String(option.value) === String(value) ? "selected" : ""
                }
                onClick={() => {
                  onChange?.(String(option.value));
                  setOpen(false);
                  setQuery("");
                }}
              >
                <span>
                  {option.label}
                  <small>{option.description}</small>
                </span>
                {String(option.value) === String(value) && <Check />}
              </button>
            ))}
            {!filtered.length && <p>No matching results</p>}
          </div>
        </div>
      )}
    </div>
  );
}
