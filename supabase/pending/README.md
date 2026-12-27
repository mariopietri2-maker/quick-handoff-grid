Database changes that are written and tested (rolled-back trials on the live database) but wait for the owner's approval.
Once applied, a file moves to `supabase/migrations` under its real version number.

- `store_photos.sql`: stores may add photos to their own dishes (needs a separate yes).
