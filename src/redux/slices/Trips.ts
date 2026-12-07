import { createSlice } from "@reduxjs/toolkit";
import { fetchTrips } from "../../api/xhrHelper";
import { Trip } from "../../types/auth";

// Page, page size, search and filters live in the URL (see TripsPage), not here.
interface TripsState {
  items: Trip[];
  totalCount: number;
  isLoading: boolean;
  error: string | null;
  /** requestId of the newest fetch; older responses that arrive late are ignored. */
  latestRequestId: string | null;
}

const initialState: TripsState = {
  items: [],
  totalCount: 0,
  isLoading: false,
  error: null,
  latestRequestId: null,
};

const tripsSlice = createSlice({
  name: "trips",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchTrips.pending, (state, action) => {
        state.isLoading = true;
        state.error = null;
        state.latestRequestId = action.meta.requestId;
      })
      .addCase(fetchTrips.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.latestRequestId) return;
        state.isLoading = false;
        state.items = action.payload.results;
        state.totalCount = action.payload.count;
      })
      .addCase(fetchTrips.rejected, (state, action) => {
        if (action.meta.requestId !== state.latestRequestId) return;
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export default tripsSlice.reducer;
