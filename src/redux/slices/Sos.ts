import { createSlice } from "@reduxjs/toolkit";
import { loadSosIncidents } from "../../api/xhrHelper";
import { SosState } from "../../types/common.types";

const initialState: SosState = {
  items: [],
  count: 0,
  status: "idle",
  error: null,
  latestRequestId: null,
};

const sosSlice = createSlice({
  name: "sos",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loadSosIncidents.pending, (state, action) => {
        state.status = "loading";
        state.error = null;
        state.latestRequestId = action.meta.requestId;
      })
      .addCase(loadSosIncidents.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.latestRequestId) return;
        state.status = "succeeded";
        state.items = action.payload.results;
        state.count = action.payload.count;
      })
      .addCase(loadSosIncidents.rejected, (state, action) => {
        if (action.meta.requestId !== state.latestRequestId) return;
        state.status = "failed";
        state.error = action.payload as string;
      });
  },
});

export default sosSlice.reducer;
