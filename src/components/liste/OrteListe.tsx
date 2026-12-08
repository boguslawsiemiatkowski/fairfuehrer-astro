// src/components/liste/OrteListe.tsx
// Liste-Ansicht, so nah am Liste-Tab der App wie im Browser möglich.
// Filterzustand steht in der URL (?land=&kategorie=&stadt=&zert=) und wird
// ohne Neuladen über window.history.replaceState + popstate synchronisiert.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Category, Place } from "@/types";
import {
  LAST_LISTE_URL_KEY,
  sanitizeSavedListeUrl,
} from "@/components/BackToListeLink";
import PlaceRail, { RAIL_SCROLL_PREFIX } from "@/components/PlaceRail";
import CategoryIcon, { categoryColorFor } from "@/components/CategoryIcon";
import StadtSuche, { type CityOption } from "./StadtSuche";
import ZertFilter, { type ZertOption } from "./ZertFilter";
import { cityToSegment } from "@/lib/orte-shared";
import styles from "./OrteListe.module.css";

interface OrteListeProps {
  places: Place[];
  categories: Category[];
}

const PREFERRED_LAENDER = ["Deutschland", "Österreich", "Schweiz"] as const;
const GPS_STORAGE_KEY = "ff_liste_gps_v1";

function readSavedGps(): { lat: number; lon: number } | null {
  try {
    const raw = sessionStorage.getItem(GPS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { lat?: unknown; lon?: unknown };
    if (
      typeof parsed.lat === "number" &&
      typeof parsed.lon === "number" &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lon)
    ) {
      return { lat: parsed.lat, lon: parsed.lon };
    }
  } catch {
    // Ignorujemy brak dostępu lub uszkodzone dane w sessionStorage
  }
  return null;
}

export default function OrteListe({ places, categories }: OrteListeProps) {
  // Stan query string synchronizowany po hydracji (utrzymuje pełną cache-owalność HTML na CDN).
  const [searchString, setSearchString] = useState("");

  useEffect(() => {
    const readCurrentSearch = () => {
      const raw = window.location.search.replace(/^\?/, "");
      try {
        if (raw) {
          sessionStorage.setItem(LAST_LISTE_URL_KEY, `/liste?${raw}`);
          setSearchString(raw);
        } else {
          const saved = sanitizeSavedListeUrl(
            sessionStorage.getItem(LAST_LISTE_URL_KEY),
          );
          if (saved.startsWith("/liste?")) {
            const restoredQs = saved.slice("/liste?".length);
            window.history.replaceState(null, "", saved);
            setSearchString(restoredQs);
          } else {
            setSearchString("");
          }
        }
      } catch {
        setSearchString(raw);
      }
    };

    readCurrentSearch();

    const onPopState = () => {
      const raw = window.location.search.replace(/^\?/, "");
      setSearchString(raw);
      try {
        sessionStorage.setItem(
          LAST_LISTE_URL_KEY,
          raw ? `/liste?${raw}` : "/liste",
        );
      } catch {
        // Ignorujemy brak dostępu do sessionStorage
      }
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const searchParams = useMemo(
    () => new URLSearchParams(searchString),
    [searchString],
  );

  const landParam = searchParams.get("land") ?? "";
  const kategorieParam = searchParams.get("kategorie") ?? "";
  const stadtParam = searchParams.get("stadt") ?? "";
  const zertParam = searchParams.get("zert") ?? "";

  const [menuOpen, setMenuOpen] = useState(false);
  const [zertOpen, setZertOpen] = useState(false);
  const menuClipRef = useRef<HTMLDivElement>(null);
  const kategorieBarRef = useRef<HTMLDivElement>(null);

  const closeCategoryMenu = useCallback(() => {
    const active = document.activeElement as HTMLElement | null;
    if (active && menuClipRef.current?.contains(active)) {
      active.blur();
    }
    setMenuOpen(false);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        menuClipRef.current?.contains(target) ||
        kategorieBarRef.current?.contains(target)
      ) {
        return;
      }
      closeCategoryMenu();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCategoryMenu();
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen, closeCategoryMenu]);

  const [gps, setGps] = useState<
    | { state: "off" }
    | { state: "locating" }
    | { state: "on"; lat: number; lon: number }
    | { state: "error"; message: string }
  >({ state: "off" });

  useEffect(() => {
    const saved = readSavedGps();
    if (saved) {
      setGps({ state: "on", lat: saved.lat, lon: saved.lon });
    }
  }, []);

  const requestLocation = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setGps({ state: "error", message: "Standort wird nicht unterstützt." });
      return;
    }
    setGps({ state: "locating" });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        };
        try {
          sessionStorage.setItem(GPS_STORAGE_KEY, JSON.stringify(coords));
        } catch {
          // Ignorujemy brak dostępu do sessionStorage
        }
        setGps({
          state: "on",
          lat: coords.lat,
          lon: coords.lon,
        });
      },
      () =>
        setGps({
          state: "error",
          message: "Standort konnte nicht ermittelt werden.",
        }),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 },
    );
  }, []);

  const clearLocation = useCallback(() => {
    try {
      sessionStorage.removeItem(GPS_STORAGE_KEY);
    } catch {
      // Ignorujemy brak dostępu do sessionStorage
    }
    setGps({ state: "off" });
  }, []);

  const setParam = useCallback(
    (key: string, value: string) => {
      const next = new URLSearchParams(searchString);
      if (value) next.set(key, value);
      else next.delete(key);
      const qs = next.toString();
      const nextUrl = qs ? `/liste?${qs}` : "/liste";
      const nextStadt = next.get("stadt") ?? "";
      const nextLand = next.get("land") ?? "";
      const nextKat = next.get("kategorie") ?? "";
      const nextZert = next.get("zert") ?? "";
      const nextResetKey = `${nextStadt}|${nextLand}|${nextKat}|${nextZert}|${gps.state}`;

      try {
        sessionStorage.setItem(LAST_LISTE_URL_KEY, nextUrl);
        sessionStorage.removeItem(`${RAIL_SCROLL_PREFIX}${nextResetKey}`);
      } catch {
        // Ignorujemy brak dostępu do sessionStorage
      }

      window.history.replaceState(null, "", nextUrl);
      setSearchString(qs);
    },
    [searchString, gps.state],
  );

  const activeCategory = kategorieParam
    ? categories.find((c) => cityToSegment(c.name) === kategorieParam)
    : undefined;

  const availableLaender = useMemo(() => {
    const unique = new Set<string>();
    for (const place of places) {
      const land = place.Land?.trim();
      if (land) unique.add(land);
    }
    const preferredOrder = new Map<string, number>(
      PREFERRED_LAENDER.map((land, idx) => [land, idx]),
    );
    return [...unique].sort((a, b) => {
      const ia = preferredOrder.get(a);
      const ib = preferredOrder.get(b);
      if (ia !== undefined && ib !== undefined) return ia - ib;
      if (ia !== undefined) return -1;
      if (ib !== undefined) return 1;
      return a.localeCompare(b, "de");
    });
  }, [places]);

  const activeLand = availableLaender.find((l) => cityToSegment(l) === landParam);

  const matchesZert = useCallback(
    (place: Place) =>
      !zertParam ||
      (place.Zertifizierungen ?? []).some(
        (z) => cityToSegment(z.name) === zertParam,
      ),
    [zertParam],
  );

  const filtered = useMemo(
    () =>
      places.filter((place) => {
        if (stadtParam && cityToSegment(place.Stadt) !== stadtParam) return false;
        if (activeLand && place.Land?.trim() !== activeLand) return false;
        if (
          activeCategory &&
          !place.Kategorie.some((c) => c.id === activeCategory.id)
        ) {
          return false;
        }
        if (!matchesZert(place)) return false;
        return true;
      }),
    [places, stadtParam, activeLand, activeCategory, matchesZert],
  );

  const zertOptions = useMemo<ZertOption[]>(() => {
    const map = new Map<string, ZertOption>();
    for (const place of places) {
      for (const zert of place.Zertifizierungen ?? []) {
        const slug = cityToSegment(zert.name);
        if (!slug) continue;
        const found = map.get(slug);
        if (found) {
          found.count += 1;
        } else {
          map.set(slug, {
            slug,
            name: zert.name,
            imageUuid: zert.imageUuid,
            count: 1,
          });
        }
      }
    }
    return [...map.values()].sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name, "de"),
    );
  }, [places]);

  const ordered = useMemo(() => {
    if (gps.state !== "on") return filtered;
    const withDistance = filtered.map((place) => {
      const [lon, lat] = place.location.coordinates;
      const dLat = ((lat - gps.lat) * Math.PI) / 180;
      const dLon =
        (((lon - gps.lon) * Math.PI) / 180) *
        Math.cos((((lat + gps.lat) / 2) * Math.PI) / 180);
      return { place, d: dLat * dLat + dLon * dLon };
    });
    withDistance.sort((a, b) => a.d - b.d);
    return withDistance.map((w) => w.place);
  }, [filtered, gps]);

  const cityOptions = useMemo<CityOption[]>(() => {
    const map = new Map<string, CityOption>();
    for (const place of places) {
      if (activeLand && place.Land?.trim() !== activeLand) continue;
      if (
        activeCategory &&
        !place.Kategorie.some((c) => c.id === activeCategory.id)
      ) {
        continue;
      }
      if (!matchesZert(place)) continue;
      const segment = cityToSegment(place.Stadt);
      if (!segment) continue;
      const entry = map.get(segment);
      if (entry) entry.count++;
      else
        map.set(segment, {
          segment,
          name: place.Stadt!.trim(),
          land: place.Land?.trim(),
          count: 1,
        });
    }
    return [...map.values()].sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name, "de"),
    );
  }, [places, activeLand, activeCategory, matchesZert]);

  const landChips = useMemo(
    () =>
      availableLaender
        .map((land) => ({
          land,
          segment: cityToSegment(land),
          count: places.filter(
            (p) =>
              p.Land?.trim() === land &&
              (!activeCategory ||
                p.Kategorie.some((c) => c.id === activeCategory.id)) &&
              matchesZert(p),
          ).length,
        }))
        .filter((l) => l.count > 0),
    [availableLaender, places, activeCategory, matchesZert],
  );

  const landResetCount = useMemo(
    () =>
      places.filter(
        (p) =>
          (!activeCategory ||
            p.Kategorie.some((c) => c.id === activeCategory.id)) &&
          matchesZert(p),
      ).length,
    [places, activeCategory, matchesZert],
  );

  const categoryResetCount = useMemo(
    () =>
      places.filter(
        (p) => (!activeLand || p.Land?.trim() === activeLand) && matchesZert(p),
      ).length,
    [places, activeLand, matchesZert],
  );

  const categoryCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const cat of categories) {
      map.set(
        cat.id,
        places.filter(
          (p) =>
            (!activeLand || p.Land?.trim() === activeLand) &&
            p.Kategorie.some((c) => c.id === cat.id) &&
            matchesZert(p),
        ).length,
      );
    }
    return map;
  }, [categories, places, activeLand, matchesZert]);

  const barColor = activeCategory
    ? categoryColorFor(activeCategory)
    : undefined;

  const selectedCityName = cityOptions.find(
    (c) => c.segment === stadtParam,
  )?.name;

  const activeZertName = zertOptions.find((z) => z.slug === zertParam)?.name;

  const railLabel = [
    selectedCityName,
    activeCategory?.name,
    activeZertName,
    activeLand,
  ]
    .filter(Boolean)
    .join(" · ");

  const chooseCategory = useCallback(
    (cat: Category | null) => {
      closeCategoryMenu();
      setParam("kategorie", cat ? cityToSegment(cat.name) : "");
    },
    [setParam, closeCategoryMenu],
  );

  const toggleZert = useCallback(() => setZertOpen((v) => !v), []);
  const handleSelectZert = useCallback(
    (slug: string) => {
      setZertOpen(false);
      setParam("zert", slug);
    },
    [setParam],
  );

  return (
    <div className={styles.screen}>
      {/* Über den Karten: Standort-Sortierung & Zertifikate */}
      <div className={styles.aboveCards}>
        {gps.state === "on" ? (
          <button
            type="button"
            className={styles.gpsBtn}
            onClick={clearLocation}
            title="Entfernungssortierung zurücksetzen"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" stroke="#fc6c14" strokeWidth="2" />
              <circle cx="12" cy="12" r="3.5" fill="#fc6c14" />
            </svg>
            Nach Entfernung sortiert ✕
          </button>
        ) : (
          <button
            type="button"
            className={styles.gpsBtn}
            onClick={requestLocation}
            disabled={gps.state === "locating"}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" stroke="#fc6c14" strokeWidth="2" />
              <circle cx="12" cy="12" r="3.5" fill="#fc6c14" />
            </svg>
            {gps.state === "locating"
              ? "Standort wird ermittelt …"
              : gps.state === "error"
                ? "Erneut versuchen"
                : "Nach Entfernung sortieren"}
          </button>
        )}
        {gps.state === "error" && (
          <span className={styles.gpsError}>{gps.message}</span>
        )}

        {zertOptions.length > 0 && (
          <ZertFilter
            options={zertOptions}
            selected={zertParam}
            onSelect={handleSelectZert}
            open={zertOpen}
            onToggle={toggleZert}
          />
        )}
      </div>

      {/* 1. Karten */}
      <div className={styles.cardsArea}>
        {filtered.length === 0 ? (
          <p className={styles.emptyState}>Keine Ergebnisse gefunden.</p>
        ) : (
          <PlaceRail
            places={ordered}
            label={railLabel || "Alle Orte"}
            resetKey={`${stadtParam}|${landParam}|${kategorieParam}|${zertParam}|${gps.state}`}
          />
        )}
      </div>

      {/* 2. Länder-Chips */}
      <div className={styles.belowCards}>
        <div className={styles.chipRow}>
          <button
            type="button"
            className={`${styles.chip} ${!landParam ? styles.chipActive : ""}`}
            onClick={() => setParam("land", "")}
            aria-pressed={!landParam}
          >
            Alle ({landResetCount})
          </button>
          {landChips.map((l) => {
            const active = l.segment === landParam;
            return (
              <button
                key={l.land}
                type="button"
                className={`${styles.chip} ${active ? styles.chipActive : ""}`}
                onClick={() => setParam("land", l.segment)}
                aria-pressed={active}
              >
                {l.land}
                {l.count > 0 ? ` (${l.count})` : ""}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Suche + 4. Kategorie-Balken */}
      <div className={styles.bottomSection}>
        <div
          ref={menuClipRef}
          className={`${styles.menuClip} ${menuOpen ? styles.menuClipOpen : ""}`}
        >
          <div
            className={`${styles.menu} ${menuOpen ? styles.menuOpen : ""}`}
            role="menu"
            aria-label="Kategorie wählen"
            aria-hidden={!menuOpen}
            inert={!menuOpen}
          >
            <button
              type="button"
              role="menuitem"
              className={`${styles.menuItem} ${!activeCategory ? styles.menuItemActive : ""}`}
              onClick={() => chooseCategory(null)}
            >
              <span className={styles.menuIcon}>
                <CategoryIcon categoryId={null} color="#fff" strokeColor="#000" />
              </span>
              <span className={styles.menuText}>Alle</span>
              <span className={styles.menuCount}>{categoryResetCount}</span>
            </button>

            {categories.map((cat) => {
              const active = activeCategory?.id === cat.id;
              const count = categoryCounts.get(cat.id) ?? 0;
              if (count === 0) return null;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="menuitem"
                  className={`${styles.menuItem} ${active ? styles.menuItemActive : ""}`}
                  onClick={() => chooseCategory(cat)}
                >
                  <span className={styles.menuIcon}>
                    <CategoryIcon
                      categoryId={cat.id}
                      color={categoryColorFor(cat)}
                      size={36}
                    />
                  </span>
                  <span className={styles.menuText}>{cat.name}</span>
                  <span className={styles.menuCount}>{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        <StadtSuche
          cities={cityOptions}
          selected={stadtParam}
          onSelect={(segment) => setParam("stadt", segment)}
        />

        <div className={styles.kategorieBarWrap} ref={kategorieBarRef}>
          <button
            type="button"
            className={styles.kategorieBar}
            style={barColor ? { backgroundColor: barColor } : undefined}
            onClick={() => {
              if (menuOpen) closeCategoryMenu();
              else setMenuOpen(true);
            }}
            aria-haspopup="true"
            aria-expanded={menuOpen}
          >
            {activeCategory ? (
              <>
                <span className={styles.kategorieBarIcon}>
                  <CategoryIcon
                    categoryId={activeCategory.id}
                    color="#fff"
                    strokeColor={barColor}
                    size={28}
                  />
                </span>
                <span className={styles.kategorieBarTextActive}>
                  {activeCategory.name}
                </span>
                <span
                  className={styles.kategorieClear}
                  role="button"
                  tabIndex={0}
                  aria-label="Kategorie zurücksetzen"
                  onClick={(e) => {
                    e.stopPropagation();
                    setParam("kategorie", "");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      e.stopPropagation();
                      setParam("kategorie", "");
                    }
                  }}
                >
                  ✕
                </span>
              </>
            ) : (
              <span className={styles.kategorieBarText}>
                Kategorie wählen ›
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
