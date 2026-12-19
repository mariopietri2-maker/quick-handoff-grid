# Fresh2GO for iPhone (SwiftUI)

Native iOS customer app. Same backend (Supabase), same prices and ordering rules as the
Android app and fresh2go.gr.

- `project.yml` — XcodeGen spec (the `.xcodeproj` is generated, not committed)
- `Fresh2GO/Data` — Supabase client, models, every backend call, opening hours, location
- `Fresh2GO/App` — app entry, `AppModel` (session, stores, menu, cart, fees, checkout)
- `Fresh2GO/Views` — screens

Build: `brew install xcodegen && cd native-ios && xcodegen generate && open Fresh2GO.xcodeproj`
CI: `.github/workflows/build-ios.yml` compiles an unsigned simulator build on every change.

Phase 1 (this): sign-in, stores, menus (live), options, cart, cash checkout, order tracking.
Phase 2: card payments (Stripe), push notifications, address map, account deletion.
Phase 3: signing + TestFlight/App Store (needs Apple Developer account).
