import React, { useEffect, useState, useMemo } from "react";
import { Box, Button, ButtonBase, Chip, Typography } from "@mui/material";
import TableRowsRoundedIcon from "@mui/icons-material/TableRowsRounded";
import MapRoundedIcon from "@mui/icons-material/MapRounded";
import PeopleIcon from "@mui/icons-material/People";
import SearchIcon from "@mui/icons-material/Search";
import VisibilityIcon from "@mui/icons-material/Visibility";
import LeakAddIcon from "@mui/icons-material/LeakAdd";
import BlockIcon from "@mui/icons-material/Block";
import RunningWithErrorsIcon from "@mui/icons-material/RunningWithErrors";
import FileDownloadRoundedIcon from "@mui/icons-material/FileDownloadRounded";
import { getDashboardStats, fetchRideRequests } from "../api/xhrHelper";
import OverviewCards, { OverviewItem } from "../components/OverviewCard";
import RideRequestTable from "../components/ride-request/RideRequestTable";
import SearchFilterRow from "../components/SearchFilterRow";
import { useAppDispatch, useAppSelector } from "../redux/hooks";
import { RIDE_REQUEST_TAB } from "../types/common.types";
import RideRequestFilters, {
  RideRequestFilterState,
  initialFilterState,
} from "../components/ride-request/RideRequestFilter";
import { QuerySpec, tabForValue, tabMappingValues, useUrlQueryState, validators } from "../utils/useUrlQueryState";
import RequestDetailModal from "../components/ride-request/RequestDetailModal";
import ExportRideRequestsModal from "../components/ride-request/ExportRideRequestModal";
import RideRequestHeatmap from "../components/ride-request/heatmap/RideRequestHeatmap";

type UITabType = keyof typeof RIDE_REQUEST_TAB;
type ViewMode = "table" | "map";

const PERIOD_LABELS: Record<string, string> = {
  today: "Today",
  yesterday: "Yesterday",
  this_week: "This week",
  this_month: "This month",
};

const toBool = (val: string) => (val === "true" ? true : val === "false" ? false : undefined);

/** Drawer filters, named exactly as the API's query params. */
const FILTER_KEYS = Object.keys(initialFilterState) as (keyof RideRequestFilterState)[];

type RideRequestQueryKey = "view" | "status" | "search" | "page" | "page_size" | keyof RideRequestFilterState;

const YES_NO = ["true", "false"];

/**
 * Everything that defines the current view lives in the URL
 */
const RIDE_REQUEST_QUERY_SPEC: QuerySpec<RideRequestQueryKey> = {
  view: { default: "table", values: ["table", "map"] },
  // The status tabs, under the API's field name: ?status=expired
  status: { values: tabMappingValues(RIDE_REQUEST_TAB) },
  search: { validate: validators.text(100) },
  page: { default: "1", validate: validators.positiveInt },
  page_size: { default: "10", values: ["5", "10", "25"] },
  type: { values: ["standard", "premium"] },
  payment_method: { values: ["cash", "card", "wallet"] },
  dispatch_status: { values: ["accepted", "sent", "rejected", "timeout", "expired"] },
  is_scheduled: { values: YES_NO },
  is_expired: { values: YES_NO },
  rider: { validate: validators.text(100) },
  driver: { validate: validators.text(100) },
  period: { values: ["today", "yesterday", "this_week", "this_month"] },
  created_at_after: { validate: validators.isoDate },
  created_at_before: { validate: validators.isoDate },
};

export default function RideRequestPage() {
  const dispatch = useAppDispatch();

  const [query, setQuery] = useUrlQueryState(RIDE_REQUEST_QUERY_SPEC);
  const view = query.view as ViewMode;
  const activeTab = tabForValue(RIDE_REQUEST_TAB, query.status) as UITabType;
  const searchQuery = query.search;
  const currentPage = Number(query.page);
  const pageSize = Number(query.page_size);

  const filterKey = FILTER_KEYS.map((key) => query[key]).join("|");
  const filters = useMemo<RideRequestFilterState>(
    () => ({
      ...initialFilterState,
      ...Object.fromEntries(FILTER_KEYS.map((key) => [key, query[key]])),
    }) as RideRequestFilterState,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filterKey],
  );

  // Switching Table / Map replaces the history entry, as before.
  const setView = (next: ViewMode) => setQuery({ view: next }, { replace: true });

  const [selectedRideRequestId, setSelectedRideRequestId] = useState<
    string | null
  >(null);
  const [exportOpen, setExportOpen] = useState(false);

  const requestsummary = useAppSelector(
    (state) => state.dashboard.requestsummary,
  );
  const {
    items: rideRequestList,
    totalCount,
    isLoading,
  } = useAppSelector((state) => state.rideRequest);


  // Table view only: the map doesn't load the list, so its count would be stale.
  useEffect(() => {
    if (view !== "table" || isLoading || totalCount === 0) return;
    const lastPage = Math.max(1, Math.ceil(totalCount / pageSize));
    if (currentPage > lastPage) setQuery({ page: lastPage }, { replace: true });
  }, [view, isLoading, totalCount, pageSize, currentPage, setQuery]);

  useEffect(() => {
    dispatch(getDashboardStats());
  }, [dispatch]);

  useEffect(() => {
    // The map view loads its own data; skip the list request while it's showing.
    if (view !== "table") return;

    dispatch(
      fetchRideRequests({
        page: currentPage,
        page_size: pageSize,
        search: searchQuery || undefined,
        status: RIDE_REQUEST_TAB[activeTab] || undefined,
        // Map drawer filters
        type: filters.type || undefined,
        payment_method: filters.payment_method || undefined,
        period: filters.period || undefined,
        created_at_after: filters.created_at_after || undefined,
        created_at_before: filters.created_at_before || undefined,
        dispatch_status: filters.dispatch_status || undefined,
        rider: filters.rider || undefined,
        driver: filters.driver || undefined,
        is_scheduled: toBool(filters.is_scheduled),
        is_expired: toBool(filters.is_expired),
      }),
    );
  }, [dispatch, currentPage, pageSize, searchQuery, activeTab, filters, view]);

  // The heatmap endpoint accepts the list filters except search, dispatch status, rider and driver.
  const heatmapParams = useMemo(
    () => ({
      status: RIDE_REQUEST_TAB[activeTab] || undefined,
      type: filters.type || undefined,
      payment_method: filters.payment_method || undefined,
      period: filters.period || undefined,
      created_at_after: filters.created_at_after || undefined,
      created_at_before: filters.created_at_before || undefined,
      is_scheduled: toBool(filters.is_scheduled),
      is_expired: toBool(filters.is_expired),
    }),
    [activeTab, filters],
  );

  const heatmapIgnoredFilters = useMemo(
    () =>
      [
        searchQuery.trim() && "Search",
        filters.dispatch_status && "Dispatch status",
        filters.rider && "Rider",
        filters.driver && "Driver",
      ].filter(Boolean) as string[],
    [searchQuery, filters],
  );

  const heatmapScope = useMemo(() => {
    const status = activeTab === "all" ? "All statuses" : activeTab.charAt(0).toUpperCase() + activeTab.slice(1);
    const when = filters.period
      ? PERIOD_LABELS[filters.period]
      : filters.created_at_after || filters.created_at_before
      ? "Custom range"
      : "All time";
    return `${status} · ${when}`;
  }, [activeTab, filters]);


  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery({ search: e.target.value, page: null });
  };

  const handleTabChange = (tab: UITabType) => {
    setQuery({ status: RIDE_REQUEST_TAB[tab], page: null });
  };

  const handleChangePage = (_: unknown, newPage: number) => {
    setQuery({ page: newPage + 1 }, { replace: true });
  };

  const handlePageSizeChange = (newPageSize: number) => {
    setQuery({ page_size: newPageSize, page: null }, { replace: true });
  };

  const handleFiltersChange = (newFilters: RideRequestFilterState) => {
    const patch = Object.fromEntries(FILTER_KEYS.map((key) => [key, newFilters[key] || null]));
    setQuery({ ...patch, page: null });
  };

  const handleRemoveSingleFilter = (key: keyof RideRequestFilterState) => {
    setQuery({ [key]: null, page: null });
  };

  // Compute active filters for rendering chips
  const activeChips = useMemo(() => {
    return Object.entries(filters)
      .filter(([_, value]) => value !== "")
      .map(([key, value]) => ({
        key: key as keyof RideRequestFilterState,
        value,
      }));
  }, [filters]);

  const requestStats: OverviewItem[] = [
    {
      title: "Total Request",
      value: requestsummary?.total || 0,
      icon: <PeopleIcon />,
    },
    {
      title: "Searching",
      value: requestsummary?.searching || 0,
      icon: <SearchIcon sx={{ color: "#4A90E2" }} />,
    },
    {
      title: "Pending",
      value: requestsummary?.pending || 0,
      icon: <VisibilityIcon color="secondary" />,
    },
    {
      title: "Matched",
      value: requestsummary?.matched || 0,
      icon: <LeakAddIcon color="success" />,
    },
    {
      title: "Cancelled",
      value: requestsummary?.cancelled || 0,
      icon: <BlockIcon color="error" />,
    },
    {
      title: "Expired",
      value: requestsummary?.expired || 0,
      icon: <RunningWithErrorsIcon />,
    },
  ];

  return (
    <Box
      className="fade-in"
      sx={{ p: 1, display: "flex", flexDirection: "column", gap: 3.5 }}
    >
      {/* Search */}
      <SearchFilterRow
        value={searchQuery}
        onChange={handleSearchChange}
        placeholder="Search for a ride request"
      />

      {/* Overview Cards */}
      <OverviewCards items={requestStats} loading={isLoading} />

      <Box>
        {/* Tabs and Filter Trigger */}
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
          <Box sx={{ display: "flex", gap: 3,flexWrap: "wrap", }}>
            {(
              [
                "all",
                "pending",
                "searching",
                "matched",
                "cancelled",
                "expired",
              ] as const
            ).map((tab) => (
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

          {/* New Filter Component Trigger */}
             <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
          {/* Table / Map view switch */}
          <Box
            role="radiogroup"
            aria-label="View"
            sx={{
              display: "flex",
              p: 0.5,
              gap: 0.5,
              borderRadius: "10px",
              backgroundColor: "rgba(255,255,255,0.03)",
              border: "1px solid var(--border, rgba(255,255,255,0.12))",
            }}
          >
            {(
              [
                { value: "table", label: "Table", icon: <TableRowsRoundedIcon sx={{ fontSize: 17 }} /> },
                { value: "map", label: "Map", icon: <MapRoundedIcon sx={{ fontSize: 17 }} /> },
              ] as const
            ).map((option) => {
              const selected = view === option.value;
              return (
                <ButtonBase
                  key={option.value}
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setView(option.value)}
                  sx={{
                    height: 30,
                    px: 1.5,
                    gap: 0.75,
                    borderRadius: "7px",
                    fontSize: 13,
                    fontWeight: 600,
                    color: selected ? "#17130A" : "var(--text-secondary)",
                    backgroundColor: selected ? "var(--accent-gold)" : "transparent",
                    transition: "background-color .15s, color .15s",
                    "&:hover": { color: selected ? "#17130A" : "var(--text-primary)" },
                  }}
                >
                  {option.icon}
                  {option.label}
                </ButtonBase>
              );
            })}
          </Box>
          {view === "table" && (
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
          )}
          <RideRequestFilters filters={filters} onChange={handleFiltersChange} />
        </Box>
        </Box>

        {/* Active Filter Chips (Renders right below tabs if any filter is active) */}
        {activeChips.length > 0 && (
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.5,
              mt: 2,
              flexWrap: "wrap",
            }}
          >
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ fontWeight: 500 }}
            >
              Active Filters:
            </Typography>
            {activeChips.map((chip) => (
              <Chip
                key={chip.key}
                label={`${chip.key.replace("_", " ")}: ${
                  chip.value === "true"
                    ? "Yes"
                    : chip.value === "false"
                      ? "No"
                      : chip.value
                }`}
                onDelete={() => handleRemoveSingleFilter(chip.key)}
                size="small"
                color="primary"
                variant="outlined"
                sx={{ textTransform: "capitalize" }}
              />
            ))}
            <Typography
              variant="body2"
              color="error"
              sx={{
                cursor: "pointer",
                "&:hover": { textDecoration: "underline" },
                ml: 1,
              }}
              onClick={() => handleFiltersChange(initialFilterState)}
            >
              Clear All
            </Typography>
          </Box>
        )}
      </Box>

      {view === "map" ? (
        <RideRequestHeatmap
          params={heatmapParams}
          scope={heatmapScope}
          ignoredFilters={heatmapIgnoredFilters}
        />
      ) : (
        <RideRequestTable
          isLoading={isLoading}
          rideRequestList={rideRequestList}
          totalCount={totalCount}
          currentPage={currentPage}
          pageSize={pageSize}
          onPageChange={handleChangePage}
          onPageSizeChange={handlePageSizeChange}
          onViewRequest={(rideId) => setSelectedRideRequestId(rideId)}
        />
      )}

      {/*Render the details modal here */}
      <RequestDetailModal
        rideRequestId={selectedRideRequestId}
        isOpen={!!selectedRideRequestId}
        onClose={() => setSelectedRideRequestId(null)}
      />

        <ExportRideRequestsModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
       params={{
  search: searchQuery || undefined,
  status: RIDE_REQUEST_TAB[activeTab] || undefined,
  ...filters,
  is_scheduled: filters.is_scheduled ? filters.is_scheduled === "true" : undefined,
  is_expired: filters.is_expired ? filters.is_expired === "true" : undefined,
  period: filters.period || undefined,
}}
      />
    </Box>
  );
}
