import { supabase } from '@/integrations/supabase/client';

/**
 * Everything on a store row except what it pays Fresh2GO. Those terms are not readable from the table:
 * the store itself and admins get them from store_terms(). So `select('*')` on stores fails on purpose.
 */
export const STORE_COLUMNS =
  'id,owner_id,name,address,latitude,longitude,phone,image_url,is_active,busy_mode,prep_buffer_minutes,created_at,updated_at,' +
  'suspension_reason,suspended_at,opening_hours,holiday_dates,ext_billing_mode,promotion_status,promotion_starts_at,promotion_ends_at,' +
  'promotion_amount_paid,promotion_requested_at,promotion_approved_by,covers_delivery_fee,afm,doy,kad,legal_name,tagline,promo_badge,' +
  'cover_image_url,highlight_color,store_role,fulfilment_mode,delivery_fee,delivery_free_min,status_override,min_order_amount,pause_until,' +
  'menu_category_order,stripe_account_id,stripe_payouts_enabled,stripe_details_submitted,pickup_enabled,auto_close_at,' +
  'payout_statement_required,payout_method,delivery_radius_km,delivery_area,delivery_zone_locked,delivery_zone_updated_at';

export type StoreTerms = {
  store_id: string;
  commission_pct: number | null;
  ext_commission_pct: number;
  ext_flat_fee: number;
  ext_margin_pct: number;
  card_fee_mode: string;
};

/** Terms of the stores this user owns (all stores for an admin). */
export async function fetchStoreTerms(): Promise<Map<string, StoreTerms>> {
  const { data } = await (supabase as any).rpc('store_terms');
  return new Map(((data ?? []) as StoreTerms[]).map((t) => [t.store_id, t]));
}

export async function fetchCommission(storeId: string): Promise<number | null> {
  return (await fetchStoreTerms()).get(storeId)?.commission_pct ?? null;
}

/** Adds the terms to rows read from `stores`. */
export function withTerms<T extends { id: string }>(rows: T[], terms: Map<string, StoreTerms>) {
  return rows.map((r) => {
    const { store_id: _id, ...t } = terms.get(r.id) ?? ({} as StoreTerms);
    return { ...r, ...t };
  });
}
