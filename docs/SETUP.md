# Setup, integration testing and deployment

## 0. Quickest way to test everything (no Stripe, no S3, no email account)
```bash
docker compose up -d                 # MongoDB (or use your own MongoDB / Atlas and edit MONGODB_URI)
cd server && cp .env.example .env && npm install
npm run seed:demo                    # SiteGuard, MalwareX + 5 demo products, each with a small downloadable ZIP
npm run dev                          # API on :5000  (keep this terminal open)
# new terminal
cd client && cp .env.example .env && npm install && npm run dev      # site on http://localhost:5173
```
`.env.example` ships with `PAYMENT_MODE=test` and `STORAGE_DRIVER=local`, so:
- **Buy now** opens a built-in *TEST MODE* payment page. Clicking **Pay** creates the order, payment and licence exactly like a real payment (no card, no money). The security code and **Download product** button then appear.
- Downloads are stored in `server/storage/` instead of an S3 bucket. Admin > Products > upload also works with this.
- Verification, reset and receipt emails are printed in the API terminal when `RESEND_API_KEY` is empty.
- Admin account: open **Create account > Admin account** and use the code from `ADMIN_SIGNUP_CODE` in `.env` (example value `dev-admin-code-change-me`), or run `npm run seed:admin`.
- If login or sign-up shows "couldn't reach the server": the API is not running or MongoDB is down. Check `http://localhost:5000/api/health` shows `"db":"connected"`.

**Before going live** set `PAYMENT_MODE=stripe`, `STORAGE_DRIVER=s3` (or keep `local` on a single server with a persistent disk), change/clear `ADMIN_SIGNUP_CODE`, delete or archive the demo products in Admin. The server refuses to start in production with `PAYMENT_MODE=test` or the example admin code.

## 1. Local setup
```bash
cd server && cp .env.example .env && npm install     # fill in the values below
npm run seed:admin        # needs ADMIN_EMAIL / ADMIN_PASSWORD in .env (remove the password afterwards)
npm run seed:products     # only inserts products that don't exist yet
npm run seed:demo-files   # optional: uploads a small sample ZIP for the 5 demo-* products (needs S3_* set)
npm run migrate           # REQUIRED on an existing database: adds a 12-month option to old products and rebuilds changed indexes
npm run dev               # API on :5000
cd ../client && npm install && npm run dev            # site on :5173 (proxies /api to :5000)
```
Secrets: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` for JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, LICENSE_HASH_PEPPER and LICENSE_ENCRYPTION_KEY (four different values).
**Never change LICENSE_HASH_PEPPER after launch** (existing keys stop validating). Losing LICENSE_ENCRYPTION_KEY stops owners re-viewing keys.

## 2. Credentials you must provide
| Service | What to create | Env vars |
|---|---|---|
| Stripe | Account + API key. Webhook endpoint `https://<api>/api/webhooks/stripe` with the 5 events listed in `.env.example`. | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| Resend | API key + a verified sending domain | `RESEND_API_KEY`, `EMAIL_FROM`, `SUPPORT_EMAIL` |
| S3-compatible bucket | **Private** bucket, access key limited to that bucket, CORS (below) | `S3_*` |

**Bucket CORS** (needed so the admin's browser can upload directly; downloads never use the browser to storage in `proxy` mode):
```json
[{"AllowedOrigins":["https://your-site.com"],"AllowedMethods":["PUT"],"AllowedHeaders":["*"],"MaxAgeSeconds":600}]
```
Keep "block all public access" ON. The API is the only thing that can read objects.

## 3. Real integration test (Stripe test mode)
1. `stripe listen --forward-to localhost:5000/api/webhooks/stripe` and put the printed `whsec_...` in `.env`; restart the API.
2. Register a customer (check the inbox, or the API console in dev when no Resend key is set), log in as admin, **Admin > Products & pricing**: set durations/prices, upload a ZIP to MalwareX, set the SiteGuard access URL.
3. As the customer click **Buy now**, pick 1 month, pay with card `4242 4242 4242 4242` (any future date/CVC).
4. You land on **/checkout/success**: "Confirming..." then the code appears only after the webhook is verified. Check expiry = payment date + 1 month.
5. Click **Download product** (or Open application). Replay the link: it is refused (single use). 
6. Admin > Orders shows the paid order, transaction id and receipt-email status; Admin > Licences shows the code, dates and download history. Resend the receipt from Orders.
7. Check the receipt email arrived once. Re-deliver the event in the Stripe dashboard: nothing is duplicated (one payment, one licence, one email).
8. Expiry: Admin > Licences > Manage > **Extend** works; to test expiry set `expiresAt` in the past in MongoDB: downloads/access return 403 immediately and the hourly job sets status `expired` and sends the notice.
9. Declined card `4000 0000 0000 0002` and a cancelled checkout leave no licence.
10. Dashboard refund of the payment revokes the licence (`charge.refunded`).

## 4. Production deployment checklist
- `NODE_ENV=production` (the server refuses default dev secrets), HTTPS everywhere, `CLIENT_URL` and `CORS_ORIGINS` set to the real site origin(s).
- API and site on the same registrable domain (e.g. `cyantra.com` and `api.cyantra.com`) so the SameSite=Lax auth cookies work; set `COOKIE_DOMAIN=.cyantra.com` and client `VITE_API_URL=https://api.cyantra.com/api`.
- Reverse proxy must pass the raw request body unchanged to `/api/webhooks/stripe` and set `X-Forwarded-For` (the app trusts one proxy).
- Run `npm run migrate` once per release; back up MongoDB before.
- Use a MongoDB replica set/Atlas, a scheduled backup, and monitor `Admin > Overview > receipt emails failed`.
- Run one instance, or leave `JOBS_ENABLED=true` on several: all job writes are conditional, so overlapping runs are safe.
- Rotate Stripe/Resend/S3 keys if they ever leak; switch Stripe to live keys and register a **live** webhook secret.

## 5. Security notes
- Prices come from the database only; the browser sends product + months.
- A licence exists only after a signature-verified webhook whose amount and currency match the order.
- Keys: SHA-256+pepper hash for verification; AES-256-GCM copy so the signed-in owner (and admins, audited) can view it; shown in the receipt email.
- Downloads: authenticated, single-use 5-minute token (hashed in DB), licence/expiry/availability re-checked at issue and at use, streamed by the API, history kept 2 years.
- Rate limits on auth, key reveal, checkout and device activation. Admin actions are written to the append-only audit log.
- PayPal: implement `PaymentProvider` (see `services/payments/`) and mount a second webhook; orders/payments already carry a `provider` field.

## 6. Admin: login, adding and removing products
- Log in at **/login → "Admin login" tab** (or open `/admin/login`). Only accounts with role `admin` get in (create one with `npm run seed:admin`).
- **Admin → Products & pricing → Add product**: name, description, features, image URL, platforms, delivery type and prices. With "Publish now" ticked the product shows on the public Products page immediately (the site reads products live from the database).
- Each product has a **Show on website** switch (hide/show without deleting), **Edit details**, pricing, file upload and **Remove**.
- **Remove** deletes a product that has never been sold (and its stored files). If customers have bought it, it is **archived** instead (hidden from the site, existing customers keep their licences).

### Creating an admin account from the sign-up page
On **Create account** there are two tabs: **User account** and **Admin account**. The admin tab needs an *admin registration code*: set `ADMIN_SIGNUP_CODE` (min 12 characters) in `server/.env` and give that code only to people who should be admins. If the variable is empty, admin sign-up is switched off. Once your admins exist, clear it and restart. (Without a code, anyone on the internet could make themselves an administrator and see every customer's orders and licence keys.)

## 7. How licence expiry works (what the customer paid for = how long it works)
- The length the customer picks (1/3/6/12/24 months or custom) is stored on the **licence** as `expiresAt`, set by the server when the verified payment arrives. The browser never decides it.
- **Hosted/download access:** every download link and access request re-checks `expiresAt` on the server (`isUsable`), so a licence stops working the moment it expires, even if the hourly job has not marked it `expired` yet.
- **Installed software:** the app asks the API `POST /api/licenses/activate` once (key + device id) and then `POST /api/licenses/validate` on start-up and periodically. Both reject expired, revoked or unknown keys with 403, so the installed copy must be online to keep running. Limit per licence = `activationLimit` devices.
- **Renewal:** Admin > Licences > Extend (or a new purchase) moves `expiresAt` forward; the installed app picks it up on its next `validate`.
- Not included: an offline, signed licence token for installs that must run without internet. Add one if you need it.
