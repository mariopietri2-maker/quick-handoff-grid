# Fresh2GO iPhone app: App Store checklist

The app is code-complete. Everything below needs the **Apple Developer account** (€99/year).

## 1. One-time Apple setup (about 30 minutes)

1. Enroll at https://developer.apple.com/programs/ (as an individual or a company; a company needs a D-U-N-S number).
2. **Certificates, IDs & Profiles → Identifiers → +** → App ID `gr.fresh2go.customer`, with the capability **Push Notifications** turned on.
3. **Keys → +** → name "Fresh2GO APNs", tick **Apple Push Notifications service (APNs)** → download `AuthKey_XXXX.p8` (you can only download it once).
4. **App Store Connect → Users and Access → Integrations → App Store Connect API → +** → role **App Manager** → download that `.p8` too, and note the Key ID and Issuer ID.
5. **App Store Connect → Apps → +** → New App: platform iOS, name **Fresh2GO**, language Greek, bundle id `gr.fresh2go.customer`, SKU `fresh2go-ios`.

## 2. Secrets

**GitHub → repo → Settings → Secrets and variables → Actions:**

| Secret | Value |
|---|---|
| `APPLE_TEAM_ID` | Team ID (Membership page) |
| `ASC_KEY_ID` | App Store Connect API Key ID |
| `ASC_ISSUER_ID` | Issuer ID |
| `ASC_KEY_P8` | full text of the App Store Connect `.p8` file |

**Supabase → Edge Functions → Secrets** (these are for push notifications):

| Secret | Value |
|---|---|
| `APNS_KEY_ID` | APNs key ID (step 3) |
| `APNS_TEAM_ID` | Team ID |
| `APNS_KEY_P8` | full text of the APNs `.p8` file |

## 3. Upload a build

Go to GitHub **Actions → "iOS release (TestFlight / App Store)" → Run workflow** (version 1.0.0).
The build appears in App Store Connect → TestFlight after 10–30 minutes. Install it on your iPhone with the TestFlight app and place one cash order and one card order.

## 4. Store listing (copy/paste)

- **Name:** Fresh2GO
- **Subtitle (30):** Φαγητό στα Ιωάννινα
- **Category:** Food & Drink (secondary: Shopping)
- **Age rating:** 4+ (answer "None" to everything)
- **Price:** Free
- **Privacy policy URL:** https://fresh2go.gr/legal/privacy
- **Support URL:** https://fresh2go.gr
- **Keywords (100):** φαγητό,delivery,ντελίβερι,Ιωάννινα,πίτσα,κρέπα,παραγγελία,takeaway,food,pizza,crepes,Ioannina

**Promotional text:**
Παράγγειλε από τα αγαπημένα σου μαγαζιά στα Ιωάννινα, με μετρητά ή κάρτα.

**Description (Greek):**
Το Fresh2GO φέρνει τα αγαπημένα σου μαγαζιά των Ιωαννίνων στο κινητό σου.

• Δες καταστήματα και μενού με φωτογραφίες και τιμές
• Φτιάξε το δικό σου προϊόν (π.χ. κρέπα) με τα υλικά που θέλεις
• Πλήρωσε με μετρητά στην παράδοση ή με κάρτα
• Παρακολούθησε την παραγγελία σου ζωντανά και λάβε ειδοποιήσεις
• Το κατάστημα αναλαμβάνει την παράδοση

Καλή όρεξη!

**Description (English):**
Fresh2GO brings your favourite Ioannina restaurants to your phone. Browse menus with photos, build your own crepe, pay cash on delivery or by card, and follow your order live with notifications.

**Screenshots:** download the **Fresh2GO-screenshots** artifact from the latest "Build iOS app" run (iPhone 6.9", 1320×2868). Upload them under the 6.9" display size; Apple scales them down for smaller phones.

## 5. App Privacy questions (App Store Connect → App Privacy)

Data collected and **linked to the user**, used only for **App Functionality**, **not used for tracking**:

- Contact info: name, email, phone number, physical address
- Location: precise location (only when the customer taps "use my location")
- Purchases: purchase history
- Identifiers: user ID

Payment cards are entered in Stripe's sheet and never reach Fresh2GO's servers.

## 6. Review notes (App Review Information)

- Sign-in required: **Yes**. Create a test customer from the admin panel (Admin → test account) and enter its email and password here.
- Notes to paste:
  > Fresh2GO is a food ordering marketplace for stores in Ioannina, Greece. Browsing works without an account; an account is needed to order. Stores deliver the orders themselves. Payment is cash on delivery or card through Stripe (physical goods, so not in-app purchase). Accounts can be deleted in Profile → "Διαγραφή λογαριασμού". If no store is open at review time (stores keep local opening hours, Europe/Athens), menus can still be browsed.

## 7. Optional: Apple Pay

1. Create the Merchant ID `merchant.gr.fresh2go` (Identifiers → Merchant IDs).
2. In the Stripe Dashboard → Settings → Payment methods → Apple Pay → iOS certificate, follow the steps (upload the CSR to Apple, then the certificate to Stripe).
3. Add the **Apple Pay** capability to the App ID, set `AppConfig.applePayMerchantID = "merchant.gr.fresh2go"`, and add the `com.apple.developer.in-app-payments` entitlement.

Until then, card payments work without Apple Pay.
