/**
 * EU Compliance Widget — loaded via Shopify Script Tag
 * Handles:
 *   1. Omnibus price display (lowest price in last 30 days)
 *   2. GDPR cookie consent banner
 *
 * Config is injected per-shop via the App Proxy endpoint.
 */
(function () {
  'use strict';

  var APP_PROXY = '/a/eu-compliance';
  var COOKIE_KEY = 'eu_consent_v1';
  var shop = window.Shopify?.shop;

  if (!shop) return;

  // Fetch shop config + price data from our App Proxy
  function fetchConfig(cb) {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', APP_PROXY + '/config.json?shop=' + encodeURIComponent(shop));
    xhr.onload = function () {
      if (xhr.status === 200) {
        try { cb(JSON.parse(xhr.responseText)); } catch (e) {}
      }
    };
    xhr.send();
  }

  // ─── Omnibus price badge ────────────────────────────────────────────────────

  function initOmnibus(config, prices) {
    if (!config.omnibus_enabled || !prices) return;

    var label = config.omnibus_label || 'Lowest price in last 30 days';
    var color = config.omnibus_label_color || '#555555';
    var showSavings = config.omnibus_show_savings;
    var currency = config.currency || 'EUR';

    function formatPrice(amount) {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: currency,
        minimumFractionDigits: 2,
      }).format(amount);
    }

    function injectBadge(variantId, currentPrice) {
      var data = prices[variantId];
      if (!data) return;

      var lowest = data.l;
      // Don't show if current price IS the lowest (no deceptive claim)
      if (!lowest || parseFloat(currentPrice) <= lowest) return;

      var savings = ((parseFloat(currentPrice) - lowest) / parseFloat(currentPrice) * 100).toFixed(0);

      var badgeId = 'eu-omnibus-' + variantId;
      var existing = document.getElementById(badgeId);
      if (existing) { existing.remove(); }

      var badge = document.createElement('p');
      badge.id = badgeId;
      badge.className = 'eu-omnibus-badge';
      badge.style.cssText = [
        'font-size:12px',
        'color:' + color,
        'margin:4px 0 8px',
        'padding:0',
        'display:block',
      ].join(';');

      var text = label + ': ' + formatPrice(lowest);
      if (showSavings && savings > 0) {
        text += ' <span style="background:#fff3cd;color:#856404;padding:1px 5px;border-radius:3px;font-size:11px;font-weight:600">You save ' + savings + '%</span>';
      }
      badge.innerHTML = text;

      // Insert after the price element (handles most themes)
      var priceEl = (
        document.querySelector('.price__sale') ||
        document.querySelector('.price--sale') ||
        document.querySelector('[data-product-price]') ||
        document.querySelector('.product__price') ||
        document.querySelector('.price')
      );

      if (priceEl) {
        priceEl.parentNode.insertBefore(badge, priceEl.nextSibling);
      }
    }

    function detectVariantAndPrice() {
      // Read variant ID from URL or Shopify object
      var variantId = null;
      var currentPrice = null;

      // From URL param ?variant=xxx
      var match = window.location.search.match(/[?&]variant=(\d+)/);
      if (match) variantId = match[1];

      // From Shopify global
      if (!variantId && window.ShopifyAnalytics?.meta?.selectedVariantId) {
        variantId = String(window.ShopifyAnalytics.meta.selectedVariantId);
      }

      // From page meta
      if (!variantId) {
        var metaVariant = document.querySelector('meta[property="product:variant_id"]');
        if (metaVariant) variantId = metaVariant.content;
      }

      // Try to get current price from DOM
      var priceEl = document.querySelector('[data-product-price]') ||
        document.querySelector('.price__sale .price-item--sale') ||
        document.querySelector('.product__price');
      if (priceEl) {
        var priceText = priceEl.textContent.replace(/[^0-9.,]/g, '').replace(',', '.');
        currentPrice = parseFloat(priceText);
      }

      if (variantId) injectBadge(variantId, currentPrice);
    }

    // Run on page load
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', detectVariantAndPrice);
    } else {
      detectVariantAndPrice();
    }

    // Re-run on variant change (Dawn theme and others fire this event)
    document.addEventListener('variant:changed', function (e) {
      var variant = e.detail?.variant;
      if (variant) injectBadge(String(variant.id), variant.price / 100);
    });

    // Also watch for URL changes (SPA-style storefronts)
    var lastUrl = window.location.href;
    new MutationObserver(function () {
      if (window.location.href !== lastUrl) {
        lastUrl = window.location.href;
        setTimeout(detectVariantAndPrice, 300);
      }
    }).observe(document, { subtree: true, childList: true });
  }

  // ─── Cookie consent banner ──────────────────────────────────────────────────

  function initCookieBanner(config) {
    if (!config.cookie_enabled) return;
    if (getCookie(COOKIE_KEY)) return; // already decided

    var position = config.cookie_position || 'bottom';
    var bgColor = config.cookie_bg_color || '#1a1a2e';
    var textColor = config.cookie_text_color || '#ffffff';
    var btnColor = config.cookie_button_color || '#6C63FF';
    var text = config.cookie_text || 'We use cookies to enhance your experience.';
    var btnText = config.cookie_button_text || 'Accept';
    var declineText = config.cookie_decline_text || 'Decline';
    var showDecline = config.cookie_show_decline !== false;
    var privacyUrl = config.cookie_privacy_url;

    var banner = document.createElement('div');
    banner.id = 'eu-cookie-banner';
    banner.style.cssText = [
      'position:fixed',
      position === 'top' ? 'top:0;left:0;right:0' : 'bottom:0;left:0;right:0',
      'background:' + bgColor,
      'color:' + textColor,
      'padding:16px 20px',
      'display:flex',
      'flex-wrap:wrap',
      'align-items:center',
      'gap:12px',
      'z-index:99999',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
      'font-size:14px',
      'box-shadow:0 -2px 10px rgba(0,0,0,.3)',
    ].join(';');

    var textSpan = document.createElement('span');
    textSpan.style.flex = '1';
    textSpan.style.minWidth = '200px';
    textSpan.textContent = text;

    if (privacyUrl) {
      var link = document.createElement('a');
      link.href = privacyUrl;
      link.textContent = ' Privacy Policy';
      link.style.cssText = 'color:' + textColor + ';text-decoration:underline;margin-left:4px';
      link.target = '_blank';
      textSpan.appendChild(link);
    }

    var btnWrap = document.createElement('div');
    btnWrap.style.cssText = 'display:flex;gap:8px;flex-shrink:0';

    var acceptBtn = document.createElement('button');
    acceptBtn.textContent = btnText;
    acceptBtn.style.cssText = [
      'background:' + btnColor,
      'color:#fff',
      'border:none',
      'padding:8px 18px',
      'border-radius:6px',
      'cursor:pointer',
      'font-size:14px',
      'font-weight:600',
    ].join(';');
    acceptBtn.onclick = function () { setCookie(COOKIE_KEY, 'accepted', 365); banner.remove(); };

    btnWrap.appendChild(acceptBtn);

    if (showDecline) {
      var declineBtn = document.createElement('button');
      declineBtn.textContent = declineText;
      declineBtn.style.cssText = [
        'background:transparent',
        'color:' + textColor,
        'border:1px solid ' + textColor,
        'padding:8px 14px',
        'border-radius:6px',
        'cursor:pointer',
        'font-size:14px',
      ].join(';');
      declineBtn.onclick = function () { setCookie(COOKIE_KEY, 'declined', 365); banner.remove(); };
      btnWrap.appendChild(declineBtn);
    }

    banner.appendChild(textSpan);
    banner.appendChild(btnWrap);

    // Animate in
    banner.style.opacity = '0';
    banner.style.transition = 'opacity .3s';
    document.body.appendChild(banner);
    requestAnimationFrame(function () { banner.style.opacity = '1'; });
  }

  // ─── Helpers ────────────────────────────────────────────────────────────────

  function getCookie(name) {
    var match = document.cookie.match(new RegExp('(?:^|;)\\s*' + name + '=([^;]*)'));
    return match ? decodeURIComponent(match[1]) : null;
  }

  function setCookie(name, value, days) {
    var expires = '';
    if (days) {
      var d = new Date();
      d.setTime(d.getTime() + days * 24 * 60 * 60 * 1000);
      expires = '; expires=' + d.toUTCString();
    }
    document.cookie = name + '=' + encodeURIComponent(value) + expires + '; path=/; SameSite=Lax';
  }

  // ─── Boot ───────────────────────────────────────────────────────────────────

  fetchConfig(function (data) {
    if (!data) return;
    initOmnibus(data.config, data.prices);
    initCookieBanner(data.config);
  });

})();
