import { createSlice } from "@reduxjs/toolkit";
import { fetchRideRequests, fetchRideRequestDetails } from "../../api/xhrHelper";
import { RideRequestDetail, RideRequestList } from "../../types/common.types";

// Page, search and filters live in the URL; this slice only holds the fetched data.
interface RideRequestsState {
  items: RideRequestList[];
  totalCount: number;
  isLoading: boolean;
  selectedRequest: RideRequestDetail | null;
  isDetailLoading: boolean;
  error: string | null;
  /** Only the newest list request may write results, so a slow older response can't overwrite a newer view. */
  latestRequestId: string | null;
}

const initialState: RideRequestsState = {
  items: [],
  totalCount: 0,
  isLoading: false,
  selectedRequest: null,
  isDetailLoading: false,
  error: null,
  latestRequestId: null,
};

const rideRequestsSlice = createSlice({
  name: "rideRequests",
  initialState,
  reducers: {
    clearSelectedRequest: (state) => {
      state.selectedRequest = null;
    },
  },
  extraReducers: (builder) => {
    // Fetch all Ride Requests
    builder
      .addCase(fetchRideRequests.pending, (state, action) => {
        state.isLoading = true;
        state.error = null;
        state.latestRequestId = action.meta.requestId;
      })
      .addCase(fetchRideRequests.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.latestRequestId) return;
        state.isLoading = false;
        state.items = action.payload.results;
        state.totalCount = action.payload.count;
      })
      .addCase(fetchRideRequests.rejected, (state, action) => {
        if (action.meta.requestId !== state.latestRequestId) return;
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Fetch Ride Request Details
    builder
      .addCase(fetchRideRequestDetails.pending, (state) => {
        state.isDetailLoading = true;
        state.error = null;
      })
      .addCase(fetchRideRequestDetails.fulfilled, (state, action) => {
        state.isDetailLoading = false;
        state.selectedRequest = action.payload;
      })
      .addCase(fetchRideRequestDetails.rejected, (state, action) => {
        state.isDetailLoading = false;
        state.error = action.payload as string;
      });
  },
});

export const { clearSelectedRequest } = rideRequestsSlice.actions;
export default rideRequestsSlice.reducer;