import { createSlice } from "@reduxjs/toolkit";
import { Driver } from "../../types/auth";
import { fetchDrivers } from "../../api/xhrHelper";

// Page, search and filters live in the URL this slice only holds the fetched list.
interface DriversState {
  items: Driver[];
  totalCount: number;
  isLoading: boolean;
  error: string | null;
  /** Only the newest request may write results, so a slow older response can't overwrite a newer view. */
  latestRequestId: string | null;
}

const initialState: DriversState = {
  items: [],
  totalCount: 0,
  isLoading: false,
  error: null,
  latestRequestId: null,
};

const driversSlice = createSlice({
  name: "drivers",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchDrivers.pending, (state, action) => {
        state.isLoading = true;
        state.error = null;
        state.latestRequestId = action.meta.requestId;
      })
      .addCase(fetchDrivers.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.latestRequestId) return;
        state.isLoading = false;
        state.items = action.payload.results;
        state.totalCount = action.payload.count;
      })
      .addCase(fetchDrivers.rejected, (state, action) => {
        if (action.meta.requestId !== state.latestRequestId) return;
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export default driversSlice.reducer;
