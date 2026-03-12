require('dotenv').config();
const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const path = require('path');

const authRouter      = require('./routes/auth');
const webhooksRouter  = require('./routes/webhooks');
const dashboardRouter = require('./routes/dashboard');
const proxyRouter     = require('./routes/proxy');
const { startCron }   = require('./cron/priceSyncer');

const app = express();
const PORT = process.env.PORT || 3000;

// Raw body capture for webhook HMAC verification
app.use((req, res, next) => {
  if (req.path.startsWith('/webhooks')) {
    let data = Buffer.alloc(0);
    req.on('data', chunk => { data = Buffer.concat([data, chunk]); });
    req.on('end', () => { req.rawBody = data; next(); });
  } else {
    next();
  }
});

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Serve widget.js from /public — accessible via Script Tag
app.use(express.static(path.join(__dirname, '../public'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.js')) {
      // Allow Shopify storefronts to load our script
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=300'); // 5 min cache
    }
  },
}));

// Health check
app.get('/health', (req, res) => res.json({ ok: true, uptime: process.uptime() }));

// App Proxy — Shopify proxies /a/eu-compliance/* to our server
app.use('/a/eu-compliance', proxyRouter);

// Routes
app.use('/auth',      authRouter);
app.use('/webhooks',  webhooksRouter);
app.use('/',          dashboardRouter);

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`🇪🇺 EU Compliance app running on port ${PORT}`);
  startCron();
});
