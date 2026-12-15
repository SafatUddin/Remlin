import express from 'express';
import path from 'path';
import zlib from 'zlib';
import fs from 'fs';
import { promisify } from 'util';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import helmet from 'helmet';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { MulterError } from 'multer';
import { prisma } from './server/db';
import {
  requireAuth,
  AuthedRequest,
  signState,
  verifyState,
  isPasswordStrongEnough,
  establishMerchantSession,
  clearSessionCookie,
  requireTrustedOrigin,
} from './server/auth';
import { ai } from './server/gemini';
import { generateAgentReply, isQuestionOrPriceInquiry } from './server/agent';
import {
  verifyMetaSignature,
  sendMessengerMessage,
  sendMessengerImage,
  sendWhatsAppMessage,
  sendWhatsAppImage,
  sendInstagramMessage,
  sendInstagramImage,
  fetchMessengerProfile,
  fetchInstagramProfile,
  replyToFacebookComment,
  sendFacebookPrivateReply,
  replyToInstagramComment,
  sendInstagramPrivateReply,
  getFacebookOAuthUrl,
  exchangeCodeForUserToken,
  listManagedPages,
  listWhatsAppPhoneNumbers,
  subscribePageWebhook,
  ManagedPage,
} from './server/meta';
import { encryptSecret, decryptSecret } from './server/crypto';
import { buildGoogleAuthUrl, exchangeCodeForProfile } from './server/google';
import { verifyShopifyStore, fetchShopifyProducts, getShopifyOAuthUrl, verifyShopifyCallbackHmac, exchangeShopifyCodeForToken } from './server/shopify';
import { verifyWooCommerceStore, fetchWooCommerceProducts, normalizeWooUrl } from './server/woocommerce';
import {
  parseAwaitingQuantityFor,
  sanitizeAskQuantityForSku,
  validateSkuAndQuantity,
  encodeConfirm,
  encodeDetails,
  encodeCancelPending,
  isAffirmativeMessage,
  isCancelDeclineMessage,
  isOngoingOrderCancelIntent,
  normalizeCheckoutQuantity,
  MAX_CHECKOUT_QUANTITY,
} from './server/checkoutSecurity';
import {
  createOAuthHandoff,
  consumeOAuthHandoff,
  peekOAuthHandoff,
  OAuthHandoffError,
  purgeExpiredOAuthHandoffs,
} from './server/oauthHandoff';
import {
  assertChannelExternalIdAvailable,
  resolveConnectedChannelByExternalId,
  ChannelOwnershipError,
  isChannelOwnershipError,
  isUniqueConstraintError,
  CHANNEL_ALREADY_CONNECTED_MESSAGE,
} from './server/channelSecurity';
import { claimWebhookEvent } from './server/webhookIdempotency';
import {
  JSON_BODY_LIMIT,
  validateProductInput,
  sanitizeCartInput,
  validateCartSkusInStore,
  conversationPatchHasOnlyAllowedKeys,
  validatePersonaInput,
  validatePhone,
  validateMerchantName,
  validateOnboardingInput,
} from './server/inputValidation';
import {
  getProfileCompletionStatus,
  requireProfileComplete,
} from './server/profileCompletion';
import {
  avatarUpload,
  saveAvatarFile,
  deleteLocalAvatarFile,
  isLocalAvatarUrl,
  MAX_AVATAR_BYTES,
  productImageUpload,
  saveProductImageFile,
  deleteProductImageFile,
  MAX_PRODUCT_IMAGE_BYTES,
  openingImageUpload,
  saveOpeningImageFile,
  deleteOpeningImageFile,
  MAX_OPENING_IMAGE_BYTES,
  ensureStorageBuckets,
} from './server/mediaStorage';
import { authLimiter, aiLimiter, widgetLimiter } from './server/rateLimiters';
import {
  CHANNEL_TYPE_TO_FRONTEND,
  CHANNEL_TO_PLATFORM,
  STATUS_TO_FRONTEND,
  FRONTEND_TO_STATUS,
  SENDER_TO_FRONTEND,
  toPublicMerchant,
  toPublicStore,
  toPublicConversation,
  toPublicWidgetConversation,
} from './server/publicViews';
import { createOrderForConversation } from './server/orderCreation';
import { createLegalRouter } from './server/routes/legal';
import { createWidgetRouter } from './server/routes/widget';
import type { RequestWithRawBody } from './server/types';
import { createWebhooksRouter } from './server/routes/webhooks';
import { createAnalyticsRouter } from './server/routes/analytics';
import { createPersonaRouter } from './server/routes/persona';
import { createProductsRouter } from './server/routes/products';
import { createOrdersRouter } from './server/routes/orders';
import { createConversationsRouter } from './server/routes/conversations';
import { createProfileRouter } from './server/routes/profile';
import { createAuthRouter } from './server/routes/auth';
import { createChannelsRouter } from './server/routes/channels';
import { createCourierRouter } from './server/routes/courier';
import { createLocalChannelsRouter } from './server/routes/localChannels';
import { startChannelAdapters } from './server/channels';
import { createAdminRouter } from './server/routes/admin';
import { createKnowledgeRouter } from './server/routes/knowledge';
import { createReplyTemplatesRouter } from './server/routes/replyTemplates';
import { createCartFollowUpsRouter, startCartFollowUpScheduler } from './server/cartFollowUps';
import {
  getPageAccessTokenForStore,
  getWhatsAppCredentialsForStore,
  getInstagramCredentialsForStore,
  selectRelevantCatalog,
  generateAndStoreAgentReply,
  sendOpeningGreetingIfNew,
} from './server/conversationEngine';

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';
const STATIC_CONTENT_TYPES: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};
const brotliCompress = promisify(zlib.brotliCompress);
const gzipCompress = promisify(zlib.gzip);

async function startServer() {
  const app = express();

  // Needed so express-rate-limit sees the real client IP behind Railway/other reverse proxies.
  app.set('trust proxy', 1);

  // Security headers. CSP is left off: a strict policy would break the Vite/React SPA,
  // inline styles, and third-party OAuth/asset flows until a full allowlist is designed.
  app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }));

  // Helmet's default Cross-Origin-Resource-Policy: same-origin would make browsers block
  // widget.js (and its API calls) from loading on any business's own website — the widget's
  // entire purpose. Override it back to cross-origin for exactly the paths that need it.
  app.use((req, res, next) => {
    if (req.path === '/widget.js' || req.path.startsWith('/api/widget/')) {
      res.header('Cross-Origin-Resource-Policy', 'cross-origin');
    }
    next();
  });


  // Lightweight gzip/brotli compression for API JSON & text assets (> 1 KB)
  app.use((req, res, next) => {
    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    const useBrotli = /\bbr\b/.test(acceptEncoding);
    const useGzip = !useBrotli && /\bgzip\b/.test(acceptEncoding);
    if (!useBrotli && !useGzip) return next();

    const origJson = res.json.bind(res);
    res.json = ((body: any) => {
      try {
        const raw = Buffer.from(JSON.stringify(body), 'utf8');
        if (raw.length < 1024) return origJson(body);
        const compressed = useBrotli
          ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } })
          : zlib.gzipSync(raw, { level: 6 });
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Encoding', useBrotli ? 'br' : 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Length', String(compressed.length));
        return res.send(compressed);
      } catch {
        return origJson(body);
      }
    }) as any;
    next();
  });

  app.use(express.json({
    limit: JSON_BODY_LIMIT,
    verify: (req: RequestWithRawBody, _res, buf) => {
      req.rawBody = buf;
    },
  }));

  // Cookie session CSRF: validate Origin/Referer on state-changing merchant API requests.
  app.use(requireTrustedOrigin);

  const PORT = Number(process.env.PORT) || 3000;

  // Route modules extracted out of this file — see server/routes/*.ts. Each is a
  // self-contained feature area with its own Router, mounted here.
  app.use(createLegalRouter());
  app.use(createWidgetRouter());
  app.use(createWebhooksRouter());
  app.use(createAnalyticsRouter());
  app.use(createPersonaRouter());
  app.use(createProductsRouter());
  app.use(createOrdersRouter());
  app.use(createConversationsRouter());
  app.use(createProfileRouter());
  app.use(createAuthRouter());
  app.use(createLocalChannelsRouter());
  app.use(createChannelsRouter());
  app.use(createCourierRouter());
  app.use(createAdminRouter());
  app.use(createKnowledgeRouter());
  app.use(createReplyTemplatesRouter());
  app.use(createCartFollowUpsRouter());

  // Health check
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', geminiActive: !!ai });
  });


  // Serve public folder for static assets with long-lived browser cache
  const publicPath = path.join(process.cwd(), 'public');
  app.use('/assets', express.static(path.join(publicPath, 'assets'), { maxAge: '7d' }));

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    // Block backend bundle and sourcemaps inside dist/ from ever being served publicly.
    app.use((req, res, next) => {
      const p = req.path.toLowerCase();
      if (p === '/server.cjs' || p === '/server.cjs.map' || p.endsWith('.cjs') || p.endsWith('.map')) {
        return res.status(404).end();
      }
      next();
    });
    // express.static sends bundles uncompressed. Compress each text asset once (brotli/gzip),
    // keep it in memory, and serve that — cuts the JS/CSS a cold load downloads by ~70%.
    const COMPRESSIBLE = /\.(js|css|html|svg|json|txt|xml|webmanifest)$/i;
    const compressedStatic = new Map<string, { body: Buffer; etag: string }>();
    app.use(async (req, res, next) => {
      try {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        const accepts = String(req.headers['accept-encoding'] || '');
        const enc = /\bbr\b/.test(accepts) ? 'br' : /\bgzip\b/.test(accepts) ? 'gzip' : null;
        if (!enc) return next();

        let reqPath = decodeURIComponent(req.path);
        if (reqPath.endsWith('/')) reqPath += 'index.html';
        if (!COMPRESSIBLE.test(reqPath)) return next();
        const file = path.resolve(distPath, '.' + reqPath);
        if (!file.startsWith(distPath + path.sep)) return next(); // path traversal guard

        const stat = await fs.promises.stat(file).catch(() => null);
        if (!stat || !stat.isFile()) return next();

        const key = `${enc}:${file}:${stat.mtimeMs}:${stat.size}`;
        let entry = compressedStatic.get(key);
        if (!entry) {
          const raw = await fs.promises.readFile(file);
          const body = await (enc === 'br'
            ? brotliCompress(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } })
            : gzipCompress(raw, { level: 9 }));
          entry = { body, etag: `W/"${enc}-${stat.size}-${Math.floor(stat.mtimeMs)}"` };
          compressedStatic.set(key, entry);
        }

        const isHashedAsset = reqPath.startsWith('/assets/');
        res.setHeader('Content-Type', STATIC_CONTENT_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream');
        res.setHeader('Content-Encoding', enc);
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('ETag', entry.etag);
        res.setHeader('Cache-Control', isHashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache');
        if (req.headers['if-none-match'] === entry.etag) return res.status(304).end();
        res.setHeader('Content-Length', String(entry.body.length));
        return res.end(req.method === 'HEAD' ? undefined : entry.body);
      } catch {
        return next(); // any failure falls through to the plain static handler
      }
    });
    // Hashed Vite bundles under /assets can be cached immutably for 1 year
    app.use('/assets', express.static(path.join(distPath, 'assets'), { maxAge: '1y', immutable: true }));
    app.use(express.static(distPath, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    }));
    app.get('*', (req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Global error handler — catches errors passed via next(err) that no route's own
  // try/catch handled, most notably Multer's upload rejections (oversized file, wrong
  // MIME type), which otherwise bypass every route's JSON error contract and fall
  // through to Express's default HTML error page.
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) return next(err);
    if (err instanceof MulterError) {
      const maxBytes = req.path.includes('/products/')
        ? MAX_PRODUCT_IMAGE_BYTES
        : req.path.includes('/persona/')
          ? MAX_OPENING_IMAGE_BYTES
          : MAX_AVATAR_BYTES;
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? `Image must be ${Math.floor(maxBytes / (1024 * 1024))} MB or smaller`
          : 'Invalid file upload';
      return res.status(400).json({ error: message });
    }
    if (err?.message === 'Only image files are accepted') {
      return res.status(400).json({ error: err.message });
    }
    console.error('Unhandled request error:', err?.message);
    res.status(500).json({ error: 'Something went wrong' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
    void ensureStorageBuckets().catch((err) => console.error('[storage] bucket check failed:', err?.message));
    void startChannelAdapters().catch((err) => console.error('Channel adapters failed to start:', err?.message));
    startCartFollowUpScheduler();
  });
}

startServer();
