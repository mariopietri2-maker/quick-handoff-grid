-- Applied to production 2026-12-22 (migration stores_public_pickup_autoclose).
-- The Android app selects pickup_enabled and auto_close_at from stores_public; without them every
-- full store request failed with 400 and the app fell back to an older column list.
CREATE OR REPLACE VIEW public.stores_public AS
 SELECT id, owner_id, name, address, latitude, longitude, image_url, cover_image_url, tagline, promo_badge,
    highlight_color, is_active, busy_mode, prep_buffer_minutes, opening_hours, holiday_dates, promotion_status,
    promotion_starts_at, promotion_ends_at, covers_delivery_fee, delivery_fee, delivery_free_min, min_order_amount,
    fulfilment_mode, created_at, updated_at, status_override, pause_until, menu_category_order,
    pickup_enabled, auto_close_at
   FROM public.stores
  WHERE is_active = true AND suspended_at IS NULL;
