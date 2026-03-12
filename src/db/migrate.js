const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Shops — installed merchants and their settings
    await client.query(`
      CREATE TABLE IF NOT EXISTS shops (
        id SERIAL PRIMARY KEY,
        shop_domain VARCHAR(255) UNIQUE NOT NULL,
        access_token TEXT NOT NULL,
        plan VARCHAR(50) DEFAULT 'free',
        active BOOLEAN DEFAULT true,
        installed_at TIMESTAMPTZ DEFAULT NOW(),
        uninstalled_at TIMESTAMPTZ,

        -- Omnibus settings
        omnibus_enabled BOOLEAN DEFAULT true,
        omnibus_label VARCHAR(100) DEFAULT 'Lowest price in last 30 days',
        omnibus_label_color VARCHAR(20) DEFAULT '#555555',
        omnibus_show_savings BOOLEAN DEFAULT true,

        -- Cookie consent settings
        cookie_enabled BOOLEAN DEFAULT false,
        cookie_position VARCHAR(20) DEFAULT 'bottom',
        cookie_bg_color VARCHAR(20) DEFAULT '#1a1a2e',
        cookie_text_color VARCHAR(20) DEFAULT '#ffffff',
        cookie_button_color VARCHAR(20) DEFAULT '#6C63FF',
        cookie_text TEXT DEFAULT 'We use cookies to enhance your experience. By continuing to visit this site you agree to our use of cookies.',
        cookie_button_text VARCHAR(100) DEFAULT 'Accept',
        cookie_decline_text VARCHAR(100) DEFAULT 'Decline',
        cookie_show_decline BOOLEAN DEFAULT true,
        cookie_privacy_url VARCHAR(500),

        -- VAT display settings
        vat_enabled BOOLEAN DEFAULT false,
        vat_rate DECIMAL(5,2) DEFAULT 21.00,
        vat_label VARCHAR(50) DEFAULT 'incl. VAT',

        script_tag_id BIGINT
      );
    `);

    // Price history — every price change recorded
    await client.query(`
      CREATE TABLE IF NOT EXISTS price_history (
        id SERIAL PRIMARY KEY,
        shop_domain VARCHAR(255) NOT NULL,
        product_id BIGINT NOT NULL,
        variant_id BIGINT NOT NULL,
        product_title TEXT,
        variant_title TEXT,
        price DECIMAL(12,2) NOT NULL,
        compare_at_price DECIMAL(12,2),
        currency VARCHAR(10) DEFAULT 'EUR',
        recorded_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS price_history_shop_product ON price_history(shop_domain, product_id, variant_id);
      CREATE INDEX IF NOT EXISTS price_history_recorded ON price_history(recorded_at);
    `);

    // Price sync log — when we last synced each shop
    await client.query(`
      CREATE TABLE IF NOT EXISTS sync_state (
        shop_domain VARCHAR(255) PRIMARY KEY,
        last_synced_at TIMESTAMPTZ,
        product_count INT DEFAULT 0
      );
    `);

    await client.query('COMMIT');
    console.log('✅ Migration complete');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
