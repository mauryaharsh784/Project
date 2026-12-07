# Database models

All amounts are integers in minor units (cents). All models have `createdAt`/`updatedAt` except AuditLog (`createdAt` only).

| Model | Purpose | Key constraints |
|---|---|---|
| User | Customers and admins | unique `email`; `passwordHash`, token hashes and `tokenVersion` are `select:false` and stripped from JSON; roles `customer\|admin`; status `active\|suspended` |
| Product | Catalogue | unique `slug` and 4-letter `skuCode` (used in key format `CYAN-SITE-…`); at least one price; default currency must have a price; no duplicate currencies; `deliveryType` `saas\|download`; `licenseDurationDays`, `activationLimit` |
| Order | A purchase | unique `orderNumber`; unique sparse Stripe/PayPal ids; total computed server-side |
| Payment | Verified provider payment | unique `(provider, providerTransactionId)` and `(provider, providerEventId)` so replayed webhooks cannot double-issue; `refunds[]` |
| License | Activation key | `keyHash` unique and `select:false` (raw key never stored); `keyLast4` for masked display; statuses `inactive\|active\|expired\|revoked`; `activationCount ≤ activationLimit` |
| Activation | Device bound to a licence | unique `(license, deviceHash)` prevents duplicate activation; raw device ids never stored |
| Download | Signed download grants | `tokenHash` unique, `select:false`; TTL index purges old records |
| SupportTicket | Contact, demo and support requests | `user` optional for guests; `replies[]` |
| AuditLog | Admin action trail | append-only: update/delete operations throw |
| Subscriber | Newsletter | unique lowercase `email` |

Relationships: User 1─* Order 1─1 Payment · Order 1─* License *─1 Product · License 1─* Activation · User 1─* SupportTicket · AuditLog.actor → User.
