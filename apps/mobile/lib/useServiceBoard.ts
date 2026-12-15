import { useCallback, useEffect, useRef, useState } from 'react';
import type { PaginatedResult, ServiceCard } from '@dastiyor/types';
import { api } from './api-client';

export interface BoardFilters {
  q: string;
  category: string; // canonical Russian, '' = all
  city: string; // canonical Russian, '' = all
  priceMin: string;
  priceMax: string;
}

const LIMIT = 20;
const DEBOUNCE_MS = 300;

/** Paged search of the Services board. Typed values are debounced; chips apply at once. */
export function useServiceBoard(filters: BoardFilters) {
  const [items, setItems] = useState<ServiceCard[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState({ q: filters.q, priceMin: filters.priceMin, priceMax: filters.priceMax });
  const page = useRef(1);
  const request = useRef(0); // drops responses from a superseded search

  useEffect(() => {
    const id = setTimeout(() => setTyped((old) => {
      const next = { q: filters.q.trim(), priceMin: filters.priceMin, priceMax: filters.priceMax };
      return old.q === next.q && old.priceMin === next.priceMin && old.priceMax === next.priceMax ? old : next;
    }), DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [filters.q, filters.priceMin, filters.priceMax]);

  const fetchPage = useCallback((p: number) => {
    const params = new URLSearchParams({ page: String(p), limit: String(LIMIT) });
    const all = { ...typed, category: filters.category, city: filters.city };
    for (const [key, value] of Object.entries(all)) if (value) params.set(key, value);
    return api.get<PaginatedResult<ServiceCard>>(`/api/services?${params}`);
  }, [typed, filters.category, filters.city]);

  const load = useCallback(async () => {
    const mine = ++request.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchPage(1);
      if (mine !== request.current) return;
      page.current = 1;
      setItems(res.items);
      setTotal(res.total);
    } catch (e) {
      if (mine === request.current) setError((e as Error).message);
    } finally {
      if (mine === request.current) setLoading(false);
    }
  }, [fetchPage]);

  useEffect(() => { load(); }, [load]);

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || items.length >= total) return;
    const mine = request.current;
    setLoadingMore(true);
    try {
      const res = await fetchPage(page.current + 1);
      if (mine !== request.current) return;
      page.current += 1;
      setItems((list) => [...list, ...res.items]);
      setTotal(res.total);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingMore(false);
    }
  }, [loading, loadingMore, items.length, total, fetchPage]);

  return { items, total, loading, loadingMore, error, loadMore, refresh: load };
}
