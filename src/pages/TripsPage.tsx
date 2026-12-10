import React, { useEffect, useMemo, useState } from "react";
import { Box, Button, Typography } from "@mui/material";
import { fetchTrips, getDashboardStats } from "../api/xhrHelper";
import { useAppDispatch, useAppSelector } from "../redux/hooks";
import OverviewCards, { OverviewItem } from "../components/OverviewCard";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import DirectionsCarIcon from "@mui/icons-material/DirectionsCar";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CancelIcon from "@mui/icons-material/Cancel";
import FileDownloadRoundedIcon from "@mui/icons-material/FileDownloadRounded";
import { TRIP_TAB_MAPPING } from "../types/common.types";
import SearchFilterRow from "../components/SearchFilterRow";
import TripsTable from "../components/trips/TripsTable";
import TripDetailsModal from "../components/trips/TripDetailModal";
import ExportTripsModal from "../components/trips/ExportTripsData";
import {
  PAYMENT_METHOD_OPTIONS,
  PERIOD_OPTIONS,
  TRIP_STATUS_OPTIONS,
  TripFilterState,
} from "../components/trips/FilterModal/constants";
import TripFilterDrawer from "../components/trips/FilterModal/TripFilterDrawer";
import { QuerySpec, tabForValue, tabMappingValues, useUrlQueryState, validators } from "../utils/useUrlQueryState";

type UITabType = keyof typeof TRIP_TAB_MAPPING;

const FILTER_KEYS = [
  "status",
  "payment_method",
  "driver",
  "rider",
  "period",
  "created_at_after",
  "created_at_before",
  "start_time_after",
  "start_time_before",
] as const satisfies readonly (keyof TripFilterState)[];

type TripQueryKey = "search" | "page" | "page_size" | (typeof FILTER_KEYS)[number];

const optionValues = (options: { value: string }[]) => options.map((o) => o.value).filter(Boolean);

/** Everything that defines the current view lives in the URL. */
const TRIP_QUERY_SPEC: QuerySpec<TripQueryKey> = {
  search: { validate: validators.text(100) },
  page: { default: "1", validate: validators.positiveInt },
  page_size: { default: "10", values: ["5", "10", "25"] },
  status: { values: Array.from(new Set([...optionValues(TRIP_STATUS_OPTIONS), ...tabMappingValues(TRIP_TAB_MAPPING)])) },
  payment_method: { values: optionValues(PAYMENT_METHOD_OPTIONS) },
  driver: { validate: validators.text(100) },
  rider: { validate: validators.text(100) },
  period: { values: optionValues(PERIOD_OPTIONS) },
  created_at_after: { validate: validators.isoDate },
  created_at_before: { validate: validators.isoDate },
  start_time_after: { validate: validators.isoDate },
  start_time_before: { validate: validators.isoDate },
};

export default function TripsPage() {
  const dispatch = useAppDispatch();

  const [query, setQuery] = useUrlQueryState(TRIP_QUERY_SPEC);
  // The tab is derived from ?status, so the tabs and the drawer always agree.
  const activeTab = tabForValue(TRIP_TAB_MAPPING, query.status) as UITabType;
  const searchQuery = query.search;
  const currentPage = Number(query.page);
  const pageSize = Number(query.page_size);

  // Stable dependency for the filters object.
  const filterKey = FILTER_KEYS.map((key) => query[key]).join("|");
  const filters = useMemo<TripFilterState>(
    () =>
      Object.fromEntries(FILTER_KEYS.filter((key) => query[key]).map((key) => [key, query[key]])) as TripFilterState,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filterKey],
  );

  const [exportOpen, setExportOpen] = useState(false);
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const {
    items: tripList,
    totalCount,
    isLoading,
  } = useAppSelector((state) => state.trips);
  const { liveTripsSummary } = useAppSelector((state) => state.dashboard);

  useEffect(() => {
    dispatch(getDashboardStats());
  }, [dispatch]);

  useEffect(() => {
    dispatch(
      fetchTrips({
        page: currentPage,
        page_size: pageSize,
        search: searchQuery.trim() || undefined,
        ...filters,
      }),
    );
  }, [dispatch, currentPage, pageSize, searchQuery, filters]);


  useEffect(() => {
    if (isLoading || totalCount === 0) return;
    const lastPage = Math.max(1, Math.ceil(totalCount / pageSize));
    if (currentPage > lastPage) setQuery({ page: lastPage }, { replace: true });
  }, [isLoading, totalCount, pageSize, currentPage, setQuery]);


  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery({ search: e.target.value, page: null });
  };

  const handleTabChange = (tab: UITabType) => {
    setQuery({ status: TRIP_TAB_MAPPING[tab], page: null });
  };

  const handleFiltersChange = (next: TripFilterState) => {
    const patch = Object.fromEntries(FILTER_KEYS.map((key) => [key, next[key] ?? null]));
    setQuery({ ...patch, page: null });
  };

  // Paging replaces the history entry, so Back doesn't step through every page.
  const handleChangePage = (_: unknown, newPage: number) => {
    setQuery({ page: newPage + 1 }, { replace: true });
  };

  const handlePageSizeChange = (newPageSize: number) => {
    setQuery({ page_size: newPageSize, page: null }, { replace: true });
  };

  const liveStats: OverviewItem[] = [
    {
      title: "Live Trip",
      value: liveTripsSummary.active,
      icon: <DirectionsCarIcon />,
    },
    {
      title: "Completed Trip",
      value: liveTripsSummary.completed,
      icon: <CheckCircleIcon color="success" />,
    },
    {
      title: "Cancelled Trip",
      value: liveTripsSummary.cancelled,
      icon: <CancelIcon color="error" />,
    },
    {
      title: "Total Trip",
      value: totalCount,
      icon: <ReceiptLongIcon />,
    },
  ];

  return (
    <Box
      className="fade-in"
      sx={{ p: 1, display: "flex", flexDirection: "column", gap: 3.5 }}
    >
      {/* Search Input */}
      <SearchFilterRow
        value={searchQuery}
        onChange={handleSearchChange}
        placeholder="Search for live rides by name or email"
      />

      {/* Overview Cards Block */}
      <OverviewCards items={liveStats} loading={isLoading} />

      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 2,
          mt: 1,
        }}
      >
        <Box sx={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
          {(["all", "active", "completed", "cancelled"] as const).map((tab) => (
            <Typography
              key={tab}
              onClick={() => handleTabChange(tab)}
              sx={{
                fontSize: 14,
                fontWeight: 500,
                cursor: "pointer",
                textTransform: "capitalize",
                color:
                  activeTab === tab ? "var(--accent-gold)" : "secondary.main",
                position: "relative",
                pb: 0.5,
                transition: "color 0.2s",
                "&::after":
                  activeTab === tab
                    ? {
                        content: '""',
                        position: "absolute",
                        bottom: 0,
                        left: 0,
                        width: "100%",
                        height: "2px",
                        backgroundColor: "var(--accent-gold)",
                      }
                    : {},
              }}
            >
              {tab}
            </Typography>
          ))}
        </Box>

          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <Button
            onClick={() => setExportOpen(true)}
            startIcon={<FileDownloadRoundedIcon sx={{ fontSize: 18 }} />}
            sx={{
              height: 40,
              px: 2,
              textTransform: "none",
              fontSize: 13.5,
              fontWeight: 600,
              borderRadius: "10px",
              color: "var(--text-primary)",
              backgroundColor: "rgba(255,255,255,0.03)",
              border: "1px solid var(--border, rgba(255,255,255,0.12))",
              "&:hover": {
                borderColor: "rgba(255,255,255,0.25)",
                backgroundColor: "rgba(255,255,255,0.06)",
              },
            }}
          >
            Export
          </Button>
          <TripFilterDrawer value={filters} onChange={handleFiltersChange} />
        </Box>
      </Box>

      {/* Trips Table  */}
      <TripsTable
        isLoading={isLoading}
        tripsList={tripList}
        totalCount={totalCount}
        currentPage={currentPage}
        pageSize={pageSize}
        onPageChange={handleChangePage}
        onPageSizeChange={handlePageSizeChange}
        onViewTrip={(id) => setSelectedTripId(id)}
      />

      <TripDetailsModal
        tripId={selectedTripId}
        isOpen={!!selectedTripId}
        onClose={() => setSelectedTripId(null)}
      />

        <ExportTripsModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        params={{
          search: searchQuery.trim() || undefined,
          ...filters,
        }}
      />
    </Box>
  );
}