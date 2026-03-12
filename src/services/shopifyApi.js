const axios = require('axios');

const API_VERSION = '2024-01';

function shopifyClient(shopDomain, accessToken) {
  const base = `https://${shopDomain}/admin/api/${API_VERSION}`;
  const headers = { 'X-Shopify-Access-Token': accessToken, 'Content-Type': 'application/json' };

  return {
    async get(path, params = {}) {
      const resp = await axios.get(`${base}${path}`, { headers, params });
      return resp.data;
    },
    async post(path, data) {
      const resp = await axios.post(`${base}${path}`, data, { headers });
      return resp.data;
    },
    async put(path, data) {
      const resp = await axios.put(`${base}${path}`, data, { headers });
      return resp.data;
    },
    async delete(path) {
      const resp = await axios.delete(`${base}${path}`, { headers });
      return resp.data;
    },

    // Paginate through all products
    async *getAllProducts() {
      let url = `${base}/products.json?limit=250&fields=id,title,variants`;
      while (url) {
        const resp = await axios.get(url, { headers });
        yield* resp.data.products;

        // Cursor-based pagination via Link header
        const link = resp.headers['link'];
        const next = link?.match(/<([^>]+)>; rel="next"/)?.[1];
        url = next || null;
      }
    },

    // Script tag management
    async getScriptTags() {
      const data = await this.get('/script_tags.json');
      return data.script_tags || [];
    },

    async createScriptTag(src) {
      const data = await this.post('/script_tags.json', {
        script_tag: { event: 'onload', src, display_scope: 'online_store' },
      });
      return data.script_tag;
    },

    async deleteScriptTag(id) {
      await this.delete(`/script_tags/${id}.json`);
    },

    async getShopInfo() {
      const data = await this.get('/shop.json');
      return data.shop;
    },
  };
}

module.exports = { shopifyClient };
