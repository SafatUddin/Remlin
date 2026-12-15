import express from 'express';
import { prisma } from './db';
import { requireAuth, AuthedRequest } from './auth';
import { requireProfileComplete } from './profileCompletion';
import { deliverAgentReply } from './conversationEngine';
import { detectReplyLanguage, type ReplyLanguage } from './replyLanguage';
import { resolveProductName } from '../shared/catalogColumns';

// ── Cart follow-ups ────────────────────────────────────────────────────────
// Opt-in per store. When a customer has items in their cart but goes quiet, send ONE
// friendly nudge after the merchant's chosen delay. Rules that keep this safe:
//   • Only inside Meta's 24-hour messaging window (we use 23h for margin). Messenger and
//     Instagram reject — and can penalise — business-initiated messages outside it, and
//     unsolicited WhatsApp messages raise the linked-device ban risk (see channels/antiBan.ts).
//   • At most one nudge per stretch of customer silence: it re-arms only after the customer
//     writes again.
//   • Never for chats that are closed, spam, archived, waiting for a human, or where the
//     customer already confirmed the order.
//   • Each send is claimed atomically, so two server processes can't both send it.

const CHECK_INTERVAL_MS = 10 * 60 * 1000;
const MESSAGING_WINDOW_MS = 23 * 60 * 60 * 1000;
export const MIN_DELAY_HOURS = 1;
export const MAX_DELAY_HOURS = 22;
const MAX_MESSAGE_LENGTH = 500;
const MAX_SENDS_PER_STORE_PER_RUN = 25;
const PUSH_CHANNELS = ['FACEBOOK', 'INSTAGRAM', 'WHATSAPP'] as const;

function defaultFollowUpText(lang: ReplyLanguage, name: string, items: string): string {
  const hi = name ? ` ${name}` : '';
  if (lang === 'bn') return `হাই${hi}! আপনার কার্টে এখনো ${items} আছে। অর্ডারটি কনফার্ম করতে চান? এখানেই রিপ্লাই দিন।`;
  if (lang === 'banglish') return `Hi${hi}! Apnar cart e ekhono ${items} ache. Order ta confirm korte chan? Ekhanei reply din.`;
  return `Hi${hi}! You still have ${items} in your cart. Would you like me to place the order? Just reply here.`;
}

/** Merchant's own wording, with {name} and {items} filled in. */
function fillCustomText(template: string, name: string, items: string): string {
  return template
    .replace(/\{name\}/gi, name)
    .replace(/\{items\}/gi, items)
    .replace(/[ \t]+([,!.?])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

async function sendFollowUpsForStore(store: {
  id: string;
  cartFollowUpDelayHours: number;
  cartFollowUpMessage: string | null;
}) {
  const now = Date.now();
  const delayHours = Math.min(MAX_DELAY_HOURS, Math.max(MIN_DELAY_HOURS, store.cartFollowUpDelayHours));
  const quietSince = new Date(now - delayHours * 3600_000);
  const windowStart = new Date(now - MESSAGING_WINDOW_MS);

  const candidates = await prisma.conversation.findMany({
    where: {
      storeId: store.id,
      status: { not: 'CLOSED' },
      needsHuman: false,
      isSpam: false,
      isArchived: false,
      orderConfirmed: false,
      channelType: { in: [...PUSH_CHANNELS] },
      externalUserId: { not: null },
      // Quiet for at least the delay, but still inside the messaging window.
      lastMessageAt: { lte: quietSince, gte: windowStart },
    },
    select: { id: true, storeId: true, channelType: true, externalUserId: true, customerName: true, cart: true, cartFollowUpSentAt: true },
    orderBy: { lastMessageAt: 'asc' },
    take: 100,
  });

  let sent = 0;
  for (const c of candidates) {
    if (sent >= MAX_SENDS_PER_STORE_PER_RUN) break;
    const cart = Array.isArray(c.cart) ? (c.cart as { sku?: unknown; quantity?: unknown }[]) : [];
    const lines = cart.filter((i) => typeof i?.sku === 'string' && Number(i.quantity) > 0);
    if (lines.length === 0) continue;

    // The 24h window runs from the customer's last message, not ours.
    const lastCustomer = await prisma.message.findFirst({
      where: { conversationId: c.id, sender: 'CUSTOMER' },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true, text: true },
    });
    if (!lastCustomer || lastCustomer.createdAt.getTime() < windowStart.getTime()) continue;
    // Already nudged since the customer last wrote.
    if (c.cartFollowUpSentAt && c.cartFollowUpSentAt >= lastCustomer.createdAt) continue;

    const products = await prisma.product.findMany({
      where: { storeId: c.storeId, sku: { in: lines.map((l) => String(l.sku)) } },
      select: { sku: true, name: true, rawAttributes: true },
    });
    const nameBySku = new Map(products.map((p) => [p.sku, resolveProductName(p)]));
    const itemList = lines
      .filter((l) => nameBySku.has(String(l.sku)))
      .map((l) => `${Number(l.quantity)}x ${nameBySku.get(String(l.sku))}`)
      .join(', ');
    if (!itemList) continue; // everything in the cart has since been removed from the catalog

    // Claim it: only one process/run may send this nudge.
    const claim = await prisma.conversation.updateMany({
      where: {
        id: c.id,
        OR: [{ cartFollowUpSentAt: null }, { cartFollowUpSentAt: { lt: lastCustomer.createdAt } }],
      },
      data: { cartFollowUpSentAt: new Date() },
    });
    if (claim.count === 0) continue;

    const firstName = (c.customerName || '').trim().split(/\s+/)[0];
    const name = firstName && firstName !== 'New' ? firstName : '';
    const recentCustomer = await prisma.message.findMany({
      where: { conversationId: c.id, sender: 'CUSTOMER' },
      orderBy: { createdAt: 'desc' },
      select: { text: true },
      take: 5,
    });
    const lang = detectReplyLanguage(lastCustomer.text, recentCustomer.map((m) => m.text).reverse());
    const text = store.cartFollowUpMessage?.trim()
      ? fillCustomText(store.cartFollowUpMessage, name, itemList)
      : defaultFollowUpText(lang, name, itemList);

    await prisma.message.create({
      data: { conversationId: c.id, sender: 'AI', text, pending: false, meta: { model: 'cart-followup' } as any },
    });
    await prisma.conversation.update({ where: { id: c.id }, data: { lastMessageAt: new Date() } });
    await deliverAgentReply(c, text);
    sent++;
  }
  return sent;
}

let running = false;
export async function runCartFollowUps(): Promise<number> {
  if (running) return 0; // a slow run never overlaps the next tick
  running = true;
  let total = 0;
  try {
    const stores = await prisma.store.findMany({
      where: { cartFollowUpEnabled: true },
      select: { id: true, cartFollowUpDelayHours: true, cartFollowUpMessage: true },
    });
    for (const store of stores) {
      try {
        total += await sendFollowUpsForStore(store);
      } catch (err: any) {
        console.error('[cart-followups] store run failed:', err?.message || err);
      }
    }
    if (total > 0) console.log(`[cart-followups] sent ${total} follow-up(s)`);
  } finally {
    running = false;
  }
  return total;
}

/**
 * Starts the background job. Only on by default in production — a dev server on another
 * machine shares the same database and must not message real customers. Override with
 * CART_FOLLOWUPS=on|off.
 */
export function startCartFollowUpScheduler() {
  const flag = (process.env.CART_FOLLOWUPS || '').toLowerCase();
  const enabled = flag ? flag === 'on' || flag === 'true' : process.env.NODE_ENV === 'production';
  if (!enabled) {
    console.log('[cart-followups] scheduler off (set CART_FOLLOWUPS=on to enable outside production)');
    return;
  }
  const tick = () => void runCartFollowUps().catch((err) => console.error('[cart-followups] run failed:', err?.message || err));
  setTimeout(tick, 60_000); // let the server finish starting first
  setInterval(tick, CHECK_INTERVAL_MS).unref?.();
}

// ── Settings API ───────────────────────────────────────────────────────────
export function createCartFollowUpsRouter(): express.Router {
  const router = express.Router();

  const toPublic = (s: { cartFollowUpEnabled: boolean; cartFollowUpDelayHours: number; cartFollowUpMessage: string | null }) => ({
    enabled: s.cartFollowUpEnabled,
    delayHours: s.cartFollowUpDelayHours,
    message: s.cartFollowUpMessage ?? '',
  });

  router.get('/api/cart-followups', requireAuth, requireProfileComplete, async (req: AuthedRequest, res) => {
    try {
      const store = await prisma.store.findUnique({
        where: { id: req.auth!.storeId },
        select: { cartFollowUpEnabled: true, cartFollowUpDelayHours: true, cartFollowUpMessage: true },
      });
      if (!store) return res.status(404).json({ error: 'Store not found' });
      res.json(toPublic(store));
    } catch (err: any) {
      console.error('Get cart follow-up settings error:', err?.message);
      res.status(500).json({ error: 'Failed to load settings' });
    }
  });

  router.put('/api/cart-followups', requireAuth, requireProfileComplete, async (req: AuthedRequest, res) => {
    try {
      const { enabled, delayHours, message } = req.body ?? {};
      if (typeof enabled !== 'boolean') return res.status(400).json({ error: 'Invalid request.' });
      const hours = Number(delayHours);
      if (!Number.isInteger(hours) || hours < MIN_DELAY_HOURS || hours > MAX_DELAY_HOURS) {
        return res.status(400).json({ error: `Delay must be between ${MIN_DELAY_HOURS} and ${MAX_DELAY_HOURS} hours.` });
      }
      if (message !== undefined && typeof message !== 'string') return res.status(400).json({ error: 'Invalid request.' });
      const text = (message ?? '').trim();
      if (text.length > MAX_MESSAGE_LENGTH) {
        return res.status(400).json({ error: `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.` });
      }
      if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text.replace(/[\n\t\r]/g, ''))) {
        return res.status(400).json({ error: 'Message contains invalid characters.' });
      }
      const updated = await prisma.store.update({
        where: { id: req.auth!.storeId },
        data: { cartFollowUpEnabled: enabled, cartFollowUpDelayHours: hours, cartFollowUpMessage: text || null },
        select: { cartFollowUpEnabled: true, cartFollowUpDelayHours: true, cartFollowUpMessage: true },
      });
      res.json(toPublic(updated));
    } catch (err: any) {
      console.error('Save cart follow-up settings error:', err?.message);
      res.status(500).json({ error: 'Failed to save settings' });
    }
  });

  return router;
}
