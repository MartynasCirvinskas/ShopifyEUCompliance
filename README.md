# 🇪🇺 EU Compliance for Shopify

> Omnibus Directive price history badge + GDPR cookie consent — everything EU merchants legally need in one app.

## Why This Exists

EU merchants are **legally required** to show the lowest price from the last 30 days when displaying a discounted price. This is the **EU Omnibus Directive 2021/2161**, in force since January 2023. Fines for non-compliance can reach €50,000+ in some member states.

Additionally, GDPR requires explicit cookie consent banners for all EU visitors.

One app. Full compliance.

---

## Features

### 📉 Omnibus Price Badge
- **Tracks price history daily** for every product variant via Shopify Admin API
- **Fires on product updates** (webhook) — price change is recorded instantly
- **Widget injected via Script Tag** — works with Dawn, Debut, and 95%+ of themes
- Displays: _"Lowest price in last 30 days: €24.99"_
- Optional: show savings percentage badge
- Fully customizable label text, color, position
- **Smart**: only shows when current price is above the 30-day low (no false claims)

### 🍪 GDPR Cookie Consent Banner
- First-visit banner with Accept / Decline buttons
- Remembers choice for 1 year (cookie)
- Fully customizable: position, colors, text, privacy link
- Lightweight (~2KB) — no analytics, no third-party trackers

### 📊 Merchant Dashboard
- See sync status, last sync time, product count
- Trigger manual re-sync
- Live preview of badge label
- All settings saved per-shop

---

## Setup

```bash
git clone https://github.com/MartynasCirvinskas/ShopifyEUCompliance
cd ShopifyEUCompliance
npm install
cp .env.example .env
# Fill in SHOPIFY_API_KEY, SHOPIFY_API_SECRET, DATABASE_URL, HOST
npm run setup-db
npm run dev
```

### Shopify Partner Setup
1. Create app at partners.shopify.com
2. Set App URL + Redirect URL to your HOST
3. Add App Proxy: subpath `eu-compliance`, proxy URL `https://your-app.fly.dev/a/eu-compliance`
4. Register webhooks: `products/update`, `app/uninstalled`

### Deploy
```bash
fly launch
fly secrets set SHOPIFY_API_KEY=xxx SHOPIFY_API_SECRET=xxx DATABASE_URL=xxx HOST=https://your-app.fly.dev
fly deploy
```

---

## How Omnibus Compliance Works

```
Day 1:   Price recorded → €39.99
Day 5:   Price recorded → €39.99 (no change, still logged)
Day 12:  Merchant runs sale → Price → €29.99
         Widget shows: "Lowest in 30 days: €29.99" ← same = valid
Day 20:  Sale price drops further → €24.99
         Widget shows: "Lowest in 30 days: €24.99" ✅ legally compliant
Day 35:  Day 1 entries fall off 30-day window
         Recalculated from remaining history
```

---

## Monetization

| Plan | Price | Limit |
|------|-------|-------|
| Free | €0 | Up to 50 products |
| Basic | €9/mo | Up to 500 products |
| Pro | €19/mo | Unlimited products + priority support |

EU merchants cannot churn — non-compliance is illegal. Expect very low churn rate.

**Revenue target:** 300 merchants × €12 avg = €3,600/mo. Shopify cut (20%) → **€2,880/mo net**.

---

## Tech Stack

| Layer | Tech |
|-------|------|
| Backend | Node.js + Express |
| Database | PostgreSQL (price history) |
| Hosting | Fly.io — **Amsterdam region** (EU data residency) |
| Script injection | Shopify Script Tag API |
| Real-time price updates | Shopify `products/update` webhook |
| Daily sync | node-cron (03:00 UTC) |
| Widget | Vanilla JS ~8KB — zero dependencies |

---

## License

MIT
