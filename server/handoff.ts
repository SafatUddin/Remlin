import { prisma } from './db';
import { ai } from './gemini';
import type { ReplyLanguage } from './replyLanguage';

// ── Human handoff ──────────────────────────────────────────────────────────
// When a customer asks for a person (or a complaint is confirmed), the conversation is
// flagged `needsHuman` and switched to manual mode: from then on the AI only drafts replies
// for the merchant to approve, nothing is auto-sent. The Inbox shows the reason and a short
// summary so the merchant can pick the thread up without reading it all.

export type HandoffReason = 'customer_request' | 'complaint' | 'merchant';

// Deterministic (no LLM call) so it works even when Gemini is slow or down, and so a request
// for a human is never "talked out of" by the model. Phrases, not single words: "agent" or
// "human" alone appear in ordinary questions ("is this real human hair?").
const HUMAN_REQUEST_PATTERNS: RegExp[] = [
  // English
  /\b(talk|speak|chat)\s+(to|with)\s+(a\s+|an\s+|the\s+|your\s+)?(real\s+|actual\s+|live\s+)?(human|person|agent|representative|rep|staff|owner|manager|admin|someone|somebody|anyone)\b/i,
  // Note: no bare "real human" pattern — it matches product questions ("real human hair?").
  /\b(want|need)\s+(a\s+|an\s+)?(real\s+|actual\s+|live\s+)?(human|person|agent|representative)\b/i,
  /\b(connect|transfer)\s+me\s+to\b/i,
  /\b(human|person|agent)\s+(please|pls|plz)\b/i,
  /\bcustomer\s+(care|service|support)\s+(number|please|pls|team)\b/i,
  // Banglish
  /\bmanush(er)?\s+(er\s+)?(sathe|shathe|sathey|songe)\b/i,
  /\b(admin|owner|manager|malik|moderator)\s*(er)?\s+(sathe|shathe|songe)\b/i,
  /\b(kono|ekjon|asol)\s+manush\b/i,
  /\bmanush\s+(chai|lagbe|den|dien|diben|pathan)\b/i,
  // Bangla script (\b doesn't apply to Bengali characters)
  /মানুষ(ের)?\s*(সাথে|সঙ্গে)/u,
  /(এডমিন|অ্যাডমিন|ম্যানেজার|মালিক|মডারেটর)(ের)?\s*(সাথে|সঙ্গে)/u,
  /(কোনো|একজন|আসল)\s*মানুষ/u,
  /কারো\s*(সাথে|সঙ্গে)\s*কথা/u,
];

export function isHumanRequest(text: string): boolean {
  if (!text) return false;
  return HUMAN_REQUEST_PATTERNS.some((p) => p.test(text));
}

/** What the customer hears when their request for a person is accepted. */
export function handoffAckText(lang: ReplyLanguage): string {
  if (lang === 'bn') return 'অবশ্যই! আমাদের টিমের একজন সদস্যকে জানানো হয়েছে, তিনি শীঘ্রই এখানেই আপনাকে উত্তর দেবেন।';
  if (lang === 'banglish') return 'Obosshoi! Amader team er ekjon member ke janano hoyeche, uni khub shiggiri ekhanei apnake reply diben.';
  return "Of course! I've asked a member of our team to take over — they'll reply to you here shortly.";
}

/**
 * Flag the conversation for a human. Atomic: returns false if it was already flagged, so
 * two messages arriving together can't both trigger it (or both send the acknowledgement).
 */
export async function requestHandoff(conversationId: string, reason: HandoffReason): Promise<boolean> {
  const { count } = await prisma.conversation.updateMany({
    where: { id: conversationId, needsHuman: false },
    data: {
      needsHuman: true,
      handoffReason: reason,
      handoffAt: new Date(),
      handoffSummary: null,
      status: 'ACTIVE',
    },
  });
  if (count === 0) return false;
  // The summary is a convenience — never make the customer's reply wait on it.
  void writeHandoffSummary(conversationId).catch((err) =>
    console.error('[handoff] summary failed:', err?.message || err),
  );
  return true;
}

const SUMMARY_MODEL = process.env.HANDOFF_SUMMARY_MODEL || process.env.AGENT_MODEL || 'gemini-3.5-flash-lite';
const SUMMARY_TIMEOUT_MS = 10_000;

async function writeHandoffSummary(conversationId: string) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { cart: true, detectedAddress: true, detectedPhone: true, isComplaint: true },
  });
  const recent = await prisma.message.findMany({
    where: { conversationId, pending: false },
    select: { sender: true, text: true },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });
  const lines = recent
    .reverse()
    .filter((m) => m.text?.trim())
    .map((m) => `${m.sender === 'CUSTOMER' ? 'Customer' : m.sender === 'MERCHANT' ? 'Merchant' : 'AI'}: ${m.text.slice(0, 500)}`);
  if (lines.length === 0) return;

  let summary = fallbackSummary(recent.filter((m) => m.sender === 'CUSTOMER').map((m) => m.text));
  if (ai) {
    const cart = Array.isArray(conversation?.cart) && conversation!.cart.length > 0 ? `Cart: ${JSON.stringify(conversation!.cart)}` : 'Cart: empty';
    const prompt = [
      'You are helping a shop owner take over a customer chat from their AI assistant.',
      'Write a summary in English of at most 3 short bullet points (each under 20 words):',
      'what the customer wants, anything already promised or ordered, and what the owner should do next.',
      'Do not invent facts. Plain text bullets starting with "• ", nothing else.',
      '',
      cart,
      conversation?.isComplaint ? 'The customer has made a complaint.' : '',
      '',
      ...lines,
    ].join('\n');
    try {
      const response: any = await Promise.race([
        ai.models.generateContent({ model: SUMMARY_MODEL, contents: prompt }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('summary timeout')), SUMMARY_TIMEOUT_MS)),
      ]);
      const text = String(response?.text ?? '').trim();
      if (text) summary = text.slice(0, 600);
    } catch (err: any) {
      console.warn('[handoff] AI summary unavailable, using fallback:', err?.message || err);
    }
  }

  // Only write it if the chat is still waiting for a human (it may have been resolved meanwhile).
  await prisma.conversation.updateMany({
    where: { id: conversationId, needsHuman: true },
    data: { handoffSummary: summary },
  });
}

/** No-AI fallback: the customer's last few messages, quoted. */
function fallbackSummary(customerTextsNewestFirst: string[]): string {
  return customerTextsNewestFirst
    .slice(0, 3)
    .reverse()
    .map((t) => `• Customer said: "${t.trim().slice(0, 140)}"`)
    .join('\n');
}
