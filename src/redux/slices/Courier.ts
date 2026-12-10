import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  fetchCourierRiders,
  approveCourierRiderKyc,
  rejectCourierRiderKyc,
  fetchCourierUsers,
  fetchCourierReferrals,
  unsuspendCourierRider,
} from '../../api/xhrHelper';
import {
  CourierRider,
  CourierUser,
  CourierReferral,
} from '../../types/common.types';

interface CourierState {
  riders: {
    data: CourierRider[];
    count: number;
    /** requestId of the newest fetch for this list; older responses that arrive late are ignored. */
    latestRequestId: string | null;
    loading: boolean;
    error: string | null;
  };
  users: {
    data: CourierUser[];
    count: number;
    /** requestId of the newest fetch for this list; older responses that arrive late are ignored. */
    latestRequestId: string | null;
    loading: boolean;
    error: string | null;
  };
  referrals: {
    data: CourierReferral[];
    count: number;
    /** requestId of the newest fetch for this list; older responses that arrive late are ignored. */
    latestRequestId: string | null;
    loading: boolean;
    error: string | null;
  };
  selectedRider: CourierRider | null;
  kycApprovingId: string | null;
  kycApprovalError: string | null;
  kycRejectingId: string | null;
  kycRejectionError: string | null;
  unsuspendingId: string | null;
  unsuspendError: string | null;
}

const initialState: CourierState = {
  riders: { data: [], count: 0, latestRequestId: null, loading: false, error: null },
  users: { data: [], count: 0, latestRequestId: null, loading: false, error: null },
  referrals: { data: [], count: 0, latestRequestId: null, loading: false, error: null },
  selectedRider: null,
  kycApprovingId: null,
  kycApprovalError: null,
  kycRejectingId: null,
  kycRejectionError: null,
  unsuspendingId: null,
  unsuspendError: null,
};

const courierSlice = createSlice({
  name: 'courier',
  initialState,
  reducers: {
    setSelectedRider(state, action: PayloadAction<CourierRider | null>) {
      state.selectedRider = action.payload;
    },
    clearKycStatus(state) {
      state.kycApprovalError = null;
      state.kycApprovingId = null;
      state.kycRejectionError = null;
      state.kycRejectingId = null;
      state.unsuspendingId = null;
      state.unsuspendError = null;
    },
    updateRiderInList(state, action: PayloadAction<Partial<CourierRider> & { id: string }>) {
      const index = state.riders.data.findIndex((r) => r.id === action.payload.id);
      if (index !== -1) {
        Object.assign(state.riders.data[index], action.payload);
      }
      const selected = state.selectedRider;
      if (selected && selected.id === action.payload.id) {
        Object.assign(selected, action.payload);
      }
    },
  },
  extraReducers: (builder) => {
    // ── Riders List ──
    builder
      .addCase(fetchCourierRiders.pending, (state, action) => {
        state.riders.latestRequestId = action.meta.requestId;
        state.riders.loading = true;
        state.riders.error = null;
      })
      .addCase(fetchCourierRiders.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.riders.latestRequestId) return;
        state.riders.loading = false;
        state.riders.data = action.payload.results;
        state.riders.count = action.payload.count;
      })
      .addCase(fetchCourierRiders.rejected, (state, action) => {
        if (action.meta.requestId !== state.riders.latestRequestId) return;
        state.riders.loading = false;
        state.riders.error =
          (action.payload as string) || action.error.message || 'Failed to fetch riders';
      });

    // ── KYC Approval ──
    builder
      .addCase(approveCourierRiderKyc.pending, (state, action) => {
        state.kycApprovingId = action.meta.arg;
        state.kycApprovalError = null;
      })
      .addCase(approveCourierRiderKyc.fulfilled, (state, action) => {
        state.kycApprovingId = null;

        const { account_status, kyc_status, is_approved, approval_date } = action.payload;

        const index = state.riders.data.findIndex((r) => r.id === action.payload.id);
        if (index !== -1) {
          state.riders.data[index].account_status = account_status;
          state.riders.data[index].kyc_status = kyc_status;
          state.riders.data[index].is_approved = is_approved;
          state.riders.data[index].approval_date = approval_date;
        }

        const selected = state.selectedRider;
        if (selected && selected.id === action.payload.id) {
          selected.account_status = account_status;
          selected.kyc_status = kyc_status;
          selected.is_approved = is_approved;
          selected.approval_date = approval_date;
        }
      })
      .addCase(approveCourierRiderKyc.rejected, (state, action) => {
        state.kycApprovingId = null;
        state.kycApprovalError =
          (action.payload as string) || action.error.message || 'Failed to approve KYC';
      });

    // ── KYC Rejection ──
    builder
      .addCase(rejectCourierRiderKyc.pending, (state, action) => {
        state.kycRejectingId = action.meta.arg.userId;
        state.kycRejectionError = null;
      })
      .addCase(rejectCourierRiderKyc.fulfilled, (state, action) => {
        state.kycRejectingId = null;

        const { account_status, kyc_status, kyc_rejection_reason } = action.payload;

        const index = state.riders.data.findIndex((r) => r.id === action.payload.id);
        if (index !== -1) {
          state.riders.data[index].account_status = account_status;
          state.riders.data[index].kyc_status = kyc_status;
          state.riders.data[index].kyc_rejection_reason = kyc_rejection_reason;
        }

        const selected = state.selectedRider;
        if (selected && selected.id === action.payload.id) {
          selected.account_status = account_status;
          selected.kyc_status = kyc_status;
          selected.kyc_rejection_reason = kyc_rejection_reason;
        }
      })
      .addCase(rejectCourierRiderKyc.rejected, (state, action) => {
        state.kycRejectingId = null;
        state.kycRejectionError =
          (action.payload as string) || action.error.message || 'Failed to reject KYC';
      });

// ── Unsuspend Rider ──
     builder
      .addCase(unsuspendCourierRider.pending, (state, action) => {
        state.unsuspendingId = action.meta.arg;
        state.unsuspendError = null;
      })
      .addCase(unsuspendCourierRider.fulfilled, (state, action) => {
        state.unsuspendingId = null;
 
        // Match on the id we sent (meta.arg) — the response id may be the
        // rider-profile id rather than the user id used in our list.
        const riderId = action.meta.arg;
        const newStatus = action.payload?.status?.toUpperCase() || 'ACTIVE';
 
        const index = state.riders.data.findIndex((r) => r.id === riderId);
        if (index !== -1) {
          state.riders.data[index].account_status = newStatus;
        }
 
        const selected = state.selectedRider;
        if (selected && selected.id === riderId) {
          selected.account_status = newStatus;
        }
      })
      .addCase(unsuspendCourierRider.rejected, (state, action) => {
        state.unsuspendingId = null;
        state.unsuspendError =
          action.payload || action.error.message || 'Failed to unsuspend rider';
      });
      
      
    // ── Users List ──
    builder
      .addCase(fetchCourierUsers.pending, (state, action) => {
        state.users.latestRequestId = action.meta.requestId;
        state.users.loading = true;
        state.users.error = null;
      })
      .addCase(fetchCourierUsers.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.users.latestRequestId) return;
        state.users.loading = false;
        state.users.data = action.payload.results;
        state.users.count = action.payload.count;
      })
      .addCase(fetchCourierUsers.rejected, (state, action) => {
        if (action.meta.requestId !== state.users.latestRequestId) return;
        state.users.loading = false;
        state.users.error =
          (action.payload as string) || action.error.message || 'Failed to fetch users';
      });

    // ── Referrals List ──
    builder
      .addCase(fetchCourierReferrals.pending, (state, action) => {
        state.referrals.latestRequestId = action.meta.requestId;
        state.referrals.loading = true;
        state.referrals.error = null;
      })
      .addCase(fetchCourierReferrals.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.referrals.latestRequestId) return;
        state.referrals.loading = false;
        state.referrals.data = action.payload.results;
        state.referrals.count = action.payload.count;
      })
      .addCase(fetchCourierReferrals.rejected, (state, action) => {
        if (action.meta.requestId !== state.referrals.latestRequestId) return;
        state.referrals.loading = false;
        state.referrals.error =
          (action.payload as string) || action.error.message || 'Failed to fetch referrals';
      });
  },
});

export const { setSelectedRider, clearKycStatus, updateRiderInList } = courierSlice.actions;
export default courierSlice.reducer;