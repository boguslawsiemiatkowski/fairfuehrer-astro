// src/components/MapRealtimeRefresh.tsx
// Nasłuchuje zmian w tabeli `Orte` (Supabase Realtime) i odświeża dane mapy
// przez `/api/orte/map` bez przeładowania strony i bez gubienia pozycji kamery.

import { useEffect, useRef } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import type { Category, Place } from "@/types";

interface MapRealtimeRefreshProps {
  onRefresh: (data: { places: Place[]; categories: Category[] }) => void;
}

export default function MapRealtimeRefresh({
  onRefresh,
}: MapRealtimeRefreshProps) {
  const onRefreshRef = useRef(onRefresh);
  const inFlightRef = useRef(false);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const handleChange = async () => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      try {
        const res = await fetch("/api/orte/map", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          places?: Place[];
          categories?: Category[];
        };
        if (Array.isArray(data.places) && Array.isArray(data.categories)) {
          onRefreshRef.current({
            places: data.places,
            categories: data.categories,
          });
        }
      } catch {
        // Ignoruj chwilowy błąd sieci przy odświeżaniu Realtime
      } finally {
        inFlightRef.current = false;
      }
    };

    const channel = supabase
      .channel("orte-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "Orte" },
        () => {
          void handleChange();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  return null;
}
