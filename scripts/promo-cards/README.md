# Moving offer cards

Cards are data, not app code: a new one goes live without an app update (Android 1.0.125+ and the website;
older app versions show the still picture).

**Simple card (admin, no code):** Admin → Customer App → Promo banners → Προσθήκη. Text, a photo, an optional
sticker («ΔΩΡΟ», «−20%») and optional from/until days. The preview on that screen shows the result. The photo zooms and the sticker pops by themselves.

**Special card (like efood's):**
1. Add cut-out pictures to `assets/` and a recipe to `cards/` (copy one of the existing ones). Frame 0 must be the
   complete card, and moving things stay at x >= 690 because the app writes the text over the left side.
2. Add its texts to `cards.json`, then `python3 make.py` (animation), `python3 render.py` (still picture) and
   `python3 render.py preview.mp4` (how it looks in the app). Needs playwright, opencv, numpy, Pillow, ffmpeg.
3. Files land in `public/brand/promos/`. They are cached for a year: change the number in the name (`-m2`) when a card changes.
4. After the deploy, set `animation_url` and `image_url` on the promo in `customer_app_config`, in BOTH `published_config`
   and `draft_config` (the admin screen publishes its draft, so an old draft would bring old cards back).
