import React, { useEffect, useState, useMemo } from "react";
import { Box, Button, Chip, Typography } from "@mui/material";
import PeopleIcon from "@mui/icons-material/People";
import DriveEtaIcon from "@mui/icons-material/DriveEta";
import PersonIcon from "@mui/icons-material/Person";
import FileDownloadRoundedIcon from "@mui/icons-material/FileDownloadRounded";
import { getDashboardStats, fetchReferrals } from "../api/xhrHelper";
import OverviewCards, { OverviewItem } from "../components/OverviewCard";
import SearchFilterRow from "../components/SearchFilterRow";
import { useAppDispatch, useAppSelector } from "../redux/hooks";
import { REFERRALS_TAB } from "../types/common.types";
import ReferralFilters, {
  PERIOD_OPTIONS,
  ReferralFilterState,
} from "../components/referrals/ReferralFilters";
import ReferralsTable from "../components/referrals/ReferralsTable";
import ReferralDetailModal from "../components/referrals/ReferralDetailModal";
import ExportReferralsModal from "../components/referrals/ExportReferralDataModal";
import { QuerySpec, tabForValue, tabMappingValues, useUrlQueryState, validators } from "../utils/useUrlQueryState";

type UITabType = keyof typeof REFERRALS_TAB;

const FILTER_KEYS = ["period", "created_at_after", "created_at_before"] as const satisfies readonly (keyof ReferralFilterState)[];

type ReferralQueryKey = "role" | "search" | "page" | "page_size" | (typeof FILTER_KEYS)[number];

/** Everything that defines the current view lives in the URL. */
const REFERRAL_QUERY_SPEC: QuerySpec<ReferralQueryKey> = {
  role: { values: tabMappingValues(REFERRALS_TAB) },
  search: { validate: validators.text(100) },
  page: { default: "1", validate: validators.positiveInt },
  page_size: { default: "10", values: ["5", "10", "25", "50"] },
  period: { values: PERIOD_OPTIONS.map((o) => o.value).filter(Boolean) },
  created_at_after: { validate: validators.isoDate },
  created_at_before: { validate: validators.isoDate },
};

export default function ReferralPage() {
  const dispatch = useAppDispatch();
  const [query, setQuery] = useUrlQueryState(REFERRAL_QUERY_SPEC);
  const activeTab = tabForValue(REFERRALS_TAB, query.role) as UITabType;
  const searchQuery = query.search;
  const currentPage = Number(query.page);
  const pageSize = Number(query.page_size);

  const filterKey = FILTER_KEYS.map((key) => query[key]).join("|");
  const filters = useMemo<ReferralFilterState>(
    () =>
      Object.fromEntries(FILTER_KEYS.filter((key) => query[key]).map((key) => [key, query[key]])) as ReferralFilterState,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filterKey],
  );

  const [exportOpen, setExportOpen] = useState(false);
  const [selectedReferralId, setSelectedReferralId] = useState<string | null>(
    null,
  );

  const referralsummary = useAppSelector(
    (state) => state.dashboard.referralsSummary,
  );
  const {
    referrals: referralList,
    totalCount,
    loading,
  } = useAppSelector((state) => state.referrals);

  useEffect(() => {
    dispatch(getDashboardStats());
  }, [dispatch]);

  // Shared by the list fetch and the export, so the export always matches what's on screen.
  const listParams = useMemo(
    () => ({
      search: searchQuery.trim() || undefined,
      role: query.role || undefined,
      period: filters.period || undefined,
      created_at_after: filters.created_at_after || undefined,
      created_at_before: filters.created_at_before || undefined,
    }),
    [searchQuery, query.role, filters],
  );

  useEffect(() => {
    dispatch(fetchReferrals({ page: currentPage, page_size: pageSize, ...listParams }));
  }, [dispatch, currentPage, pageSize, listParams]);

  // A shared link can point past the last page once the data has changed
  useEffect(() => {
    if (loading || totalCount === 0) return;
    const lastPage = Math.max(1, Math.ceil(totalCount / pageSize));
    if (currentPage > lastPage) setQuery({ page: lastPage }, { replace: true });
  }, [loading, totalCount, pageSize, currentPage, setQuery]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery({ search: e.target.value, page: null });
  };

  const handleTabChange = (tab: UITabType) => {
    setQuery({ role: REFERRALS_TAB[tab], page: null });
  };

  const handleFiltersChange = (next: ReferralFilterState) => {
    const patch = Object.fromEntries(FILTER_KEYS.map((key) => [key, next[key] || null]));
    setQuery({ ...patch, page: null });
  };

  const handleChangePage = (_: unknown, newPage: number) => {
    setQuery({ page: newPage + 1 }, { replace: true });
  };

  const handlePageSizeChange = (newPageSize: number) => {
    setQuery({ page_size: newPageSize, page: null }, { replace: true });
  };

  const handleViewReferral = (referralId: string) => {
    setSelectedReferralId(referralId);
  };
  // Overview Stats
  const referralStats: OverviewItem[] = [
    {
      title: "Total Referrals",
      value: referralsummary?.total || 0,
      icon: <PeopleIcon sx={{ color: "var(--accent-gold)" }} />,
    },
    {
      title: "Rider Referrals",
      value: referralsummary?.rider || 0,
      icon: <PersonIcon sx={{ color: "#3498DB" }} />,
    },
    {
      title: "Driver Referrals",
      value: referralsummary?.driver || 0,
      icon: <DriveEtaIcon sx={{ color: "#7F8C8D" }} />,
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
        placeholder="Search by user or name..."
      />

      {/* Overview Cards */}
      <OverviewCards
        items={referralStats}
        loading={!referralsummary && loading}
      />

      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 2, mt: 1,
        }}
      >
        <Box sx={{ display: "flex", gap: 3 }}>
          {(["all", "rider", "driver"] as const).map((tab) => (
            <Typography
              key={tab}
              onClick={() => handleTabChange(tab)}
              sx={{
                fontSize: 14,
                fontWeight: 500,
                cursor: "pointer",
                textTransform: "capitalize",
                color:
                  activeTab === tab ? "var(--accent-gold)" : "text.secondary",
                position: "relative",
                pb: 1.5,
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
                "&:hover": { color: "var(--accent-gold)" },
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
        <ReferralFilters filters={filters} onChange={handleFiltersChange} /></Box>
      </Box>

      {/* Ride Request Table */}
      <ReferralsTable
        isLoading={loading}
        referralsList={referralList}
        totalCount={totalCount}
        currentPage={currentPage}
        pageSize={pageSize}
        onPageChange={handleChangePage}
        onPageSizeChange={handlePageSizeChange}
        onViewReferral={handleViewReferral}
      />

      {/*Render the details modal here */}
      <ReferralDetailModal
        referralId={selectedReferralId}
        isOpen={!!selectedReferralId}
        onClose={() => setSelectedReferralId(null)}
      />

       {/* Export modal — exports the currently filtered view */}
            <ExportReferralsModal
              isOpen={exportOpen}
              onClose={() => setExportOpen(false)}
              params={listParams}
            />
    </Box>
  );
}
