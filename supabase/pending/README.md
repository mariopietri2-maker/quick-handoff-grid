Database changes that are written and tested (rolled-back trials on the live database) but wait for the owner's approval.
Once applied, a file moves to `supabase/migrations` under its real version number.

- `points_wallet.sql`: points spent like money at checkout (must be live before Android 1.0.128).
