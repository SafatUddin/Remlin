import type { ApiOrder } from './lib/api';

export type Tab =
  | 'landing'
  | 'login'
  | 'signup'
  | 'onboarding'
  | 'inbox'
  | 'catalog'
  | 'persona'
  | 'orders'
  | 'notifications'
  | 'analytics'
  | 'integrations'
  | 'settings'
  | 'support'
  | 'admin';

export interface Product {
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

export interface ChatMessage {
  id: string;
  sender: 'customer' | 'ai' | 'merchant';
  text: string;
  time: string;
  isImage?: boolean;
  imageUrl?: string;
  audioUrl?: string;
  transcript?: string;
  mediaType?: string;
  pending?: boolean;
}

export interface Conversation {
  id: string;
  customerName: string;
  avatarUrl?: string;
  platform: 'facebook' | 'instagram' | 'whatsapp' | 'websocket';
  lastMessage: string;
  time: string;
  unread: boolean;
  status: 'Active' | 'AI Managed' | 'Closed';
  messages: ChatMessage[];
  lastProductViewed?: string;
  isComplaint?: boolean;
  isArchived?: boolean;
  isSpam?: boolean;
  cart?: { sku: string; quantity: number }[];
  detectedAddress?: string;
  detectedPhone?: string;
  orderConfirmed?: boolean;
  orderConfirmationRequested?: boolean;
  suggestedProducts?: string[];
  orders?: ApiOrder[];
  /** A person needs to take over (customer asked for one, or a complaint was confirmed). */
  needsHuman?: boolean;
  handoffReason?: 'customer_request' | 'complaint' | 'merchant';
  handoffSummary?: string;
  handoffAt?: string;
}

export interface Integration {
  id: string;
  name: string;
  description: string;
  connected: boolean;
  statusText: string;
  hasAction: boolean;
  actionText?: string;
  logoType: 'facebook' | 'instagram' | 'whatsapp' | 'shopify' | 'woocommerce' | 'websocket';
}

export interface AIPersona {
  tone: string;
  style: 'bullets' | 'narrative';
  customInstructions: string;
  autoFinalizeOrdersAlways?: boolean;
  openingText?: string;
  openingImageUrl?: string;
  shareBusinessInfo: boolean;
}

export interface DailyMetric {
  date: string;
  conversations: number;
  convertedSales: number;
}

export interface RecentActivity {
  id: string;
  type: 'checkout' | 'inquiry' | 'alert';
  orderId?: string;
  time: string;
  title: string;
  description: string;
  badge?: string;
  price?: number;
  productName?: string;
}
