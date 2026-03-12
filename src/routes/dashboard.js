const express = require('express');
const router = express.Router();
const { db } = require('../db');

async function requireShop(req, res, next) {
  const shop = req.query.shop || req.body?.shop;
  if (!shop) return res.status(400).json({ error: 'Missing shop' });
  const record = await db.getShop(shop);
  if (!record) return res.redirect(`/auth/install?shop=${shop}`);
  req.shop = record;
  next();
}

// Dashboard home
router.get('/dashboard', requireShop, (req, res) => {
  res.send(renderDashboard(req.shop));
});

// Save settings
router.post('/api/settings', requireShop, express.json(), async (req, res) => {
  try {
    const allowed = [
      'omnibus_enabled','omnibus_label','omnibus_label_color','omnibus_show_savings',
      'cookie_enabled','cookie_position','cookie_bg_color','cookie_text_color',
      'cookie_button_color','cookie_text','cookie_button_text','cookie_decline_text',
      'cookie_show_decline','cookie_privacy_url',
      'vat_enabled','vat_rate','vat_label',
    ];
    const settings = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) settings[key] = req.body[key];
    }
    await db.updateShopSettings(req.shop.shop_domain, settings);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Trigger manual price re-sync
router.post('/api/sync', requireShop, async (req, res) => {
  res.json({ ok: true, message: 'Sync started in background' });
  setImmediate(async () => {
    const { syncShopPrices } = require('../services/priceTracker');
    try {
      await syncShopPrices(req.shop.shop_domain, req.shop.access_token);
    } catch (err) {
      console.error('Manual sync error:', err.message);
    }
  });
});

// Price history for a product
router.get('/api/price-history', requireShop, async (req, res) => {
  const { productId } = req.query;
  if (!productId) return res.status(400).json({ error: 'Missing productId' });
  const history = await db.getProductPriceHistory(req.shop.shop_domain, productId);
  res.json({ history });
});

function renderDashboard(shop) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>EU Compliance — ${shop.shop_domain}</title>
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; background: #f6f6f7; margin:0; padding:20px; color:#222; }
    h1 { font-size:22px; margin:0 0 4px; }
    .subtitle { color:#666; font-size:14px; margin:0 0 24px; }
    .card { background:white; border-radius:10px; padding:20px; margin-bottom:16px; box-shadow:0 1px 3px rgba(0,0,0,.08); }
    h2 { font-size:17px; margin:0 0 16px; display:flex; align-items:center; gap:8px; }
    .badge { font-size:11px; padding:2px 8px; border-radius:10px; font-weight:600; }
    .badge-on { background:#d4edda; color:#155724; }
    .badge-off { background:#f1f1f1; color:#666; }
    label { display:block; font-size:13px; font-weight:600; color:#444; margin-bottom:4px; margin-top:12px; }
    input[type=text], input[type=color], select, textarea {
      width:100%; padding:8px 10px; border:1px solid #ddd; border-radius:6px; font-size:14px; background:white;
    }
    input[type=color] { height:36px; padding:2px; cursor:pointer; }
    textarea { resize:vertical; min-height:70px; }
    .row { display:flex; gap:12px; flex-wrap:wrap; }
    .row > * { flex:1; min-width:140px; }
    .toggle-row { display:flex; justify-content:space-between; align-items:center; padding:10px 0; border-bottom:1px solid #f0f0f0; }
    .toggle-row:last-child { border-bottom:none; }
    .toggle-label { font-size:14px; font-weight:600; }
    .toggle-sub { font-size:12px; color:#888; }
    .switch { position:relative; display:inline-block; width:44px; height:24px; }
    .switch input { opacity:0; width:0; height:0; }
    .slider { position:absolute; cursor:pointer; top:0;left:0;right:0;bottom:0; background:#ccc; border-radius:24px; transition:.3s; }
    .slider:before { position:absolute; content:''; height:18px; width:18px; left:3px; bottom:3px; background:white; border-radius:50%; transition:.3s; }
    input:checked + .slider { background:#6C63FF; }
    input:checked + .slider:before { transform:translateX(20px); }
    .save-btn { background:#008060; color:white; border:none; padding:10px 22px; border-radius:7px; font-size:14px; font-weight:700; cursor:pointer; margin-top:16px; }
    .save-btn:hover { background:#006b4f; }
    .sync-btn { background:#5c6ac4; color:white; border:none; padding:8px 16px; border-radius:6px; font-size:13px; font-weight:600; cursor:pointer; }
    .msg { margin-left:10px; font-size:13px; }
    .msg-ok { color:#28a745; }
    .msg-err { color:#dc3545; }
    .stat-grid { display:flex; gap:12px; flex-wrap:wrap; margin-bottom:8px; }
    .stat { flex:1; min-width:100px; background:#f8f9fa; border-radius:8px; padding:12px; text-align:center; }
    .stat-n { font-size:28px; font-weight:800; color:#6C63FF; }
    .stat-l { font-size:12px; color:#888; margin-top:2px; }
    .preview { border:1px solid #ddd; border-radius:8px; padding:14px; margin-top:12px; background:#f9f9f9; font-size:13px; color:#555; }
  </style>
</head>
<body>
  <h1>🇪🇺 EU Compliance</h1>
  <p class="subtitle">Omnibus Directive price history + GDPR cookie consent for ${shop.shop_domain}</p>

  <!-- Status card -->
  <div class="card">
    <div class="stat-grid">
      <div class="stat">
        <div class="stat-n" id="stat-products">…</div>
        <div class="stat-l">Products tracked</div>
      </div>
      <div class="stat">
        <div class="stat-n">${shop.omnibus_enabled ? '✅' : '⏸'}</div>
        <div class="stat-l">Omnibus ${shop.omnibus_enabled ? 'Active' : 'Paused'}</div>
      </div>
      <div class="stat">
        <div class="stat-n">${shop.cookie_enabled ? '✅' : '⏸'}</div>
        <div class="stat-l">Cookie banner</div>
      </div>
    </div>
    <button class="sync-btn" onclick="triggerSync()">🔄 Sync prices now</button>
    <span id="sync-msg" class="msg"></span>
  </div>

  <!-- Omnibus settings -->
  <div class="card">
    <h2>📉 Omnibus Price Display <span class="badge badge-${shop.omnibus_enabled ? 'on' : 'off'}">${shop.omnibus_enabled ? 'ON' : 'OFF'}</span></h2>
    <p style="font-size:13px;color:#666;margin-top:-8px">Show the lowest price in the last 30 days on discounted products — required by EU Omnibus Directive 2021/2161.</p>

    <div class="toggle-row">
      <div><div class="toggle-label">Enable Omnibus badge</div><div class="toggle-sub">Automatically shown on products with discounts</div></div>
      <label class="switch"><input type="checkbox" id="omnibus_enabled" ${shop.omnibus_enabled ? 'checked' : ''}><span class="slider"></span></label>
    </div>
    <div class="toggle-row">
      <div><div class="toggle-label">Show savings %</div><div class="toggle-sub">Highlight how much the customer saves vs. lowest price</div></div>
      <label class="switch"><input type="checkbox" id="omnibus_show_savings" ${shop.omnibus_show_savings ? 'checked' : ''}><span class="slider"></span></label>
    </div>

    <label>Badge label text</label>
    <input type="text" id="omnibus_label" value="${shop.omnibus_label || 'Lowest price in last 30 days'}">

    <label>Text color</label>
    <input type="color" id="omnibus_label_color" value="${shop.omnibus_label_color || '#555555'}" style="width:80px">

    <div class="preview">
      <strong>Preview:</strong> <span id="preview-text" style="color:#555">Lowest price in last 30 days: €24.99 <span style="background:#fff3cd;color:#856404;padding:1px 5px;border-radius:3px;font-size:11px;font-weight:600">You save 17%</span></span>
    </div>
  </div>

  <!-- Cookie consent settings -->
  <div class="card">
    <h2>🍪 GDPR Cookie Consent <span class="badge badge-${shop.cookie_enabled ? 'on' : 'off'}">${shop.cookie_enabled ? 'ON' : 'OFF'}</span></h2>

    <div class="toggle-row">
      <div><div class="toggle-label">Enable cookie banner</div><div class="toggle-sub">Show on first visit until accepted/declined</div></div>
      <label class="switch"><input type="checkbox" id="cookie_enabled" ${shop.cookie_enabled ? 'checked' : ''}><span class="slider"></span></label>
    </div>
    <div class="toggle-row">
      <div><div class="toggle-label">Show "Decline" button</div><div class="toggle-sub">Recommended for GDPR compliance</div></div>
      <label class="switch"><input type="checkbox" id="cookie_show_decline" ${shop.cookie_show_decline ? 'checked' : ''}><span class="slider"></span></label>
    </div>

    <label>Position</label>
    <select id="cookie_position">
      <option value="bottom" ${shop.cookie_position === 'bottom' ? 'selected' : ''}>Bottom bar</option>
      <option value="top" ${shop.cookie_position === 'top' ? 'selected' : ''}>Top bar</option>
    </select>

    <label>Banner text</label>
    <textarea id="cookie_text">${shop.cookie_text || ''}</textarea>

    <div class="row">
      <div>
        <label>Accept button text</label>
        <input type="text" id="cookie_button_text" value="${shop.cookie_button_text || 'Accept'}">
      </div>
      <div>
        <label>Decline button text</label>
        <input type="text" id="cookie_decline_text" value="${shop.cookie_decline_text || 'Decline'}">
      </div>
    </div>

    <div class="row">
      <div><label>Background</label><input type="color" id="cookie_bg_color" value="${shop.cookie_bg_color || '#1a1a2e'}"></div>
      <div><label>Text color</label><input type="color" id="cookie_text_color" value="${shop.cookie_text_color || '#ffffff'}"></div>
      <div><label>Button color</label><input type="color" id="cookie_button_color" value="${shop.cookie_button_color || '#6C63FF'}"></div>
    </div>

    <label>Privacy Policy URL (optional)</label>
    <input type="text" id="cookie_privacy_url" value="${shop.cookie_privacy_url || ''}" placeholder="https://your-store.com/privacy">
  </div>

  <button class="save-btn" onclick="saveSettings()">💾 Save Settings</button>
  <span id="save-msg" class="msg"></span>

  <script>
    var shop = '${shop.shop_domain}';

    // Update preview text color
    document.getElementById('omnibus_label_color').addEventListener('input', function() {
      document.getElementById('preview-text').style.color = this.value;
    });
    document.getElementById('omnibus_label').addEventListener('input', function() {
      document.getElementById('preview-text').firstChild.textContent = this.value + ': €24.99 ';
    });

    // Load stats
    fetch('/api/price-history?shop=' + shop + '&productId=0').then(function(r) { return r.json(); }).then(function() {
      // Approximate product count from sync state
    }).catch(function(){});

    async function saveSettings() {
      var msg = document.getElementById('save-msg');
      msg.textContent = 'Saving…'; msg.className = 'msg';

      var body = {
        omnibus_enabled: document.getElementById('omnibus_enabled').checked,
        omnibus_label: document.getElementById('omnibus_label').value,
        omnibus_label_color: document.getElementById('omnibus_label_color').value,
        omnibus_show_savings: document.getElementById('omnibus_show_savings').checked,
        cookie_enabled: document.getElementById('cookie_enabled').checked,
        cookie_position: document.getElementById('cookie_position').value,
        cookie_text: document.getElementById('cookie_text').value,
        cookie_button_text: document.getElementById('cookie_button_text').value,
        cookie_decline_text: document.getElementById('cookie_decline_text').value,
        cookie_show_decline: document.getElementById('cookie_show_decline').checked,
        cookie_bg_color: document.getElementById('cookie_bg_color').value,
        cookie_text_color: document.getElementById('cookie_text_color').value,
        cookie_button_color: document.getElementById('cookie_button_color').value,
        cookie_privacy_url: document.getElementById('cookie_privacy_url').value,
      };

      var resp = await fetch('/api/settings?shop=' + shop, {
        method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body)
      });
      var data = await resp.json();
      if (data.ok) { msg.textContent = '✅ Saved!'; msg.className = 'msg msg-ok'; }
      else { msg.textContent = '❌ ' + data.error; msg.className = 'msg msg-err'; }
    }

    async function triggerSync() {
      var msg = document.getElementById('sync-msg');
      msg.textContent = '⏳ Syncing…'; msg.className = 'msg';
      var resp = await fetch('/api/sync?shop=' + shop, { method: 'POST' });
      var data = await resp.json();
      if (data.ok) { msg.textContent = '✅ Sync started!'; msg.className = 'msg msg-ok'; }
    }
  </script>
</body>
</html>`;
}

module.exports = router;
