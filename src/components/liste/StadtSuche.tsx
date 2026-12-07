// src/components/liste/StadtSuche.tsx
// Suchfeld mit Vorschlagsliste für Städte auf /liste.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { normalizeForSearch } from "@/lib/orte-shared";
import styles from "./OrteListe.module.css";

export interface CityOption {
  segment: string;
  name: string;
  land?: string;
  count: number;
}

interface StadtSucheProps {
  cities: CityOption[];
  selected: string;
  onSelect: (segment: string) => void;
}

export default function StadtSuche({
  cities,
  selected,
  onSelect,
}: StadtSucheProps) {
  const selectedCity = cities.find((c) => c.segment === selected);

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const inputValue = open ? query : (selectedCity?.name ?? query);

  const suggestions = useMemo(() => {
    const q = normalizeForSearch(query);
    if (!q) return cities;
    return cities.filter((c) => normalizeForSearch(c.name).includes(q));
  }, [cities, query]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!listRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const choose = useCallback(
    (segment: string) => {
      onSelect(segment);
      setQuery("");
      setOpen(false);
      setHighlight(0);
    },
    [onSelect],
  );

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setOpen(true);
        setHighlight((h) => Math.min(h + 1, suggestions.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlight((h) => Math.max(h - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const pick = suggestions[highlight];
        if (pick) choose(pick.segment);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    },
    [suggestions, highlight, choose],
  );

  return (
    <div className={styles.searchWrap} ref={wrapRef}>
      <div
        className={`${styles.suggestionsClip} ${
          open && suggestions.length > 0 ? styles.suggestionsClipOpen : ""
        }`}
      >
        <ul
          ref={listRef}
          id="stadt-suche-liste"
          className={`${styles.suggestions} ${
            open && suggestions.length > 0 ? styles.suggestionsOpen : ""
          }`}
          role="listbox"
          aria-label="Städte"
          aria-hidden={!open}
          inert={!open}
        >
          {suggestions.map((city, index) => (
            <li key={city.segment}>
              <button
                type="button"
                role="option"
                aria-selected={index === highlight}
                className={`${styles.suggestionItem} ${
                  index === highlight ? styles.suggestionItemActive : ""
                } ${city.segment === selected ? styles.suggestionItemSelected : ""}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  choose(city.segment);
                }}
                onMouseEnter={() => setHighlight(index)}
              >
                <span className={styles.suggestionName}>{city.name}</span>
                <span className={styles.suggestionMeta}>
                  {city.land ? `${city.land} · ` : ""}
                  {city.count} {city.count === 1 ? "Ort" : "Orte"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className={styles.searchBar}>
        <svg
          className={styles.searchIcon}
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.3-4.3" />
        </svg>

        <input
          type="text"
          value={inputValue}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setHighlight(0);
          }}
          onPointerDown={() => {
            if (!open) setOpen(true);
          }}
          onKeyDown={onKeyDown}
          placeholder="Stadt suchen"
          aria-label="Stadt suchen"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls="stadt-suche-liste"
          className={styles.searchInput}
          autoComplete="off"
        />

        {(selectedCity || query) && (
          <button
            type="button"
            className={styles.clearBtn}
            onClick={() => {
              setQuery("");
              setOpen(false);
              onSelect("");
            }}
            aria-label="Stadt zurücksetzen"
          >
            ✕
          </button>
        )}
      </div>
    </div>
  );
}
