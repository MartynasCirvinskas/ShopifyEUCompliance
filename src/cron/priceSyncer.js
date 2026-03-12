const cron = require('node-cron');
const { db } = require('../db');
const { syncShopPrices } = require('../services/priceTracker');

/**
 * Daily price sync — runs at 03:00 UTC for all active shops.
 * Records today's prices so we have a complete 30-day history.
 */
function startCron() {
  // Run at 03:00 UTC daily
  cron.schedule('0 3 * * *', async () => {
    console.log('[cron] Starting daily price sync...');
    const shops = await db.getAllActiveShops();
    console.log(`[cron] Syncing ${shops.length} shops`);

    // Process shops in small batches to avoid rate limits
    const BATCH = 5;
    for (let i = 0; i < shops.length; i += BATCH) {
      const batch = shops.slice(i, i + BATCH);
      await Promise.allSettled(
        batch.map(({ shop_domain, access_token }) =>
          syncShopPrices(shop_domain, access_token)
            .catch(err => console.error(`[cron] Failed ${shop_domain}:`, err.message))
        )
      );
      // Small delay between batches to be nice to Shopify API
      if (i + BATCH < shops.length) {
        await new Promise(r => setTimeout(r, 2000));
      }
    }

    console.log('[cron] Daily price sync complete');
  });

  console.log('⏰ Price sync cron scheduled (daily at 03:00 UTC)');
}

module.exports = { startCron };
