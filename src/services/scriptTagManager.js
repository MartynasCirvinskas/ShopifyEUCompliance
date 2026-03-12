const { shopifyClient } = require('./shopifyApi');
const { db } = require('../db');

const { HOST } = process.env;

/**
 * Install our script tag into the merchant's storefront.
 * The script loads the widget JS which reads price data from our App Proxy.
 */
async function installScriptTag(shopDomain, accessToken) {
  const client = shopifyClient(shopDomain, accessToken);

  // Remove any existing script tags from us first (clean install)
  const existing = await client.getScriptTags();
  for (const tag of existing) {
    if (tag.src?.includes(HOST)) {
      await client.deleteScriptTag(tag.id).catch(() => {});
    }
  }

  // Install fresh script tag
  const scriptTag = await client.createScriptTag(`${HOST}/widget.js`);

  // Save script tag ID so we can remove it on uninstall
  await db.updateShopSettings(shopDomain, { script_tag_id: scriptTag.id });

  console.log(`[scriptTag] Installed for ${shopDomain}, id=${scriptTag.id}`);
  return scriptTag;
}

/**
 * Remove our script tag when the app is uninstalled.
 */
async function removeScriptTag(shopDomain, accessToken, scriptTagId) {
  if (!scriptTagId) return;
  const client = shopifyClient(shopDomain, accessToken);
  try {
    await client.deleteScriptTag(scriptTagId);
    console.log(`[scriptTag] Removed from ${shopDomain}`);
  } catch (err) {
    console.warn(`[scriptTag] Could not remove from ${shopDomain}:`, err.message);
  }
}

module.exports = { installScriptTag, removeScriptTag };
