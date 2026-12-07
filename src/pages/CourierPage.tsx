import { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Box, Typography } from "@mui/material";
import toast from "react-hot-toast";

import {
  fetchCourierRiders,
  fetchCourierUsers,
  fetchCourierReferrals,
  approveCourierRiderKyc,
  rejectCourierRiderKyc,
  unsuspendCourierRider,
} from "../api/xhrHelper";

import { AppDispatch, RootState } from "../redux/store";
import { CourierRider } from "../types/common.types";
import RidersTable from "../components/courier/RiderTable";
import CourierFilters, { COURIER_FILTER_OPTIONS } from "../components/courier/CourierFilter";
import { QuerySpec, useUrlQueryState, validators } from "../utils/useUrlQueryState";
import ReferralsTable from "../components/courier/ReferralsTable";
import UsersTable from "../components/courier/UsersTable";
import SearchFilterRow from "../components/SearchFilterRow";
import ApproveKycConfirmationModal from "../components/courier/ApproveKycModal";
import RejectKycConfirmationModal from "../components/courier/RejectKycModal";
import UnsuspendRiderModal from "../components/courier/UnsuspendRiderModal";
import RiderDetailsModal from "../components/courier/RiderDetailsModal/RiderDetailsModal";

type CourierTab = "riders" | "users" | "referrals";

const courierTabs = [
  { label: "Riders", value: "riders" },
  { label: "Users", value: "users" },
  { label: "Referrals", value: "referrals" },
] as const;

const riderFullName = (rider?: CourierRider | null) =>
  rider ? `${rider.first_name} ${rider.last_name}` : undefined;

const optionValues = (options: { value: string }[]) => options.map((o) => o.value);

/**
 * Everything that defines the current list lives in the URL
 */
const COURIER_QUERY_SPEC: QuerySpec<
  "view" | "search" | "account_status" | "kyc_status" | "vehicle_type" | "page" | "page_size"
> = {
  view: { default: "riders", values: courierTabs.map((t) => t.value) },
  search: { validate: validators.text(100) },
  account_status: { values: optionValues(COURIER_FILTER_OPTIONS.account_status) },
  kyc_status: { values: optionValues(COURIER_FILTER_OPTIONS.kyc_status) },
  vehicle_type: { values: optionValues(COURIER_FILTER_OPTIONS.vehicle_type) },
  page: { default: "1", validate: validators.positiveInt },
  page_size: { default: "10", values: ["10", "25", "50", "100"] },
};

export default function CourierManagementPage() {
  const dispatch = useDispatch<AppDispatch>();

  const [query, setQuery] = useUrlQueryState(COURIER_QUERY_SPEC);
  const activeTab = query.view as CourierTab;
  const search = query.search;
  const accountStatus = query.account_status;
  const kycStatus = query.kyc_status;
  const vehicleType = query.vehicle_type;
  const currentPage = Number(query.page);
  const pageSize = Number(query.page_size);
  const page = currentPage - 1;

  const [confirmingRiderId, setConfirmingRiderId] = useState<string | null>(null);
  const [rejectingRiderId, setRejectingRiderId] = useState<string | null>(null);
  const [unsuspendingRiderId, setUnsuspendingRiderId] = useState<string | null>(null);

  const [selectedRider, setSelectedRider] = useState<CourierRider | null>(null);

  const {
    riders,
    users,
    referrals,
    kycApprovingId,
    kycRejectingId,
    unsuspendingId,
  } = useSelector((state: RootState) => state.courier);

  const baseParams = useMemo(
    () => ({
      page: currentPage,
      page_size: pageSize,
      search: search.trim() || undefined,
      account_status: accountStatus || undefined,
    }),
    [currentPage, pageSize, search, accountStatus],
  );

  const refetchRiders = useCallback(() => {
    dispatch(
      fetchCourierRiders({
        ...baseParams,
        kyc_status: kycStatus || undefined,
        vehicle_type: vehicleType || undefined,
      })
    );
  }, [dispatch, baseParams, kycStatus, vehicleType]);

  useEffect(() => {
    if (activeTab === "riders") refetchRiders();
    if (activeTab === "users") dispatch(fetchCourierUsers(baseParams));
    if (activeTab === "referrals") dispatch(fetchCourierReferrals(baseParams));
  }, [dispatch, activeTab, baseParams, refetchRiders]);


  const activeList = { riders, users, referrals }[activeTab];
  useEffect(() => {
    if (activeList.loading || activeList.count === 0) return;
    const lastPage = Math.max(1, Math.ceil(activeList.count / pageSize));
    if (currentPage > lastPage) setQuery({ page: lastPage }, { replace: true });
  }, [activeList.loading, activeList.count, pageSize, currentPage, setQuery]);


  const handleTabChange = (newValue: CourierTab) => {
    setQuery({ view: newValue, kyc_status: null, vehicle_type: null, page: null });
  };

  const handlePageChange = (tablePage: number) => {
    setQuery({ page: tablePage + 1 }, { replace: true });
  };

  const handlePageSizeChange = (size: number) => {
    setQuery({ page_size: size, page: null }, { replace: true });
  };

  const toastError = (error: any, fallback: string) =>
    toast.error(typeof error === "string" ? error : error?.message || fallback);

  // ── Approval Handlers ──
  const handleOpenApproveConfirm = (userId: string) => {
    setConfirmingRiderId(userId);
  };

  const handleConfirmApproveKyc = async () => {
    if (!confirmingRiderId) return;

    try {
      await dispatch(approveCourierRiderKyc(confirmingRiderId)).unwrap();
      toast.success("Rider KYC approved successfully!");
      setConfirmingRiderId(null);
      setSelectedRider(null);
      refetchRiders();
    } catch (error: any) {
      toastError(error, "Failed to approve rider KYC");
    }
  };

  // ── Rejection Handlers ──
  const handleOpenRejectConfirm = (rider: CourierRider) => {
    setRejectingRiderId(rider.id);
  };

  const handleConfirmRejectKyc = async (reason: string) => {
    if (!rejectingRiderId) return;

    try {
      await dispatch(
        rejectCourierRiderKyc({ userId: rejectingRiderId, reason })
      ).unwrap();
      toast.success("Rider KYC rejected successfully!");
      setRejectingRiderId(null);
      setSelectedRider(null);
      refetchRiders();
    } catch (error: any) {
      toastError(error, "Failed to reject rider KYC");
    }
  };

  // ── Unsuspend Handlers ──
  const handleOpenUnsuspendConfirm = (rider: CourierRider) => {
    setUnsuspendingRiderId(rider.id);
  };

  const handleConfirmUnsuspend = async () => {
    if (!unsuspendingRiderId) return;

    try {
      const res = await dispatch(
        unsuspendCourierRider(unsuspendingRiderId)
      ).unwrap();
      toast.success("Rider unsuspended successfully!");

      const newStatus = res?.status?.toUpperCase() || "ACTIVE";
      setSelectedRider((prev) =>
        prev && prev.id === unsuspendingRiderId
          ? { ...prev, account_status: newStatus }
          : prev
      );

      setUnsuspendingRiderId(null);
      refetchRiders();
    } catch (error: any) {
      toastError(error, "Failed to unsuspend rider");
    }
  };

  const findRider = (id: string | null) =>
    id
      ? riders.data.find((r) => r.id === id) ??
        (selectedRider?.id === id ? selectedRider : undefined)
      : undefined;

  const selectedRiderForConfirm = findRider(confirmingRiderId);
  const selectedRiderForReject = findRider(rejectingRiderId);
  const selectedRiderForUnsuspend = findRider(unsuspendingRiderId);

  return (
    <Box
      className="fade-in"
      sx={{ p: 1, display: "flex", flexDirection: "column", gap: 3.5 }}
    >
      {/* SEARCH FILTERS */}
      <Box className="md:max-w-3xl w-full">
        <SearchFilterRow
          value={search}
          onChange={(e) => setQuery({ search: e.target.value, page: null })}
          placeholder="Search by email or phone..."
        />
      </Box>

      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 2,
        }}
      >
        {/* Tabs */}
        <Box
          sx={{
            display: "flex",
            gap: 3,
            width: "max-content",
            mb: 3,
          }}
        >
          {courierTabs.map((tab) => (
            <Typography
              key={tab.value}
              onClick={() => handleTabChange(tab.value)}
              sx={{
                fontSize: 14,
                fontWeight: 500,
                cursor: "pointer",
                color:
                  activeTab === tab.value
                    ? "var(--accent-gold)"
                    : "secondary.main",
                position: "relative",
                pb: 1.2,
                transition: "color 0.2s ease",
                "&:hover": {
                  color: "var(--accent-gold)",
                },
                "&::after":
                  activeTab === tab.value
                    ? {
                        content: '""',
                        position: "absolute",
                        bottom: -1,
                        left: 0,
                        width: "100%",
                        height: "2px",
                        backgroundColor: "var(--accent-gold)",
                        borderRadius: "2px 2px 0 0",
                      }
                    : {},
              }}
            >
              {tab.label}
            </Typography>
          ))}
        </Box>

        {/* Filters */}
        <CourierFilters
          activeTab={activeTab}
          accountStatus={accountStatus}
          kycStatus={kycStatus}
          vehicleType={vehicleType}
          onAccountStatusChange={(val) => setQuery({ account_status: val, page: null })}
          onKycStatusChange={(val) => setQuery({ kyc_status: val, page: null })}
          onVehicleTypeChange={(val) => setQuery({ vehicle_type: val, page: null })}
        />
      </Box>

      {/* Riders */}
      {activeTab === "riders" && (
        <RidersTable
          riders={riders}
          page={page}
          pageSize={pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          onRowClick={(rider) => setSelectedRider(rider)}
        />
      )}

      {/* Users */}
      {activeTab === "users" && (
        <UsersTable
          users={users}
          page={page}
          pageSize={pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
        />
      )}

      {/* Referrals */}
      {activeTab === "referrals" && (
        <ReferralsTable
          referrals={referrals}
          page={page}
          pageSize={pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
        />
      )}

      {/* Approve KYC Confirmation Modal */}
      <ApproveKycConfirmationModal
        open={Boolean(confirmingRiderId)}
        riderName={riderFullName(selectedRiderForConfirm)}
        loading={Boolean(kycApprovingId)}
        onClose={() => setConfirmingRiderId(null)}
        onConfirm={handleConfirmApproveKyc}
      />

      {/* Reject KYC Confirmation Modal */}
      <RejectKycConfirmationModal
        open={Boolean(rejectingRiderId)}
        riderName={riderFullName(selectedRiderForReject)}
        loading={Boolean(kycRejectingId)}
        onClose={() => setRejectingRiderId(null)}
        onConfirm={handleConfirmRejectKyc}
      />

      {/* Unsuspend Rider Confirmation Modal */}
      <UnsuspendRiderModal
        open={Boolean(unsuspendingRiderId)}
        riderName={riderFullName(selectedRiderForUnsuspend)}
        loading={Boolean(unsuspendingId)}
        onClose={() => setUnsuspendingRiderId(null)}
        onConfirm={handleConfirmUnsuspend}
      />

      {/* Rider Details Modal */}
      <RiderDetailsModal
        open={Boolean(selectedRider)}
        rider={selectedRider}
        kycApprovingId={kycApprovingId}
        kycRejectingId={kycRejectingId}
        unsuspendingId={unsuspendingId}
        onClose={() => setSelectedRider(null)}
        onApproveKyc={handleOpenApproveConfirm}
        onRejectKyc={handleOpenRejectConfirm}
        onUnsuspend={handleOpenUnsuspendConfirm}
      />
    </Box>
  );
}