import { useEffect, useState } from 'react';
import { searchPlaces, type Place } from '../api/geocode';

export function useSuggestions(query: string) {
  const q = query.trim();
  const [last, setLast] = useState<{ q: string; places: Place[] } | null>(null);
  useEffect(() => {
    if (q.length < 3) return;
    let active = true;
    const timer = setTimeout(async () => {
      const places = await searchPlaces(q, 5).catch(() => []);
      if (active) setLast({ q, places });
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [q]);
  return last?.q === q ? last.places : [];
}
