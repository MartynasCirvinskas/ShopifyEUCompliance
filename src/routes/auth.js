const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const axios = require('axios');
const { db } = require('../db');
const { syncShopPrices } = require('../services/priceTracker');
const { installScriptTag } = require('../services/scriptTagManager');

const { SHOPIFY_API_KEY, SHOPIFY_API_SECRET, HOST } = process.env;
const SCOPES = process.env.SHOPIFY_SCOPES || 'read_products,write_script_tags';

router.get('/install', (req, res) => {
  const { shop } = req.query;
  if (!shop) return res.status(400).send('Missing shop');

  const state = crypto.randomBytes(16).toString('hex');
  const redirectUri = `${HOST}/auth/callback`;

  const url = `https://${shop}/admin/oauth/authorize` +
    `?client_id=${SHOPIFY_API_KEY}` +
    `&scope=${SCOPES}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&state=${state}`;

  res.cookie('shopify_state', state, { httpOnly: true, secure: true, sameSite: 'Lax' });
  res.redirect(url);
});

router.get('/callback', async (req, res) => {
  const { shop, code, state, hmac } = req.query;

  if (state !== req.cookies?.shopify_state) {
    return res.status(403).send('CSRF check failed');
  }

  const params = Object.entries(req.query)
    .filter(([k]) => k !== 'hmac')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');

  const digest = crypto.createHmac('sha256', SHOPIFY_API_SECRET).update(params).digest('hex');
  if (digest !== hmac) return res.status(403).send('HMAC validation failed');

  try {
    const { data } = await axios.post(`https://${shop}/admin/oauth/access_token`, {
      client_id: SHOPIFY_API_KEY,
      client_secret: SHOPIFY_API_SECRET,
      code,
    });

    const accessToken = data.access_token;
    await db.upsertShop(shop, accessToken);

    // Register webhooks
    await registerWebhooks(shop, accessToken);

    // Install script tag
    await installScriptTag(shop, accessToken);

    // Kick off initial price sync in background
    setImmediate(() => syncShopPrices(shop, accessToken).catch(console.error));

    console.log(`✅ Installed: ${shop}`);
    res.redirect(`${HOST}/dashboard?shop=${shop}`);
  } catch (err) {
    console.error('Auth error:', err.message);
    res.status(500).send('Installation failed. Please try again.');
  }
});

async function registerWebhooks(shop, accessToken) {
  const webhooks = [
    { topic: 'products/update', address: `${HOST}/webhooks/product-update` },
    { topic: 'app/uninstalled',  address: `${HOST}/webhooks/uninstall` },
  ];

  for (const wh of webhooks) {
    try {
      await axios.post(
        `https://${shop}/admin/api/2024-01/webhooks.json`,
        { webhook: { ...wh, format: 'json' } },
        { headers: { 'X-Shopify-Access-Token': accessToken } }
      );
    } catch (err) {
      if (err.response?.status !== 422) { // 422 = already exists
        console.warn(`Webhook warning (${wh.topic}):`, err.message);
      }
    }
  }
}

module.exports = router;
