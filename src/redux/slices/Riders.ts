import { createSlice } from "@reduxjs/toolkit";
import { Rider } from "../../types/auth";
import { fetchRiders } from "../../api/xhrHelper";

// Page, search and filters live in the URL; this slice only holds the fetched list.
interface RidersState {
  items: Rider[];
  totalCount: number;
  isLoading: boolean;
  error: string | null;
  /** Only the newest request may write results, so a slow older response can't overwrite a newer view. */
  latestRequestId: string | null;
}

const initialState: RidersState = {
  items: [],
  totalCount: 0,
  isLoading: false,
  error: null,
  latestRequestId: null,
};

const ridersSlice = createSlice({
  name: "riders",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchRiders.pending, (state, action) => {
        state.isLoading = true;
        state.error = null;
        state.latestRequestId = action.meta.requestId;
      })
      .addCase(fetchRiders.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.latestRequestId) return;
        state.isLoading = false;
        state.items = action.payload.results;
        state.totalCount = action.payload.count;
      })
      .addCase(fetchRiders.rejected, (state, action) => {
        if (action.meta.requestId !== state.latestRequestId) return;
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export default ridersSlice.reducer;
