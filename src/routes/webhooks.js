const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { db } = require('../db');
const { syncSingleProduct } = require('../services/priceTracker');
const { removeScriptTag } = require('../services/scriptTagManager');

function verifyHmac(req) {
  const hmac = req.headers['x-shopify-hmac-sha256'];
  if (!hmac) return false;
  const digest = crypto
    .createHmac('sha256', process.env.SHOPIFY_API_SECRET)
    .update(req.rawBody || '')
    .digest('base64');
  return crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(hmac));
}

const rawBody = express.raw({ type: 'application/json' });

// Product updated — re-record current price immediately
router.post('/product-update', rawBody, async (req, res) => {
  if (!verifyHmac(req)) return res.status(401).send('Unauthorized');

  const shopDomain = req.headers['x-shopify-shop-domain'];
  res.status(200).send('ok');

  setImmediate(async () => {
    try {
      const product = JSON.parse(req.body.toString());
      const shop = await db.getShop(shopDomain);
      if (!shop) return;
      await syncSingleProduct(shopDomain, shop.access_token, product);
      console.log(`[webhook] Price updated: ${shopDomain} / ${product.title}`);
    } catch (err) {
      console.error('[webhook] product-update error:', err.message);
    }
  });
});

// App uninstalled
router.post('/uninstall', rawBody, async (req, res) => {
  if (!verifyHmac(req)) return res.status(401).send('Unauthorized');
  const shopDomain = req.headers['x-shopify-shop-domain'];
  res.status(200).send('ok');

  setImmediate(async () => {
    try {
      const shop = await db.getShop(shopDomain);
      if (shop) {
        await removeScriptTag(shopDomain, shop.access_token, shop.script_tag_id);
      }
      await db.deactivateShop(shopDomain);
      console.log(`🗑 Uninstalled: ${shopDomain}`);
    } catch (err) {
      console.error('[webhook] uninstall error:', err.message);
    }
  });
});

module.exports = router;
