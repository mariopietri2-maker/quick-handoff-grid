-- Admin-only way to set a menu item's photo (used by the "import photos" tool).
-- Runs as definer to pass RLS (only store owners have UPDATE on menu_items), but
-- checks the caller is an admin; auth.uid() stays the caller, so the existing
-- trg_menu_items_image_admin guard still applies.
CREATE OR REPLACE FUNCTION public.admin_set_menu_item_image(p_item_id uuid, p_image_url text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF p_image_url IS NULL OR p_image_url !~ '^https://' THEN
    RAISE EXCEPTION 'invalid image url';
  END IF;
  UPDATE public.menu_items SET image_url = p_image_url, updated_at = now() WHERE id = p_item_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'menu item not found'; END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_set_menu_item_image(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_menu_item_image(uuid, text) TO authenticated;
