const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const db = {
  async getShop(shopDomain) {
    const { rows } = await pool.query(
      'SELECT * FROM shops WHERE shop_domain = $1 AND active = true',
      [shopDomain]
    );
    return rows[0] || null;
  },

  async upsertShop(shopDomain, accessToken) {
    const { rows } = await pool.query(`
      INSERT INTO shops (shop_domain, access_token)
      VALUES ($1, $2)
      ON CONFLICT (shop_domain) DO UPDATE SET
        access_token = EXCLUDED.access_token,
        active = true,
        uninstalled_at = NULL
      RETURNING *
    `, [shopDomain, accessToken]);
    return rows[0];
  },

  async updateShopSettings(shopDomain, settings) {
    const fields = Object.keys(settings);
    const values = Object.values(settings);
    const setClause = fields.map((f, i) => `${f} = $${i + 2}`).join(', ');
    const { rows } = await pool.query(
      `UPDATE shops SET ${setClause} WHERE shop_domain = $1 RETURNING *`,
      [shopDomain, ...values]
    );
    return rows[0];
  },

  async deactivateShop(shopDomain) {
    await pool.query(`
      UPDATE shops SET active = false, uninstalled_at = NOW()
      WHERE shop_domain = $1
    `, [shopDomain]);
  },

  // Price history
  async recordPrice({ shopDomain, productId, variantId, productTitle, variantTitle, price, compareAtPrice, currency }) {
    await pool.query(`
      INSERT INTO price_history
        (shop_domain, product_id, variant_id, product_title, variant_title, price, compare_at_price, currency)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    `, [shopDomain, productId, variantId, productTitle, variantTitle, price, compareAtPrice, currency || 'EUR']);
  },

  // Get lowest price in the last 30 days for a variant
  async getLowestPrice30d(shopDomain, variantId) {
    const { rows } = await pool.query(`
      SELECT MIN(price) as lowest_price, MAX(price) as highest_price
      FROM price_history
      WHERE shop_domain = $1
        AND variant_id = $2
        AND recorded_at > NOW() - INTERVAL '30 days'
    `, [shopDomain, variantId]);
    return rows[0];
  },

  // Get lowest prices for ALL variants of a shop (for the storefront widget)
  async getAllLowestPrices(shopDomain) {
    const { rows } = await pool.query(`
      SELECT
        variant_id,
        product_id,
        MIN(price) as lowest_30d,
        MAX(recorded_at) as last_seen
      FROM price_history
      WHERE shop_domain = $1
        AND recorded_at > NOW() - INTERVAL '30 days'
      GROUP BY variant_id, product_id
    `, [shopDomain]);
    return rows;
  },

  // Get price history for a specific product (dashboard view)
  async getProductPriceHistory(shopDomain, productId) {
    const { rows } = await pool.query(`
      SELECT variant_id, variant_title, price, compare_at_price, recorded_at
      FROM price_history
      WHERE shop_domain = $1 AND product_id = $2
      ORDER BY recorded_at DESC
      LIMIT 200
    `, [shopDomain, productId]);
    return rows;
  },

  async updateSyncState(shopDomain, productCount) {
    await pool.query(`
      INSERT INTO sync_state (shop_domain, last_synced_at, product_count)
      VALUES ($1, NOW(), $2)
      ON CONFLICT (shop_domain) DO UPDATE SET
        last_synced_at = NOW(), product_count = $2
    `, [shopDomain, productCount]);
  },

  async getAllActiveShops() {
    const { rows } = await pool.query(`
      SELECT shop_domain, access_token FROM shops WHERE active = true
    `);
    return rows;
  },
};

module.exports = { db, pool };
