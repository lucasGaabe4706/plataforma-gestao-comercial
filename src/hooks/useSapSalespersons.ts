import { useState, useEffect } from "react";
import { apiFetch } from "@/lib/apiFetch";

export type SapPerson = { value: string; label: string };

export function useSapSalespersons(enabled = true) {
  const [items, setItems] = useState<SapPerson[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [skip, setSkip] = useState(0);

  async function fetchPage(currentSkip: number, append: boolean) {
    if (currentSkip === 0) setLoading(true); else setLoadingMore(true);
    try {
      const data = await apiFetch(`/api/sap/salespersons?skip=${currentSkip}`);
      const newItems: SapPerson[] = data?.items ?? [];
      setItems((prev) => append ? [...prev, ...newItems] : newItems);
      setHasMore(data?.hasMore ?? false);
      setSkip(currentSkip + newItems.length);
    } catch {
      // erro silencioso — select fica com o que já carregou
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    if (!enabled) return;
    fetchPage(0, false);
  }, [enabled]);

  function loadMore() {
    if (!hasMore || loadingMore) return;
    fetchPage(skip, true);
  }

  return { items, loading, loadingMore, hasMore, loadMore };
}
