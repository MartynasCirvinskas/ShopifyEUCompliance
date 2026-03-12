const { db } = require('../db');
const { shopifyClient } = require('./shopifyApi');

/**
 * Sync all product prices for a single shop.
 * Called: on install (initial), daily via cron, on product/update webhook.
 */
async function syncShopPrices(shopDomain, accessToken) {
  const client = shopifyClient(shopDomain, accessToken);
  let productCount = 0;
  let variantCount = 0;

  try {
    // Get shop currency
    const shopInfo = await client.getShopInfo();
    const currency = shopInfo.currency || 'EUR';

    // Stream through all products
    for await (const product of client.getAllProducts()) {
      productCount++;
      for (const variant of product.variants || []) {
        const price = parseFloat(variant.price);
        const compareAtPrice = variant.compare_at_price ? parseFloat(variant.compare_at_price) : null;

        if (!isNaN(price) && price > 0) {
          await db.recordPrice({
            shopDomain,
            productId: product.id,
            variantId: variant.id,
            productTitle: product.title,
            variantTitle: variant.title !== 'Default Title' ? variant.title : null,
            price,
            compareAtPrice,
            currency,
          });
          variantCount++;
        }
      }
    }

    await db.updateSyncState(shopDomain, productCount);
    console.log(`[priceTracker] ${shopDomain}: synced ${productCount} products, ${variantCount} variants`);
    return { productCount, variantCount };
  } catch (err) {
    console.error(`[priceTracker] Error syncing ${shopDomain}:`, err.message);
    throw err;
  }
}

/**
 * Handle a product webhook (product/updated) — re-sync just that product.
 */
async function syncSingleProduct(shopDomain, accessToken, product) {
  const shopInfo = await shopifyClient(shopDomain, accessToken).getShopInfo();
  const currency = shopInfo?.currency || 'EUR';

  for (const variant of product.variants || []) {
    const price = parseFloat(variant.price);
    const compareAtPrice = variant.compare_at_price ? parseFloat(variant.compare_at_price) : null;

    if (!isNaN(price) && price > 0) {
      await db.recordPrice({
        shopDomain,
        productId: product.id,
        variantId: variant.id,
        productTitle: product.title,
        variantTitle: variant.title !== 'Default Title' ? variant.title : null,
        price,
        compareAtPrice,
        currency,
      });
    }
  }
}

/**
 * Generate the price data JSON served to the storefront widget.
 * Returns { variantId: { lowest30d, currency } }
 */
async function getPriceDataForStorefront(shopDomain) {
  const prices = await db.getAllLowestPrices(shopDomain);
  const result = {};
  for (const row of prices) {
    result[row.variant_id] = {
      l: parseFloat(row.lowest_30d), // lowest in 30d
    };
  }
  return result;
}

module.exports = { syncShopPrices, syncSingleProduct, getPriceDataForStorefront };
