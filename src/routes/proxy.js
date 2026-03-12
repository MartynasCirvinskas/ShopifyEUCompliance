/**
 * Shopify App Proxy routes — /a/eu-compliance/*
 * These routes are publicly accessible (Shopify proxies them from the storefront).
 * All responses must be JSON or Liquid-compatible.
 */
const express = require('express');
const router = express.Router();
const { db } = require('../db');
const { getPriceDataForStorefront } = require('../services/priceTracker');

// GET /a/eu-compliance/config.json
// Called by the widget.js to get shop settings + price data
router.get('/config.json', async (req, res) => {
  const shopDomain = req.query.shop;
  if (!shopDomain) return res.status(400).json({ error: 'missing shop' });

  try {
    const shop = await db.getShop(shopDomain);
    if (!shop) return res.status(404).json({ error: 'not found' });

    const prices = await getPriceDataForStorefront(shopDomain);

    // Only expose safe config fields to the frontend (no secrets)
    res.json({
      config: {
        omnibus_enabled: shop.omnibus_enabled,
        omnibus_label: shop.omnibus_label,
        omnibus_label_color: shop.omnibus_label_color,
        omnibus_show_savings: shop.omnibus_show_savings,
        cookie_enabled: shop.cookie_enabled,
        cookie_position: shop.cookie_position,
        cookie_bg_color: shop.cookie_bg_color,
        cookie_text_color: shop.cookie_text_color,
        cookie_button_color: shop.cookie_button_color,
        cookie_text: shop.cookie_text,
        cookie_button_text: shop.cookie_button_text,
        cookie_decline_text: shop.cookie_decline_text,
        cookie_show_decline: shop.cookie_show_decline,
        cookie_privacy_url: shop.cookie_privacy_url,
        vat_enabled: shop.vat_enabled,
        vat_rate: shop.vat_rate,
        vat_label: shop.vat_label,
        currency: 'EUR',
      },
      prices,
    });
  } catch (err) {
    console.error('[proxy] config error:', err.message);
    res.status(500).json({ error: 'server error' });
  }
});

module.exports = router;
