// src/components/KarteApp.tsx
// Główna wyspa React dla strony /karte: bramka cookies + Realtime + ErrorBoundary + MapWithFilters.

import { useCallback, useState } from "react";
import { ConditionalMapbox } from "./ConditionalMapbox";
import MapRealtimeRefresh from "./MapRealtimeRefresh";
import { ErrorBoundary } from "./ErrorBoundary";
import MapWithFilters from "./MapWithFilters";
import type { Category, Place } from "@/types";

interface KarteAppProps {
  initialPlaces: Place[];
  initialCategories: Category[];
}

export default function KarteApp({
  initialPlaces,
  initialCategories,
}: KarteAppProps) {
  const [places, setPlaces] = useState<Place[]>(initialPlaces);
  const [categories, setCategories] = useState<Category[]>(initialCategories);

  const handleRealtimeRefresh = useCallback(
    (data: { places: Place[]; categories: Category[] }) => {
      setPlaces(data.places);
      setCategories(data.categories);
    },
    [],
  );

  return (
    <ConditionalMapbox>
      <MapRealtimeRefresh onRefresh={handleRealtimeRefresh} />
      <ErrorBoundary
        fallback={
          <div
            style={{
              padding: "2rem",
              textAlign: "center",
              backgroundColor: "#fee",
              border: "1px solid #fcc",
              borderRadius: "8px",
              margin: "2rem auto",
              maxWidth: "800px",
            }}
          >
            <h2>Fehler beim Laden der Kartenkomponente</h2>
            <p>Die interaktive Karte konnte nicht geladen werden.</p>
            <p
              style={{
                fontSize: "0.9em",
                color: "#666",
                marginTop: "1rem",
              }}
            >
              Bitte versuchen Sie, die Seite zu aktualisieren oder kontaktieren
              Sie den Support.
            </p>
          </div>
        }
      >
        <MapWithFilters places={places} categories={categories} />
      </ErrorBoundary>
    </ConditionalMapbox>
  );
}
