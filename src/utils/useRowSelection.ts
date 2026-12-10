import { useCallback, useEffect, useMemo, useState } from "react";

const EMPTY: ReadonlySet<string> = new Set();

/**
 * Row selection for one page of a table.
 *
 * - A Set, so each row's "is selected?" check is O(1).
 * - Cleared whenever `resetKey` changes (tab, search, filters, page), so a bulk action
 *   can never touch rows the admin can't see.
 * - Ids that drop off the page after a refetch are pruned automatically.
 * - Callbacks are stable, so memoized rows don't re-render when another row is toggled.
 */
export function useRowSelection(pageIds: readonly string[], resetKey: string) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(EMPTY);

  useEffect(() => {
    setSelected(EMPTY);
  }, [resetKey]);

  useEffect(() => {
    setSelected((prev) => {
      if (prev.size === 0) return prev;
      const onPage = new Set(pageIds);
      const next = new Set([...prev].filter((id) => onPage.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [pageIds]);

  const toggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const setPage = useCallback(
    (checked: boolean) => setSelected(checked ? new Set(pageIds) : EMPTY),
    [pageIds],
  );

  const deselect = useCallback((ids: Iterable<string>) => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.delete(id);
      return next.size === prev.size ? prev : next;
    });
  }, []);

  const clear = useCallback(() => setSelected(EMPTY), []);

  const { allSelected, someSelected } = useMemo(() => {
    const count = pageIds.filter((id) => selected.has(id)).length;
    return {
      allSelected: pageIds.length > 0 && count === pageIds.length,
      someSelected: count > 0 && count < pageIds.length,
    };
  }, [pageIds, selected]);

  return { selected, toggle, setPage, deselect, clear, allSelected, someSelected };
}
