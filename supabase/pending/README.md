Database changes that are written and tested (rolled-back trials on the live database) but wait for the owner's approval.
Once applied, a file moves to `supabase/migrations` under its real version number.

- `store_alerts_and_allergens.sql`: keys for store notifications, test notification, expiry of undelivered store messages, `allergens_confirmed_at`, admin-only call roles.
- `store_photos.sql`: stores may add photos to their own dishes (needs a separate yes).
