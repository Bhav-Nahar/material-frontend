import { createSelector, createSlice } from "@reduxjs/toolkit";

/**
 * The products the customer has opened, newest first, persisted in localStorage via the root
 * persist config so the trail survives a refresh.
 *
 * Each entry is a CARD-shaped product -- toCardProduct in lib/product.js builds it from the PDP's
 * data -- so the rail renders it through the same ProductCard as every shelf. The jewelry build's
 * version of this slice picked twenty jewelry fields (reviews, colours, metafields) that no card
 * here reads; storing the payload as-is and keying on handle is the whole job.
 */
const MAX_RECENTLY_VIEWED = 12;

const recentlyViewedSlice = createSlice({
  name: "recentlyViewed",
  initialState: { products: [] },
  reducers: {
    addRecentlyViewed(state, { payload }) {
      if (!payload?.handle) return;
      // Re-viewing a product moves it to the front rather than duplicating it.
      state.products = [
        payload,
        ...state.products.filter((p) => p.handle !== payload.handle),
      ].slice(0, MAX_RECENTLY_VIEWED);
    },
    // The listing block's "Clear" -- a trail is the shopper's, and they can wipe it.
    clearRecentlyViewed(state) {
      state.products = [];
    },
  },
});

export const { addRecentlyViewed, clearRecentlyViewed } = recentlyViewedSlice.actions;

/**
 * The trail, minus anything that is not a card this build wrote. localStorage is per ORIGIN, and
 * the jewelry build persists to the same `persist:root` key -- so on a shared origin (both on
 * localhost:3000) its entries rehydrate here with `images` as objects, which ProductCard turns
 * into `[object Object]` React keys and empty `src`s. Read-time, not a persist migrate: migrate
 * only runs when the stored version differs, and a stale entry can arrive with ours.
 */
const isCard = (p) =>
  typeof p?.handle === "string" &&
  Array.isArray(p.images) &&
  p.images.every((src) => typeof src === "string" && src);

export const selectRecentlyViewed = createSelector(
  (state) => state.recentlyViewed?.products,
  (products) => (Array.isArray(products) ? products.filter(isCard) : [])
);

export default recentlyViewedSlice.reducer;
