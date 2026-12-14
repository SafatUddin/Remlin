import { Type } from '@google/genai';
import { ai } from './gemini';

export interface SharedPostMedia {
  kind: 'video' | 'reel' | 'post';
  url?: string;
  title?: string;
}

export interface SharedMediaCatalogItem {
  sku: string;
  name: string;
  price: number;
  inventory: number;
  description?: string | null;
}

export interface SharedMediaAnalysis {
  summary: string;
  matchType: 'exact' | 'similar' | 'none';
  matchedSku: string | null;
}

const MAX_VIDEO_BYTES = 15 * 1024 * 1024; // 15 MB cap for fast inline Gemini video analysis
const MEDIA_FETCH_TIMEOUT_MS = 8000;
const MEDIA_MODEL = process.env.MEDIA_ANALYSIS_MODEL || 'gemini-3.5-flash-lite';
const MEDIA_FALLBACK_MODEL = process.env.MEDIA_FALLBACK_MODEL || 'gemini-3.5-flash-lite';

function isAllowedRemoteUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.startsWith('10.') ||
      host.startsWith('127.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80:') ||
      host.startsWith('::ffff:127.') ||
      host.startsWith('::ffff:10.') ||
      host.startsWith('::ffff:169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function isMetaMediaHost(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return (
      host === 'graph.facebook.com' ||
      host.endsWith('.fbcdn.net') ||
      host.endsWith('.cdninstagram.com') ||
      host.endsWith('.fbsbx.com')
    );
  } catch {
    return false;
  }
}

async function safeFetch(
  initialUrl: string,
  opts: { signal: AbortSignal; accessToken?: string; userAgent?: string; maxRedirects?: number },
): Promise<Response | null> {
  let currentUrl = initialUrl;
  const maxRedirects = opts.maxRedirects ?? 3;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (!isAllowedRemoteUrl(currentUrl)) return null;
    const headers: Record<string, string> = {};
    if (opts.userAgent) headers['User-Agent'] = opts.userAgent;
    // Only attach Meta token to verified Meta media/graph hostnames (never across third-party redirects)
    if (opts.accessToken && isMetaMediaHost(currentUrl)) {
      headers['Authorization'] = `Bearer ${opts.accessToken}`;
    }
    const res = await fetch(currentUrl, { headers, signal: opts.signal, redirect: 'manual' });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) return null;
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }
    return res;
  }
  return null;
}

async function downloadMediaBuffer(
  url: string,
  accessToken?: string,
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  if (!isAllowedRemoteUrl(url)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MEDIA_FETCH_TIMEOUT_MS);
  try {
    const res = await safeFetch(url, { signal: controller.signal, accessToken });
    if (!res || !res.ok) return null;
    const contentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const contentLength = Number(res.headers.get('content-length') || 0);
    if (contentLength > MAX_VIDEO_BYTES) return null;

    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_VIDEO_BYTES) return null;
    const buffer = Buffer.from(arrayBuffer);

    if (contentType.startsWith('video/') || contentType.startsWith('image/')) {
      return { buffer, mimeType: contentType };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchHtmlOgMeta(url: string): Promise<{ title?: string; description?: string; imageUrl?: string } | null> {
  if (!isAllowedRemoteUrl(url)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await safeFetch(url, {
      signal: controller.signal,
      userAgent: 'Mozilla/5.0 (compatible; RemlinBot/1.0)',
    });
    if (!res || !res.ok) return null;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/html')) return null;
    const html = (await res.text()).slice(0, 50_000);
    const getMeta = (prop: string) => {
      const m =
        html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i')) ||
        html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, 'i'));
      return m?.[1]?.trim();
    };
    const title = getMeta('og:title') || html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim();
    const description = getMeta('og:description') || getMeta('description');
    const imageUrl = getMeta('og:image');
    if (!title && !description && !imageUrl) return null;
    return { title, description, imageUrl };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function runGeminiMediaAnalysis(
  parts: any[],
  catalog: SharedMediaCatalogItem[],
): Promise<SharedMediaAnalysis | null> {
  if (!ai) return null;
  const catalogSummary = catalog.length > 0
    ? catalog.slice(0, 60).map((p) => `- SKU=${p.sku} | ${p.name} | Price=${p.price} | Stock=${p.inventory}${p.description ? ` | ${p.description.slice(0, 80)}` : ''}`).join('\n')
    : 'Catalog is empty.';

  const prompt = `A customer shared a social media post, video, or Reel with our store in chat.
Analyze the shared media/caption and match any product featured in it against our store catalog below.

Store Catalog:
${catalogSummary}

Return JSON with:
- summary: concise 1-2 sentence description of what the post/video/Reel shows or talks about.
- matchType: "exact" if the featured product clearly matches a catalog SKU, "similar" if we have a close alternative, or "none" if it's not a product we sell or not in catalog.
- matchedSku: the exact SKU string from Store Catalog when matchType is "exact" or "similar", otherwise null.`;

  for (const model of [MEDIA_MODEL, MEDIA_FALLBACK_MODEL]) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ text: prompt }, ...parts] }],
        config: {
          temperature: 0,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              matchType: { type: Type.STRING, enum: ['exact', 'similar', 'none'] },
              matchedSku: { type: Type.STRING, nullable: true },
            },
            required: ['summary', 'matchType'],
          },
        },
      });
      const parsed = JSON.parse(response.text || '{}');
      const validSkus = new Set(catalog.map((c) => c.sku));
      const matchedSku = typeof parsed.matchedSku === 'string' && validSkus.has(parsed.matchedSku)
        ? parsed.matchedSku
        : null;
      const matchType: SharedMediaAnalysis['matchType'] =
        matchedSku && (parsed.matchType === 'exact' || parsed.matchType === 'similar')
          ? parsed.matchType
          : 'none';
      return {
        summary: typeof parsed.summary === 'string' && parsed.summary.trim()
          ? parsed.summary.trim().slice(0, 300)
          : 'Shared post/video',
        matchType,
        matchedSku,
      };
    } catch (err: any) {
      console.warn(`Shared media analysis (${model}) failed:`, err?.message || err);
    }
  }
  return null;
}

/**
 * Understands a customer-shared Facebook/Instagram post, video, or Reel and matches it
 * against the store's product catalog so the AI agent can reply accurately.
 */
export async function analyzeSharedPostMedia(
  media: SharedPostMedia,
  catalog: SharedMediaCatalogItem[],
  accessToken?: string,
): Promise<SharedMediaAnalysis | null> {
  const parts: any[] = [];
  const captionHints: string[] = [];

  if (media.title?.trim()) {
    captionHints.push(`Shared ${media.kind} title/caption: ${media.title.trim()}`);
  }

  if (media.url) {
    // 1) Try direct video/image download first (e.g. Messenger/IG video or Reel CDN URL)
    const downloaded = await downloadMediaBuffer(media.url, accessToken);
    if (downloaded) {
      parts.push({
        inlineData: {
          mimeType: downloaded.mimeType,
          data: downloaded.buffer.toString('base64'),
        },
      });
    } else {
      // 2) Otherwise try reading Open Graph metadata from a shared post link
      const og = await fetchHtmlOgMeta(media.url);
      if (og?.title) captionHints.push(`Post OG title: ${og.title}`);
      if (og?.description) captionHints.push(`Post OG description: ${og.description}`);
      if (og?.imageUrl) {
        const ogImg = await downloadMediaBuffer(og.imageUrl, accessToken);
        if (ogImg) {
          parts.push({
            inlineData: {
              mimeType: ogImg.mimeType,
              data: ogImg.buffer.toString('base64'),
            },
          });
        }
      }
    }
  }

  if (captionHints.length > 0) {
    parts.push({ text: captionHints.join('\n') });
  }

  if (parts.length === 0) {
    return {
      summary: `Customer shared a ${media.kind}${media.url ? ` (${media.url})` : ''}, but the media could not be accessed directly.`,
      matchType: 'none',
      matchedSku: null,
    };
  }

  return await runGeminiMediaAnalysis(parts, catalog);
}
