import { createSlice } from '@reduxjs/toolkit';
import { loadBanners, addBanner, editBanner, removeBanner, toggleBannerActive } from '../../api/xhrHelper';
import { BannersState } from '../../types/common.types';

// ── Initial state ─────────────────────────────────────────────────────────────
// Page, page size, search and filters live in the URL (see BannerPage).

const initialState: BannersState = {
  list:            [],
  count:           0,
  latestRequestId: null,
  listStatus:      'idle',
  mutateStatus:   'idle',
  error:          null,
  mutateError:    null,
};



// ── Slice ─────────────────────────────────────────────────────────────────────

const bannersSlice = createSlice({
  name: 'banners',
  initialState,
  reducers: {
    clearMutateError(state) {
      state.mutateError  = null;
      state.mutateStatus = 'idle';
    },
  },
  extraReducers: (builder) => {
    builder
      // ── Load list ──
      .addCase(loadBanners.pending, (state, action) => {
        state.listStatus      = 'loading';
        state.error           = null;
        state.latestRequestId = action.meta.requestId;
      })
      .addCase(loadBanners.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.latestRequestId) return;
        state.listStatus = 'succeeded';
        state.list       = action.payload.list;
        state.count      = action.payload.count;
      })
      .addCase(loadBanners.rejected, (state, action) => {
        if (action.meta.requestId !== state.latestRequestId) return;
        state.listStatus = 'failed';
        state.error      = action.payload ?? 'Failed to load banners.';
      })

      // ── Create ──
      .addCase(addBanner.pending, (state) => {
        state.mutateStatus = 'loading';
        state.mutateError  = null;
      })
      .addCase(addBanner.fulfilled, (state, action) => {
        state.mutateStatus = 'succeeded';
        state.list.unshift(action.payload); // prepend new banner
        state.count += 1;
      })
      .addCase(addBanner.rejected, (state, action) => {
        state.mutateStatus = 'failed';
        state.mutateError  = action.payload ?? 'Failed to create banner.';
      })

      // ── Edit ──
      .addCase(editBanner.pending, (state) => {
        state.mutateStatus = 'loading';
        state.mutateError  = null;
      })
      .addCase(editBanner.fulfilled, (state, action) => {
        state.mutateStatus = 'succeeded';
        const idx = state.list.findIndex(b => b.id === action.payload.id);
        if (idx !== -1) state.list[idx] = action.payload;
      })
      .addCase(editBanner.rejected, (state, action) => {
        state.mutateStatus = 'failed';
        state.mutateError  = action.payload ?? 'Failed to update banner.';
      })

      // ── Delete ──
      .addCase(removeBanner.pending, (state) => {
        state.mutateStatus = 'loading';
        state.mutateError  = null;
      })
      .addCase(removeBanner.fulfilled, (state, action) => {
        state.mutateStatus = 'succeeded';
        state.list  = state.list.filter(b => b.id !== action.payload);
        state.count = Math.max(0, state.count - 1);
      })
      .addCase(removeBanner.rejected, (state, action) => {
        state.mutateStatus = 'failed';
        state.mutateError  = action.payload ?? 'Failed to delete banner.';
      })

      // ── Toggle active (optimistic update in list) ──
      .addCase(toggleBannerActive.fulfilled, (state, action) => {
        const idx = state.list.findIndex(b => b.id === action.payload.id);
        if (idx !== -1) state.list[idx] = action.payload;
      });
  },
});

export const { clearMutateError } = bannersSlice.actions;

export default bannersSlice.reducer;
