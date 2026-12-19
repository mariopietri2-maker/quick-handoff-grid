-- SECURITY: stores_public is owned by a role that bypasses RLS, is auto-updatable,
-- and anon/authenticated held INSERT/UPDATE/DELETE on it, so anyone with the public
-- key could edit, delete or re-own active stores through /rest/v1/stores_public.
-- No app writes through any view, so all public views become read-only for API roles.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.stores_public, public.basket_health, public.live_chat_conversations,
     public.platform_settings_public, public.store_ratings_public, public.v_pricing_model
  FROM anon, authenticated;

-- Per-store menu category order (apps sort categories by it; unknown go last).
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS menu_category_order text[];

CREATE OR REPLACE VIEW public.stores_public AS
 SELECT id, owner_id, name, address, latitude, longitude, image_url, cover_image_url,
    tagline, promo_badge, highlight_color, is_active, busy_mode, prep_buffer_minutes,
    opening_hours, holiday_dates, promotion_status, promotion_starts_at, promotion_ends_at,
    covers_delivery_fee, delivery_fee, delivery_free_min, min_order_amount, fulfilment_mode,
    created_at, updated_at, status_override, pause_until, menu_category_order
   FROM public.stores
  WHERE is_active = true AND suspended_at IS NULL;

GRANT SELECT ON public.stores_public TO anon, authenticated;
