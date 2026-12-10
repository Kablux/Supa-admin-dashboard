import { ChangeEvent, useEffect, useMemo } from "react";
import { Box } from "@mui/material";
import { useAppDispatch, useAppSelector } from "../redux/hooks";
import SearchFilterRow from "../components/SearchFilterRow";
import { loadSosIncidents } from "../api/xhrHelper";
import SosIncidentsTable from "../components/sos/SosTable";
import SosFilterDrawer, {
  SOS_FILTER_KEYS,
  SOS_STATUS_OPTIONS,
  SosFilterState,
} from "../components/sos/SosFilterDrawer";
import { QuerySpec, useUrlQueryState, validators } from "../utils/useUrlQueryState";

/** Everything that defines the current list lives in the URL: ?status=OPEN&search=… */
const SOS_QUERY_SPEC: QuerySpec<"search" | "page" | "page_size" | (typeof SOS_FILTER_KEYS)[number]> = {
  search: { validate: validators.text(100) },
  page: { default: "1", validate: validators.positiveInt },
  // The SOS table uses MUI's default rows-per-page options.
  page_size: { default: "10", values: ["10", "25", "50", "100"] },
  status: { values: SOS_STATUS_OPTIONS.map((o) => o.value) },
  ride: { validate: validators.text(100) },
  triggered_by: { validate: validators.text(100) },
  created_at_after: { validate: validators.isoDate },
  created_at_before: { validate: validators.isoDate },
};

/**
 * The URL keeps plain dates (2026-12-01); the API wants ISO datetimes.
 * Use the admin's local day, so "to 7 Dec" includes all of 7 Dec.
 */
const startOfDayIso = (date?: string) => (date ? new Date(`${date}T00:00:00`).toISOString() : undefined);
const endOfDayIso = (date?: string) => (date ? new Date(`${date}T23:59:59.999`).toISOString() : undefined);

export default function SosIncidentsPage() {
  const dispatch = useAppDispatch();
  const [query, setQuery] = useUrlQueryState(SOS_QUERY_SPEC);
  const search = query.search;
  const currentPage = Number(query.page);
  const pageSize = Number(query.page_size);

  // Stable dependency for the drawer filters.
  const filterKey = SOS_FILTER_KEYS.map((key) => query[key]).join("|");
  const filters = useMemo<SosFilterState>(
    () => Object.fromEntries(SOS_FILTER_KEYS.filter((key) => query[key]).map((key) => [key, query[key]])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filterKey],
  );

  const { items, count, status } = useAppSelector((state) => state.sos);
  const isLoading = status === "loading";

  useEffect(() => {
    dispatch(
      loadSosIncidents({
        page: currentPage,
        page_size: pageSize,
        search: search.trim() || undefined,
        status: filters.status || undefined,
        ride: filters.ride || undefined,
        triggered_by: filters.triggered_by || undefined,
        created_at_after: startOfDayIso(filters.created_at_after),
        created_at_before: endOfDayIso(filters.created_at_before),
      }),
    );
  }, [dispatch, currentPage, pageSize, search, filters]);

  // A shared link can point past the last page once the data has changed: snap back to the last page.
  useEffect(() => {
    if (isLoading || count === 0) return;
    const lastPage = Math.max(1, Math.ceil(count / pageSize));
    if (currentPage > lastPage) setQuery({ page: lastPage }, { replace: true });
  }, [isLoading, count, pageSize, currentPage, setQuery]);

  // Search and filter changes add a history entry (Back undoes them) and go back to page 1.
  const handleSearchChange = (e: ChangeEvent<HTMLInputElement>) => {
    setQuery({ search: e.target.value, page: null });
  };

  const handleFiltersChange = (next: SosFilterState) => {
    // Filters cleared in the drawer are removed from the URL.
    const patch = Object.fromEntries(SOS_FILTER_KEYS.map((key) => [key, next[key] ?? null]));
    setQuery({ ...patch, page: null });
  };

  // Paging replaces the history entry, so Back doesn't step through every page.
  const handlePageChange = (page: number) => setQuery({ page }, { replace: true });
  const handlePageSizeChange = (size: number) => setQuery({ page_size: size, page: null }, { replace: true });

  return (
    <Box className="fade-in" sx={{ p: 1, display: "flex", flexDirection: "column", gap: 3.5 }}>
      {/* Search & Filters Bar */}
      <Box sx={{ display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
        <Box className="md:max-w-xl w-full">
          <SearchFilterRow
            value={search}
            onChange={handleSearchChange}
            placeholder="Search incident, ride, or user ID..."
          />
        </Box>

        {/* Status, ride, triggered-by and created-date filters */}
        <SosFilterDrawer value={filters} onChange={handleFiltersChange} />
      </Box>

      <SosIncidentsTable
        items={items}
        count={count}
        currentPage={currentPage}
        pageSize={pageSize}
        isLoading={isLoading}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
      />
    </Box>
  );
}
