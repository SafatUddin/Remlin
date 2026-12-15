// Phase 6: merchant session is stored in an HttpOnly cookie (shopmate_session).
// The browser sends it automatically via credentials: 'include' — never localStorage.

const LEGACY_TOKEN_KEY = 'shopmate_token';

/** Remove any legacy JWT left in browser-accessible storage from pre-Phase-6 sessions. */
export function clearLegacyTokenStorage() {
  try {
    localStorage.removeItem(LEGACY_TOKEN_KEY);
    sessionStorage.removeItem(LEGACY_TOKEN_KEY);
  } catch {
    // ignore storage access errors
  }
}

export interface PublicMerchant {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
}

export interface PublicStore {
  id: string;
  name: string;
  businessProfile?: Record<string, any> | null;
}

export interface ProfileStatus {
  profileComplete: boolean;
  missingFields: string[];
}

export interface AuthResponse extends ProfileStatus {
  merchant: PublicMerchant;
  store: PublicStore;
  isAdmin?: boolean;
}

export interface OnboardingResponse extends ProfileStatus {
  merchant: PublicMerchant;
  store: PublicStore;
}

// ── Per-tab session snapshot ──────────────────────────────────────────────
// Lets a browser refresh paint the dashboard immediately instead of showing a spinner
// while /api/me round-trips. It is only a rendering hint: the server (HttpOnly cookie)
// stays the source of truth and every snapshot is re-validated in the background.
// sessionStorage (not localStorage) so it dies with the tab, and it deliberately holds
// NO customer conversations — only the merchant/store identity, catalog and persona.
const SESSION_SNAPSHOT_KEY = 'remlin.session.v1';

export interface SessionSnapshot {
  merchant: PublicMerchant;
  store: PublicStore;
  profileComplete: boolean;
  isAdmin: boolean;
  products?: ApiProduct[];
  isWebsiteConnected?: boolean;
  persona?: ApiPersona;
}

export function readSessionSnapshot(): SessionSnapshot | null {
  try {
    const raw = sessionStorage.getItem(SESSION_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionSnapshot;
    if (!parsed?.merchant?.id || !parsed?.store?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Merge new fields into the snapshot (no-op if there is no snapshot to merge into and no identity given). */
export function saveSessionSnapshot(update: Partial<SessionSnapshot>) {
  try {
    const next = { ...(readSessionSnapshot() ?? {}), ...update } as Partial<SessionSnapshot>;
    if (!next.merchant || !next.store) return;
    sessionStorage.setItem(SESSION_SNAPSHOT_KEY, JSON.stringify(next));
  } catch {
    // Storage full/blocked — the snapshot is only an optimisation.
  }
}

export function clearSessionSnapshot() {
  try {
    sessionStorage.removeItem(SESSION_SNAPSHOT_KEY);
  } catch {
    // ignore
  }
}

export type ApiError = Error & { fieldErrors?: Record<string, string>; status?: number };

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Notify App-level listeners that the merchant's profile is incomplete.
    // This lets dashboard API calls auto-redirect to onboarding without extra round-trips.
    if (res.status === 403 && (data as any)?.code === 'PROFILE_INCOMPLETE') {
      window.dispatchEvent(new CustomEvent('shopmate_profile_incomplete'));
    }
    // A 401 on a normal dashboard call means the session cookie expired or was revoked
    // (e.g. signed out in another tab). Auth endpoints and /api/me answer 401 for
    // legitimate reasons (wrong password, not signed in yet), so they're excluded.
    if (res.status === 401 && !path.startsWith('/api/auth/') && path !== '/api/me') {
      window.dispatchEvent(new CustomEvent('shopmate_session_expired'));
    }
    const err = new Error(data.error || 'Request failed') as ApiError;
    err.status = res.status;
    if ((data as any)?.fieldErrors) err.fieldErrors = (data as any).fieldErrors;
    throw err;
  }
  return data as T;
}

export function signup(input: { fullName: string; businessName: string; email: string; password: string; phone?: string }) {
  return request<AuthResponse>('/api/auth/signup', { method: 'POST', body: JSON.stringify(input) });
}

export function login(input: { email: string; password: string }) {
  return request<AuthResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify(input) });
}

/** Revoke the current session on the server (clears HttpOnly cookie). */
export async function logout(): Promise<void> {
  clearDashboardCache();
  clearSessionSnapshot();
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    // Best-effort revocation; caller clears local auth state regardless.
  }
  clearLegacyTokenStorage();
}

export function fetchMe() {
  return request<AuthResponse>('/api/me');
}

export function updateProfile(input: {
  name?: string;
  phone?: string;
  email?: string;
  currentPassword?: string;
  password?: string;
}) {
  return request<{ merchant: PublicMerchant } & ProfileStatus>('/api/me', { method: 'PATCH', body: JSON.stringify(input) });
}

export function completeProfile(input: {
  name: string;
  storeName: string;
  businessProfile: Record<string, any>;
}) {
  return request<OnboardingResponse>('/api/me/complete-profile', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function exchangeGoogleCode(code: string) {
  return request<AuthResponse>('/api/auth/google/exchange', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

/** Upload a new profile picture. Never uses base64 — sends multipart FormData. */
export async function uploadAvatar(file: File): Promise<{ merchant: PublicMerchant }> {
  const formData = new FormData();
  formData.append('avatar', file);
  const res = await fetch('/api/me/avatar', {
    method: 'POST',
    credentials: 'include',
    body: formData,
    // Do NOT set Content-Type; browser sets it automatically with correct boundary
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to upload avatar');
  return data as { merchant: PublicMerchant };
}

/** Remove the current profile picture. */
export async function deleteAvatar(): Promise<{ merchant: PublicMerchant }> {
  const res = await fetch('/api/me/avatar', {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to remove avatar');
  return data as { merchant: PublicMerchant };
}

export interface ApiProduct {
  id: string;
  name: string;
  sku: string;
  price: number;
  inventory: number;
  status: 'Trained' | 'Pending';
  description?: string;
  imageUrl?: string;
  imageSource?: 'stored' | 'attribute';
  rawAttributes?: Record<string, any>;
}

export interface ProductsResponse {
  products: ApiProduct[];
  isWebsiteConnected?: boolean;
  connectedChannels?: string[];
  catalogSource?: 'CUSTOM' | 'SHOPIFY' | 'WOOCOMMERCE' | 'CSV';
}

export async function listProducts(): Promise<ProductsResponse> {
  const res = await request<ApiProduct[] | ProductsResponse>('/api/products');
  if (Array.isArray(res)) {
    return { products: res, isWebsiteConnected: false };
  }
  return res;
}

export function createProduct(input: { name: string; sku: string; price: number; inventory: number; status?: 'Trained' | 'Pending'; description?: string; rawAttributes?: Record<string, any>; catalogSource?: 'CSV' }) {
  return request<ApiProduct>('/api/products', { method: 'POST', body: JSON.stringify(input) });
}

export function updateProduct(id: string, input: { name: string; sku: string; price: number; inventory: number; status?: 'Trained' | 'Pending'; description?: string; rawAttributes?: Record<string, any> }) {
  return request<ApiProduct>(`/api/products/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteProduct(id: string) {
  return request<void>(`/api/products/${id}`, { method: 'DELETE' });
}

export type BulkProductInput = { name: string; sku: string; price: number; inventory: number; status?: 'Trained' | 'Pending'; description?: string; rawAttributes?: Record<string, any> };

export function createProductsBulk(products: BulkProductInput[], catalogSource: 'CSV') {
  return request<{ created: number; skipped: number; invalid: number }>('/api/products/bulk', {
    method: 'POST',
    body: JSON.stringify({ products, catalogSource }),
  });
}

export function deleteProducts(ids: string[]) {
  return request<{ deletedIds: string[] }>('/api/products/bulk-delete', { method: 'POST', body: JSON.stringify({ ids }) });
}

export function setProductImageUrl(productId: string, imageUrl: string) {
  return request<ApiProduct>(`/api/products/${productId}/image-url`, { method: 'PUT', body: JSON.stringify({ imageUrl }) });
}

/** Upload a product photo. Field name must be "image" to match the backend's multer config. */
export async function uploadProductImage(productId: string, file: File): Promise<ApiProduct> {
  const formData = new FormData();
  formData.append('image', file);
  const res = await fetch(`/api/products/${productId}/image`, {
    method: 'POST',
    credentials: 'include',
    body: formData,
    // Do NOT set Content-Type; browser sets it automatically with correct boundary
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to upload product image');
  return data as ApiProduct;
}

export async function deleteProductImage(productId: string): Promise<ApiProduct> {
  const res = await fetch(`/api/products/${productId}/image`, {
    method: 'DELETE',
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to remove product image');
  return data as ApiProduct;
}

export interface ApiPersona {
  tone: string;
  style: string;
  customInstructions: string;
  autoFinalizeOrdersAlways: boolean;
  openingText?: string;
  openingImageUrl?: string;
  shareBusinessInfo: boolean;
}

export function getPersona() {
  return request<ApiPersona>('/api/persona');
}

export function updatePersona(input: { tone: string; style: string; customInstructions: string; autoFinalizeOrdersAlways?: boolean; openingText?: string; shareBusinessInfo?: boolean }) {
  return request<ApiPersona>('/api/persona', { method: 'PUT', body: JSON.stringify(input) });
}

/** Upload the opening-greeting photo. Field name must be "image" to match the backend's multer config. */
export async function uploadOpeningImage(file: File): Promise<{ openingImageUrl?: string }> {
  const formData = new FormData();
  formData.append('image', file);
  const res = await fetch('/api/persona/opening-image', {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to upload greeting image');
  return data;
}

export async function deleteOpeningImage(): Promise<{ openingImageUrl?: string }> {
  const res = await fetch('/api/persona/opening-image', {
    method: 'DELETE',
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to remove greeting image');
  return data;
}

export interface ApiChatMessage {
  id: string;
  sender: 'customer' | 'ai' | 'merchant';
  text: string;
  imageUrl?: string;
  audioUrl?: string;
  transcript?: string;
  mediaType?: string;
  time: string;
  pending?: boolean;
}

export interface ApiConversation {
  id: string;
  customerName: string;
  avatarUrl?: string;
  platform: 'facebook' | 'instagram' | 'whatsapp' | 'websocket';
  lastMessage: string;
  time: string;
  unread: boolean;
  status: 'Active' | 'AI Managed' | 'Closed';
  messages: ApiChatMessage[];
  isComplaint?: boolean;
  isArchived?: boolean;
  isSpam?: boolean;
  cart?: { sku: string; quantity: number }[];
  detectedAddress?: string;
  detectedPhone?: string;
  orderConfirmed?: boolean;
  orderConfirmationRequested?: boolean;
  needsHuman?: boolean;
  handoffReason?: 'customer_request' | 'complaint' | 'merchant';
  handoffSummary?: string;
  handoffAt?: string;
}

// ── Cart follow-ups ─────────────────────────────────────────────────────
export interface CartFollowUpSettings {
  enabled: boolean;
  delayHours: number;
  message: string;
}

export function getCartFollowUpSettings() {
  return request<CartFollowUpSettings>('/api/cart-followups');
}

export function saveCartFollowUpSettings(input: CartFollowUpSettings) {
  return request<CartFollowUpSettings>('/api/cart-followups', { method: 'PUT', body: JSON.stringify(input) });
}

// ── Quick-reply templates ───────────────────────────────────────────────
export interface ReplyTemplate {
  id: string;
  title: string;
  body: string;
  updatedAt: string;
}

let cachedTemplates: ReplyTemplate[] | null = null;
let inFlightTemplates: Promise<ReplyTemplate[]> | null = null;
const emitTemplates = () => window.dispatchEvent(new CustomEvent('remlin_templates_updated', { detail: cachedTemplates }));
const sortTemplates = (list: ReplyTemplate[]) => [...list].sort((a, b) => a.title.localeCompare(b.title));

export function getCachedReplyTemplates() {
  return cachedTemplates;
}

export function listReplyTemplates(): Promise<ReplyTemplate[]> {
  if (!inFlightTemplates) {
    inFlightTemplates = request<ReplyTemplate[]>('/api/reply-templates')
      .then((data) => {
        cachedTemplates = data;
        emitTemplates();
        return data;
      })
      .finally(() => {
        inFlightTemplates = null;
      });
  }
  return inFlightTemplates;
}

export async function createReplyTemplate(input: { title: string; body: string }) {
  const created = await request<ReplyTemplate>('/api/reply-templates', { method: 'POST', body: JSON.stringify(input) });
  cachedTemplates = sortTemplates([...(cachedTemplates ?? []), created]);
  emitTemplates();
  return created;
}

export async function updateReplyTemplate(id: string, input: { title: string; body: string }) {
  const updated = await request<ReplyTemplate>(`/api/reply-templates/${id}`, { method: 'PUT', body: JSON.stringify(input) });
  cachedTemplates = sortTemplates((cachedTemplates ?? []).map((t) => (t.id === id ? updated : t)));
  emitTemplates();
  return updated;
}

export async function deleteReplyTemplate(id: string) {
  await request<{ success: boolean }>(`/api/reply-templates/${id}`, { method: 'DELETE' });
  cachedTemplates = (cachedTemplates ?? []).filter((t) => t.id !== id);
  emitTemplates();
}

/** Merchant has dealt with a handoff but wants to keep replying manually. */
export function resolveConversationHandoff(id: string) {
  return request<ApiConversation>(`/api/conversations/${id}`, { method: 'PATCH', body: JSON.stringify({ needsHuman: false }) });
}

export function listConversations() {
  return request<ApiConversation[]>('/api/conversations');
}

/** [conversationId, hash] pairs in Inbox order — a cheap "what changed?" check for polling. */
export function listConversationFingerprints() {
  return request<[string, string][]>('/api/conversations/fingerprints');
}

/** Fetch just these conversations (max 100), with messages and orders. */
export function listConversationsByIds(ids: string[]) {
  return request<ApiConversation[]>(`/api/conversations?ids=${ids.map(encodeURIComponent).join(',')}`);
}

export function updateConversationStatus(id: string, status: 'Active' | 'AI Managed' | 'Closed') {
  return request<ApiConversation>(`/api/conversations/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
}

export function updateConversationCart(id: string, cart: { sku: string; quantity: number }[]) {
  return request<ApiConversation>(`/api/conversations/${id}`, { method: 'PATCH', body: JSON.stringify({ cart }) });
}

export function updateConversationComplaint(id: string, isComplaint: boolean) {
  return request<ApiConversation>(`/api/conversations/${id}`, { method: 'PATCH', body: JSON.stringify({ isComplaint }) });
}

export function updateConversationArchived(id: string, isArchived: boolean) {
  return request<ApiConversation>(`/api/conversations/${id}`, { method: 'PATCH', body: JSON.stringify({ isArchived }) });
}

export function updateConversationSpam(id: string, isSpam: boolean) {
  return request<ApiConversation>(`/api/conversations/${id}`, { method: 'PATCH', body: JSON.stringify({ isSpam }) });
}

export function deleteConversation(id: string) {
  return request<{ success: boolean }>(`/api/conversations/${id}`, { method: 'DELETE' });
}

export function sendConversationMessage(
  id: string,
  text: string,
  sender: 'customer' | 'merchant' = 'customer',
  discardDraftId?: string
) {
  return request<ApiConversation>(`/api/conversations/${id}/messages`, {
    method: 'POST',
    body: JSON.stringify({ text, sender, discardDraftId }),
  });
}

export function approveDraftMessage(conversationId: string, messageId: string) {
  return request<ApiConversation>(`/api/conversations/${conversationId}/messages/${messageId}/approve`, {
    method: 'POST',
  });
}

export interface ApiNotification {
  id: string;
  type: 'message' | 'inventory' | 'order';
  title: string;
  body: string;
  time: string | null;
  platform: 'facebook' | 'instagram' | 'whatsapp' | 'websocket' | 'system';
  orderId?: string;
  conversationId?: string | null;
  customerName?: string;
}

let cachedNotifications: ApiNotification[] | null = null;
let inFlightNotifications: Promise<ApiNotification[]> | null = null;

export function getCachedNotifications(): ApiNotification[] | null {
  return cachedNotifications;
}

export function listNotifications(): Promise<ApiNotification[]> {
  if (!inFlightNotifications) {
    inFlightNotifications = request<ApiNotification[]>('/api/notifications')
      .then((data) => {
        cachedNotifications = data;
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('shopmate_notifications_updated', { detail: data }));
        }
        return data;
      })
      .finally(() => {
        inFlightNotifications = null;
      });
  }
  return inFlightNotifications;
}

export interface ApiChannel {
  type: 'facebook' | 'instagram' | 'whatsapp' | 'websocket' | 'shopify' | 'woocommerce';
  connected: boolean;
  name: string | null;
}

let cachedChannels: ApiChannel[] | null = null;
let inFlightChannels: Promise<ApiChannel[]> | null = null;

export function getCachedChannels(): ApiChannel[] | null {
  return cachedChannels;
}

export function listChannels(): Promise<ApiChannel[]> {
  if (!inFlightChannels) {
    inFlightChannels = request<ApiChannel[]>('/api/channels')
      .then((data) => {
        cachedChannels = data;
        return data;
      })
      .finally(() => {
        inFlightChannels = null;
      });
  }
  return inFlightChannels;
}

export async function disconnectChannel(type: string) {
  const res = await request<{ success: boolean }>(`/api/channels/${type}`, { method: 'DELETE' });
  if (cachedChannels) {
    cachedChannels = cachedChannels.map((c) => (c.type === type ? { ...c, connected: false, name: null } : c));
  }
  return res;
}

export type CatalogSource = 'CUSTOM' | 'SHOPIFY' | 'WOOCOMMERCE' | 'CSV';

let cachedCatalogSource: CatalogSource | null = null;
let inFlightCatalogSource: Promise<{ catalogSource: CatalogSource }> | null = null;

export function getCachedCatalogSource(): CatalogSource | null {
  return cachedCatalogSource;
}

export function getCatalogSource(): Promise<{ catalogSource: CatalogSource }> {
  if (!inFlightCatalogSource) {
    inFlightCatalogSource = request<{ catalogSource: CatalogSource }>('/api/catalog/source')
      .then((data) => {
        cachedCatalogSource = data.catalogSource;
        return data;
      })
      .finally(() => {
        inFlightCatalogSource = null;
      });
  }
  return inFlightCatalogSource;
}

export async function setCatalogSource(catalogSource: CatalogSource) {
  const res = await request<{ catalogSource: CatalogSource }>('/api/catalog/source', {
    method: 'PUT',
    body: JSON.stringify({ catalogSource }),
  });
  cachedCatalogSource = res.catalogSource;
  return res;
}

export function connectWhatsAppChannel(input: { phoneNumberId: string; accessToken: string; phoneNumber?: string }) {
  return request<{ success: boolean }>('/api/channels/whatsapp/connect', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export interface WhatsAppPairingState {
  status: 'idle' | 'starting' | 'qr' | 'connected' | 'error';
  qr: string | null;
  phone: string | null;
  error: string | null;
}

export function startWhatsAppPairing() {
  return request<WhatsAppPairingState>('/api/channels/local/whatsapp/start', { method: 'POST' });
}

export function getWhatsAppPairingStatus() {
  return request<WhatsAppPairingState>('/api/channels/local/whatsapp/status');
}

export function connectWidgetChannel() {
  return request<{ success: boolean; widgetKey: string }>('/api/channels/widget/connect', {
    method: 'POST',
  });
}

export function connectShopifyChannel(input: { domain: string; accessToken: string }) {
  return request<{ success: boolean; name: string }>('/api/channels/shopify/connect', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function syncShopifyChannel() {
  return request<{ success: boolean; created: number; updated: number; total: number }>('/api/channels/shopify/sync', {
    method: 'POST',
  });
}

export function connectWooCommerceChannel(input: { url: string; consumerKey: string; consumerSecret: string }) {
  return request<{ success: boolean; name: string }>('/api/channels/woocommerce/connect', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function syncWooCommerceChannel() {
  return request<{ success: boolean; created: number; updated: number; total: number }>('/api/channels/woocommerce/sync', {
    method: 'POST',
  });
}

// Mint a one-time opaque connect code, then navigate to the OAuth start URL.
// Session JWTs are never placed in query strings.
export async function getShopifyConnectUrl(domain: string): Promise<string> {
  const { code } = await request<{ code: string }>('/api/channels/shopify/prepare', {
    method: 'POST',
    body: JSON.stringify({ domain }),
  });
  return `/api/channels/shopify/connect?code=${encodeURIComponent(code)}`;
}

export async function getFacebookConnectUrl(): Promise<string> {
  const { code } = await request<{ code: string }>('/api/channels/facebook/prepare', {
    method: 'POST',
  });
  return `/api/channels/facebook/connect?code=${encodeURIComponent(code)}`;
}

// Full-page redirect to the Google OAuth consent screen (no auth token required —
// this is the merchant login/signup entry point, not a channel connection).
export function getGoogleConnectUrl(): string {
  return '/api/auth/google/connect';
}

export interface FacebookPendingPage {
  id: string;
  name: string;
}

export function getFacebookPendingPages(pendingCode: string) {
  return request<{ pages: FacebookPendingPage[] }>(`/api/channels/facebook/pending?code=${encodeURIComponent(pendingCode)}`);
}

export function selectFacebookPage(pendingCode: string, pageId: string) {
  return request<{ success: boolean }>('/api/channels/facebook/select', {
    method: 'POST',
    body: JSON.stringify({ pendingCode, pageId }),
  });
}

export interface WhatsAppPendingNumber {
  id: string;
  display_phone_number: string;
  name?: string;
}

export function getWhatsAppPendingNumbers(pendingCode: string) {
  return request<{ numbers: WhatsAppPendingNumber[] }>(`/api/channels/whatsapp/pending?code=${encodeURIComponent(pendingCode)}`);
}

export function selectWhatsAppNumber(pendingCode: string, phoneNumberId: string) {
  return request<{ success: boolean }>('/api/channels/whatsapp/select', {
    method: 'POST',
    body: JSON.stringify({ pendingCode, phoneNumberId }),
  });
}

export interface ApiOrderItem {
  sku: string;
  name: string;
  price: number;
  quantity: number;
}

import type { OrderStatusLabel } from '../../shared/orderStatus';

export interface ApiOrder {
  id: string;
  conversationId: string | null;
  items: ApiOrderItem[];
  customerName: string;
  customerPhone: string | null;
  address: string;
  status: OrderStatusLabel;
  total: number;
  createdAt: string;
  trackingCode?: string | null;
  trackingUrl?: string | null;
}

let cachedOrders: ApiOrder[] | null = null;
let inFlightOrders: Promise<ApiOrder[]> | null = null;

export function getCachedOrders(): ApiOrder[] | null {
  return cachedOrders;
}

export function listOrders(): Promise<ApiOrder[]> {
  if (!inFlightOrders) {
    inFlightOrders = request<ApiOrder[]>('/api/orders')
      .then((data) => {
        cachedOrders = data;
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('shopmate_orders_updated', { detail: data }));
        }
        return data;
      })
      .finally(() => {
        inFlightOrders = null;
      });
  }
  return inFlightOrders;
}

export async function updateOrderStatus(id: string, status: OrderStatusLabel, trackingCode?: string) {
  const updated = await request<ApiOrder>(`/api/orders/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, trackingCode }),
  });
  if (cachedOrders) {
    cachedOrders = cachedOrders.map((o) => (o.id === id ? updated : o));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('shopmate_orders_updated', { detail: cachedOrders }));
    }
  }
  return updated;
}

export async function createOrderFromConversation(conversationId: string, input: { customerName?: string; customerPhone?: string; address: string }) {
  const created = await request<ApiOrder>(`/api/conversations/${conversationId}/orders`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
  if (cachedOrders) {
    cachedOrders = [created, ...cachedOrders.filter((o) => o.id !== created.id)];
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('shopmate_orders_updated', { detail: cachedOrders }));
    }
  }
  // Refresh notifications in background so the new order notification is ready immediately
  void listNotifications().catch(() => {});
  return created;
}

export interface ApiAnalyticsActivity {
  id: string;
  type: 'order' | 'complaint' | 'inventory';
  title: string;
  body: string;
  time: string | null;
}

export interface ApiAnalytics {
  range: number;
  series: { date: string; conversations: number; convertedSales: number; customerMessages: number; aiReplies: number; humanReplies: number }[];
  kpis: {
    automationRate: number;
    automationRateDeltaPoints: number | null;
    averageResponseTimeSeconds: number | null;
    orderCount: number;
    orderUpliftPercent: number | null;
    revenue: number;
    aiMessages: number;
    complaints: number;
    customerMessages: number;
    aiReplies: number;
    humanReplies: number;
    peopleReached: number;
    averageAiResponseTimeSeconds: number | null;
    averageHumanResponseTimeSeconds: number | null;
    longestWaitingSeconds: number | null;
    waitingConversations: number;
    slaBreachRate: number;
    averageHandlingTimeSeconds: number | null;
    medianAiResponseSeconds: number | null;
    medianHumanResponseSeconds: number | null;
    aiAloneConversations: number;
    humanSteppedIn: number;
  };
  hourly: number[];
  currentSplit: { aiManaged: number; humanActive: number; closed: number };
  handoffs: { requestsToHumans: number; autoReturned: number; totalEvents: number; averageEventsPerDay: number };
  busiestPages: { page: string; conversations: number }[];
  bySource: { source: string; conversations: number }[];
  aiHealth: {
    totalMessages: number;
    averageLatencyMs: number | null;
    fallbackRate: number;
    tokensUsed: number;
    modelBreakdown: { model: string; count: number; percentage: number }[];
  };
  recentActivity: ApiAnalyticsActivity[];
}

const cachedAnalyticsByRange = new Map<number, ApiAnalytics>();
const inFlightAnalyticsByRange = new Map<number, Promise<ApiAnalytics>>();

export function getCachedAnalytics(range = 30): ApiAnalytics | null {
  return cachedAnalyticsByRange.get(range) ?? null;
}

export function fetchAnalytics(range = 30): Promise<ApiAnalytics> {
  const existing = inFlightAnalyticsByRange.get(range);
  if (existing) return existing;
  const p = request<ApiAnalytics>(`/api/analytics?range=${range}`)
    .then((data) => {
      cachedAnalyticsByRange.set(range, data);
      return data;
    })
    .finally(() => {
      inFlightAnalyticsByRange.delete(range);
    });
  inFlightAnalyticsByRange.set(range, p);
  return p;
}

export interface CourierStatus {
  provider: 'pathao' | 'steadfast' | null;
  connected: boolean;
  skipped: boolean;
  webhookToken: string | null;
  webhookUrls: { pathao: string | null; steadfast: string | null };
}

let cachedCourier: CourierStatus | null = null;
let inFlightCourier: Promise<CourierStatus> | null = null;

export function getCachedCourier(): CourierStatus | null {
  return cachedCourier;
}

export function clearDashboardCache() {
  cachedOrders = null;
  inFlightOrders = null;
  cachedNotifications = null;
  inFlightNotifications = null;
  cachedCourier = null;
  inFlightCourier = null;
  cachedChannels = null;
  inFlightChannels = null;
  cachedCatalogSource = null;
  inFlightCatalogSource = null;
  cachedAnalyticsByRange.clear();
  inFlightAnalyticsByRange.clear();
  cachedTemplates = null;
  inFlightTemplates = null;
}

export function getCourier(): Promise<CourierStatus> {
  if (!inFlightCourier) {
    inFlightCourier = request<CourierStatus>('/api/courier')
      .then((data) => {
        cachedCourier = data;
        return data;
      })
      .finally(() => {
        inFlightCourier = null;
      });
  }
  return inFlightCourier;
}

export async function saveCourier(provider: 'pathao' | 'steadfast', keys: Record<string, string>) {
  const status = await request<CourierStatus>('/api/courier', { method: 'PUT', body: JSON.stringify({ provider, keys }) });
  cachedCourier = status;
  return status;
}

export async function disconnectCourier() {
  const status = await request<CourierStatus>('/api/courier', { method: 'DELETE' });
  cachedCourier = status;
  return status;
}

export async function skipCourier() {
  const status = await request<CourierStatus>('/api/courier/skip', { method: 'POST' });
  cachedCourier = status;
  return status;
}
