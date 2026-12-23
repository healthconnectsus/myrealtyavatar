"use client";

import { useEffect, useState } from "react";
import { areaFor, type Market } from "@/lib/market";

export type MarketView = { market: Market | null; failed: boolean; area: string; setArea: (id: string) => void };

/** Figures for the home's metro area. The person can look at another area without changing the home. */
export function useMarket(city: string, initial: Market | null = null): MarketView {
  const [picked, setPicked] = useState<{ city: string; id: string } | null>(null);
  const [market, setMarket] = useState<Market | null>(initial);
  const [failed, setFailed] = useState(false);
  const area = picked?.city === city ? picked.id : areaFor(city);
  useEffect(() => {
    let current = true;
    setFailed(false);
    if (initial?.area.id === area) {
      setMarket(initial);
      return;
    }
    fetch(`/api/market?area=${area}`)
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((next) => current && setMarket(next))
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [area, initial]);
  return { market, failed, area, setArea: (id) => setPicked({ city, id }) };
}
