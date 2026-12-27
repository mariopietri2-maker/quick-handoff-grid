-- Stores may add and change photos of their own dishes (until now the button was there but always failed).
-- The upload rule compared the store's NAME with the folder, so it was never true.
ALTER POLICY "Store owners upload item-images" ON storage.objects
  WITH CHECK (bucket_id = 'item-images' AND EXISTS (
    SELECT 1 FROM public.stores s WHERE s.id::text = (storage.foldername(objects.name))[1] AND s.owner_id = auth.uid()));
ALTER POLICY "Store owners update item-images" ON storage.objects
  USING (bucket_id = 'item-images' AND EXISTS (
    SELECT 1 FROM public.stores s WHERE s.id::text = (storage.foldername(objects.name))[1] AND s.owner_id = auth.uid()));

CREATE OR REPLACE FUNCTION public.guard_menu_item_image_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
BEGIN
  IF NEW.image_url IS DISTINCT FROM OLD.image_url
     AND NOT public.has_role(auth.uid(), 'admin')
     -- A store: its own dishes only, and only a photo from its own folder here (or none).
     AND NOT (
       EXISTS (SELECT 1 FROM stores s WHERE s.id = NEW.store_id AND s.owner_id = auth.uid())
       AND (NEW.image_url IS NULL
            OR NEW.image_url LIKE 'https://ojkesspghyqmjmupybva.supabase.co/storage/v1/object/public/item-images/' || NEW.store_id || '/%')
     ) THEN
    RAISE EXCEPTION 'Only admins can change menu item images';
  END IF;
  RETURN NEW;
END;
$fn$;
