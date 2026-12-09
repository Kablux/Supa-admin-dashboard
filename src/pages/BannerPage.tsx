import { useCallback, useEffect, useMemo, useState } from "react";
import AddIcon from "@mui/icons-material/Add";
import Box from "@mui/material/Box";
import Alert from "@mui/material/Alert";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import { loadBanners, toggleBannerActive, removeBanner } from "../api/xhrHelper";
import AppButton from "../components/common/AppButton";
import { useAppDispatch, useAppSelector } from "../redux/hooks";
import { Banner, BannerAudience, BannersQueryParams } from "../types/common.types";
import SearchFilterRow from "../components/SearchFilterRow";
import BannerFilters from "../components/banners/BannerFilters";
import BannerPreviewDialog from "../components/banners/BannerPreviewDialog";
import BannerTable from "../components/banners/BannerTable";
import DeleteBannerDialog from "../components/banners/DeleteBannerDialog";
import { TablePagination } from "@mui/material";
import BannerFormModal from "../components/banners/modal/BannerFormModal";
import { QuerySpec, useUrlQueryState, validators } from "../utils/useUrlQueryState";
import { deleteBannerById } from "../api/xhr";
import { useRowSelection } from "../utils/useRowSelection";
import { BulkResult } from "../utils/runBulk";
import BulkActionBar, { BulkActionButton } from "../components/common/BulkActionBar";
import BulkActionDialog from "../components/common/BulkActionDialog";
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";

/** One request per banner, called directly (not via the thunk) so a run doesn't re-render per item. */
const deleteBanner = (banner: Banner) => deleteBannerById(banner.id);
const bannerId = (banner: Banner) => banner.id;
const bannerLabel = (banner: Banner) =>
  [banner.title || "Untitled banner", banner.is_active ? "active" : "inactive"].join(" · ");

const BANNER_AUDIENCES: readonly BannerAudience[] = ["all", "rider", "driver"];

/** Everything that defines the current list lives in the URL*/
const BANNER_QUERY_SPEC: QuerySpec<"search" | "audience" | "is_active" | "page" | "page_size"> = {
  search: { validate: validators.text(100) },
  audience: { values: BANNER_AUDIENCES },
  is_active: { values: ["true", "false"] },
  page: { default: "1", validate: validators.positiveInt },
  page_size: { default: "10", values: ["5", "10", "25"] },
};

export default function BannersPage(): React.ReactElement {
  const dispatch = useAppDispatch();
  const [query, setQuery] = useUrlQueryState(BANNER_QUERY_SPEC);
  const search = query.search;
  const audienceFilter = query.audience as BannerAudience | "";
  const activeFilter: boolean | "" = query.is_active === "" ? "" : query.is_active === "true";
  const currentPage = Number(query.page);
  const pageSize = Number(query.page_size);

  const {
    list,
    count,
    listStatus,
    mutateStatus,
    error,
  } = useAppSelector((state) => state.banners);
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Banner | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Banner | null>(null);
  const [previewTarget, setPreviewTarget] = useState<Banner | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const isLoading = listStatus === "loading";
  const totalPages = Math.ceil(count / pageSize);
  const isFiltered = Boolean(search || audienceFilter || activeFilter !== "");

  const listParams = useMemo<BannersQueryParams>(
    () => ({
      page: currentPage,
      page_size: pageSize,
      search: search.trim() || undefined,
      audience: audienceFilter || undefined,
      is_active: activeFilter === "" ? undefined : activeFilter,
    }),
    [currentPage, pageSize, search, audienceFilter, activeFilter],
  );

  const reload = useCallback(() => {
    dispatch(loadBanners(listParams));
  }, [dispatch, listParams]);

  useEffect(() => {
    reload();
  }, [reload]);


  useEffect(() => {
    if (isLoading || count === 0) return;
    const lastPage = Math.max(1, Math.ceil(count / pageSize));
    if (currentPage > lastPage) setQuery({ page: lastPage }, { replace: true });
  }, [isLoading, count, pageSize, currentPage, setQuery]);

  // ── Bulk delete ──
  const pageIds = useMemo(() => list.map(bannerId), [list]);
  const selection = useRowSelection(pageIds, JSON.stringify(listParams));
  const { deselect } = selection;
  const pickedBanners = useMemo(() => list.filter((b) => selection.selected.has(b.id)), [list, selection.selected]);
  const pickedActive = pickedBanners.filter((b) => b.is_active).length;
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const handleBulkFinished = useCallback(
    (result: BulkResult<Banner>) => {
      deselect(result.succeeded.map(bannerId));
      reload();
    },
    [deselect, reload],
  );

  const handleEdit = useCallback((banner: Banner) => {
    setEditTarget(banner);
    setFormOpen(true);
  }, []);

  const handleFormClose = () => {
    setFormOpen(false);
    setTimeout(() => setEditTarget(null), 300);
    reload();
  };

  const handleToggleActive = useCallback(async (
    event: React.MouseEvent,
    banner: Banner
  ) => {
    event.stopPropagation();

    setTogglingId(banner.id);

    await dispatch(
      toggleBannerActive({
        id: banner.id,
        is_active: !banner.is_active,
      })
    );

    setTogglingId(null);
  }, [dispatch]);

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;

    await dispatch(removeBanner(deleteTarget.id));
    setDeleteTarget(null);
  };

  
  const clearFilters = () => {
    setQuery({ search: null, audience: null, is_active: null, page: null });
  };

  return (
    <Box
      className="fade-in"
      sx={{ p: 1, display: "flex", flexDirection: "column", gap: 3.5 }}
    >
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
        <Box className="md:max-w-3xl w-full" >
      {/* ── Filters bar ── */}

      <SearchFilterRow
              value={search}
              onChange={(e) => setQuery({ search: e.target.value, page: null })}
              placeholder="Search for a banner by name or email"
            />

        </Box>
        <AppButton
          startIcon={<AddIcon />}
          onClick={() => { setEditTarget(null); setFormOpen(true); }}
         sx={{
              textTransform: "none",
              fontSize: 14,
              px: 2,
              backgroundColor: "var(--accent-gold, #FFD700)",
              boxShadow: "none",
              "&:hover": {
                backgroundColor: "var(--accent-gold, #FFD700)",
                boxShadow: "0 4px 12px rgba(255,215,0,0.25)",
              },
            }}
        >
          Create Banner
        </AppButton>
      </Box>


      {error && (
        <Alert
          severity="error"
          sx={{ borderRadius: "12px", fontSize: 12 }}
        >
          {error}
        </Alert>
      )}

      <Box
        sx={{
          overflow: "hidden",
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            px: 2.5,
            py: 2,
            gap: 2,
            flexWrap: "wrap",
            borderBottom: "1px solid var(--border)",
          }}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.25,
            }}
          >
            <Typography
              sx={{

                fontWeight: 600,
                color: "var(--text-primary)",
              }}
            >
              All Banners
            </Typography>

            {!isLoading && (
              <Chip
                label={count}
                size="small"
                sx={{
                  height: 20,
                  fontSize: 11,
                  fontWeight: 600,
                  backgroundColor: "var(--accent-gold-glow)",
                  color: "var(--accent-gold)",
                  border: "1px solid rgba(245,197,24,0.22)",
                  "& .MuiChip-label": { px: 0.75 },
                }}
              />
            )}

            {isFiltered && (
              <Chip
                label="Filtered"
                size="small"
                onDelete={clearFilters}
                sx={{
                  height: 22,
                  fontSize: 11,
                  backgroundColor: "rgba(66,165,245,0.1)",
                  color: "#42A5F5",
                  border: "1px solid rgba(66,165,245,0.25)",
                  "& .MuiChip-deleteIcon": {
                    color: "#42A5F5",
                    fontSize: 14,
                  },
                }}
              />
            )}
          </Box>

          <BannerFilters

            audienceFilter={audienceFilter}
            activeFilter={activeFilter}
            onAudienceChange={(value) => setQuery({ audience: value, page: null })}
            onActiveChange={(value) => setQuery({ is_active: value === "" ? null : String(value), page: null })}
          />
        </Box>

        {/* Bulk delete for the selected banners */}
        {pickedBanners.length > 0 && (
          <Box sx={{ px: 2.5, pt: 2 }}>
            <BulkActionBar count={pickedBanners.length} noun="banner" onClear={selection.clear}>
              <BulkActionButton
                label="Delete"
                tone="danger"
                icon={<DeleteOutlinedIcon sx={{ fontSize: 16 }} />}
                eligible={pickedBanners.length}
                onClick={() => setBulkDeleteOpen(true)}
              />
            </BulkActionBar>
          </Box>
        )}

        <BannerTable
          selectedIds={selection.selected}
          allSelected={selection.allSelected}
          someSelected={selection.someSelected}
          onToggleRow={selection.toggle}
          onTogglePage={selection.setPage}
          list={list}
          isLoading={isLoading}
          isFiltered={isFiltered}
          togglingId={togglingId}
          onPreview={setPreviewTarget}
          onToggle={handleToggleActive}
          onEdit={handleEdit}
          onDelete={setDeleteTarget}
          onClearFilters={clearFilters}
          onCreate={() => {
            setEditTarget(null);
            setFormOpen(true);
          }}
        />

        {/* Shown whenever there are banners, so rows-per-page stays reachable even on a single page. */}
        {count > 0 && (
          <TablePagination
            component="div"
            count={count}
            // Clamped so MUI never sees an out-of-range page while a past-the-end link snaps back.
            page={Math.min(currentPage, totalPages) - 1}
            // Paging replaces the history entry, so Back doesn't step through every page.
            onPageChange={(_, newPage) => setQuery({ page: newPage + 1 }, { replace: true })}
            rowsPerPage={pageSize}
            onRowsPerPageChange={(e) =>
              setQuery({ page_size: parseInt(e.target.value, 10), page: null }, { replace: true })
            }
            rowsPerPageOptions={[5, 10, 25]}
            labelDisplayedRows={({ from, to, count: total }) =>
              `${from}–${to} of ${total.toLocaleString()} banner${total === 1 ? "" : "s"}`
            }
            // Stay mounted while a page loads (no flicker); just block double-clicks.
            disabled={isLoading}
            sx={{
              color: "var(--text-secondary, #C1C7D0)",
              "& .MuiTablePagination-actions": { color: "var(--accent-gold)" },
              borderTop: "1px solid var(--border)",
            }}
          />
        )}
      </Box>

      <BannerFormModal
        open={formOpen}
        banner={editTarget}
        onClose={handleFormClose}
      />

      <DeleteBannerDialog
        banner={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        loading={mutateStatus === "loading" && Boolean(deleteTarget)}
      />

      <BulkActionDialog<Banner>
        open={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        title="Delete banners"
        verb="Delete"
        runningVerb="Deleting"
        doneVerb="deleted"
        tone="danger"
        noun="banner"
        items={pickedBanners}
        getId={bannerId}
        getLabel={bannerLabel}
        description={`This permanently deletes the banners below and can't be undone.${
          pickedActive > 0
            ? ` ${pickedActive} of them ${pickedActive === 1 ? "is" : "are"} live and will disappear from the app straight away.`
            : ""
        }`}
        confirmPhrase="DELETE"
        runOne={deleteBanner}
        onFinished={handleBulkFinished}
      />

      <BannerPreviewDialog
        banner={previewTarget}
        onClose={() => setPreviewTarget(null)}
        onEdit={(banner) => {
          setPreviewTarget(null);
          handleEdit(banner);
        }}
      />
    </Box>
  );
}
