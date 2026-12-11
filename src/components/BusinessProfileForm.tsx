import React, { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { ArrowRight, Truck, MessageSquare } from 'lucide-react';
import { completeProfile } from '../lib/api';
import type { PublicMerchant, PublicStore, OnboardingResponse } from '../lib/api';
import AutoTextarea from './AutoTextarea';
import { Feedback } from './profile/ProfileFormParts';
import type { FeedbackProps } from './profile/ProfileFormParts';

interface BusinessProfileFormProps {
  merchant: PublicMerchant;
  store: PublicStore;
  onComplete: (response: OnboardingResponse) => void;
  submitLabel?: string;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
type MsgKey = 'ready' | 'transit' | 'out' | 'delivered' | 'failed';
const ORDER_MSGS: [MsgKey, string, string][] = [
  ['ready', 'Ready to ship', 'When the parcel is packed and waits for the courier.'],
  ['transit', 'In transit', 'When the parcel is handed to the courier — with the tracking link.'],
  ['out', 'Out for delivery', 'When the courier reports the rider is on the way, with the cash to keep ready.'],
  ['delivered', 'Delivered', 'The thank-you and the review request.'],
  ['failed', 'Delivery failed', 'When the courier could not deliver — the customer is asked when to try again.'],
];
const MSG_DEFAULT: Record<MsgKey, boolean> = { ready: false, transit: true, out: true, delivered: true, failed: true };

const inputCls = 'zone-b-input w-full px-3.5 py-2.5 text-[13.5px] text-white placeholder-white/35 disabled:opacity-50';

export default function BusinessProfileForm({ merchant, store, onComplete, submitLabel = 'Save and continue' }: BusinessProfileFormProps) {
  const bp = (store.businessProfile || {}) as Record<string, any>;
  const [f, setF] = useState({
    name: store.name || '',
    sell: bp.sell || '',
    hours: bp.hours || '',
    hotline: bp.hotline || '',
    address: bp.address || '',
    inC: bp.inC ?? '70', inF: bp.inF ?? '1', inS: bp.inS ?? '2',
    outC: bp.outC ?? '130', outF: bp.outF ?? '3', outS: bp.outS ?? '5',
    off: (bp.off as string[]) || [],
    msgs: { ...MSG_DEFAULT, ...(bp.msgs && !Array.isArray(bp.msgs) ? bp.msgs : {}) } as Record<MsgKey, boolean>,
    extra: bp.extra || '',
    pay: bp.pay || '',
    returns: bp.returns || '',
    addr: (bp.addr as string) || 'sir',
    firstName: !!bp.firstName,
  });
  const set = (k: keyof typeof f, v: any) => setF((p) => ({ ...p, [k]: v }));

  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<FeedbackProps | null>(null);

  const fail = (message: string) => {
    setFeedback({ type: 'error', message });
    setTimeout(() => setFeedback(null), 5000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setFeedback(null);
    setSaving(true);
    try {
      const response = await completeProfile({
        name: merchant.name,
        storeName: f.name.trim(),
        businessProfile: {
          sell: f.sell.trim(), hotline: f.hotline.trim(), address: f.address.trim(),
          hours: f.hours, inC: f.inC, inF: f.inF, inS: f.inS, outC: f.outC, outF: f.outF, outS: f.outS,
          off: f.off, msgs: f.msgs, extra: f.extra, pay: f.pay, returns: f.returns,
          addr: f.addr, firstName: f.firstName,
        },
      });
      onComplete(response);
    } catch (err: any) {
      if (err?.fieldErrors && typeof err.fieldErrors === 'object') {
        setFieldErrors(err.fieldErrors);
        fail('Please fix the errors below.');
      } else {
        fail(err?.message || 'Failed to save. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  const fg = (label: string, key: string | null, control: React.ReactNode, help?: string, full = false) => (
    <div className={`flex flex-col gap-1.5 ${full ? 'md:col-span-2' : ''}`}>
      <label className="font-sans text-[13px] font-medium text-white/85">{label}</label>
      {control}
      {key && fieldErrors[key] ? (
        <span className="font-sans text-[12px] text-[#ff9d92]">{fieldErrors[key]}</span>
      ) : help ? (
        <span className="font-sans text-[12px] text-white/50 leading-relaxed">{help}</span>
      ) : null}
    </div>
  );
  const inp = (k: keyof typeof f, placeholder: string, type = 'text', extra: Record<string, any> = {}) => (
    <input type={type} value={f[k] as string} onChange={(e) => set(k, e.target.value)} placeholder={placeholder} disabled={saving} required className={inputCls} {...extra} />
  );
  const area = (k: keyof typeof f, placeholder: string, rows = 3) => (
    <AutoTextarea value={f[k] as string} onChange={(e) => set(k, e.target.value)} placeholder={placeholder} rows={rows} disabled={saving} required className={inputCls} />
  );
  const radio = (k: keyof typeof f, value: string, label: string) => (
    <label className="flex items-center gap-2.5 font-sans text-[13.5px] text-white/85 cursor-pointer">
      <input type="radio" name={k} checked={f[k] === value} onChange={() => set(k, value)} className="w-4 h-4 accent-white" />
      {label}
    </label>
  );

  return (
    <form onSubmit={handleSubmit} className="w-full flex flex-col gap-5">
      {/* Row 1: Business profile & Delivery side by side */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
        <section className="zone-b-grey2 p-5 sm:p-6 flex flex-col gap-5">
          <div>
            <h3 className="text-[15px] font-semibold text-white tracking-[-0.01em]">Business profile</h3>
            <p className="text-[13px] text-white/55 mt-1 leading-relaxed">
              Details your AI assistant shares with customers about your store.
            </p>
          </div>

          <div className="border-t border-white/[0.08]" />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
            {fg('Business name', 'storeName', inp('name', 'Your shop name', 'text', { autoComplete: 'organization' }), 'The name your customers know.')}
            {fg('What do you sell?', 'sell', inp('sell', 'Women’s clothing'), 'Clothing, cosmetics, electronics, etc.')}
            {fg('Open hours', 'hours', inp('hours', '10am–8pm, Sat–Thu'), 'So the assistant never promises off-hours calls.')}
            {fg('Hotline', 'hotline', inp('hotline', '01XXXXXXXXX', 'tel', { autoComplete: 'tel' }), 'Shared when a customer asks for a person.')}
            <div className="sm:col-span-2">
              {fg('Address', 'address', inp('address', 'House 12, Road 4, Dhanmondi, Dhaka', 'text', { autoComplete: 'street-address' }), 'Your store or pickup location.')}
            </div>
          </div>
        </section>

        <section className="zone-b-grey2 p-5 sm:p-6 flex flex-col gap-5">
          <div>
            <h3 className="font-sans text-[15px] font-semibold text-white tracking-[-0.01em] flex items-center gap-2">
              <Truck className="h-4 w-4 text-white/60" />
              Delivery
            </h3>
            <p className="font-sans text-[13px] text-white/55 mt-1 leading-relaxed">
              Quoted to customers in chat and added to order totals automatically.
            </p>
          </div>

          <div className="border-t border-white/[0.08]" />

          <div className="flex flex-col gap-4">
            {([['Inside Dhaka', 'inC', 'inF', 'inS'], ['Outside Dhaka', 'outC', 'outF', 'outS']] as const).map(([label, c, fa, sl]) => (
              <div key={label} className="flex flex-col gap-2.5">
                <span className="font-sans text-[13px] font-semibold text-white/90">{label}</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {fg('Charge (BDT)', c, inp(c, '', 'number', { min: 0 }))}
                  {fg('Fastest (days)', fa, inp(fa, '', 'number', { min: 0 }))}
                  {fg('Slowest (days)', sl, inp(sl, '', 'number', { min: 0 }))}
                </div>
              </div>
            ))}

            <p className="font-sans text-[12px] text-white/50">
              Days are counted from when the parcel is handed to the courier.
            </p>

            <div className="flex flex-col gap-2.5 pt-1">
              <span className="font-sans text-[13px] font-medium text-white/85">Days you do not ship</span>
              <div className="flex flex-wrap gap-2">
                {DAYS.map((d) => {
                  const on = f.off.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={on}
                      onClick={() => set('off', on ? f.off.filter((x) => x !== d) : [...f.off, d])}
                      className={`px-3.5 py-1.5 rounded-xl font-sans text-[13px] font-medium border transition-all cursor-pointer ${
                        on
                          ? 'bg-gradient-to-b from-white/20 to-white/10 border-white/35 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]'
                          : 'bg-white/[0.03] border-white/[0.08] text-white/60 hover:text-white hover:bg-white/[0.08]'
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Row 2: Order status updates & Policies / assistant tone side by side */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
        <section className="zone-b-grey2 p-5 sm:p-6 flex flex-col gap-5">
          <div>
            <h3 className="font-sans text-[15px] font-semibold text-white tracking-[-0.01em] flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-white/60" />
              Order status updates
            </h3>
            <p className="font-sans text-[13px] text-white/55 mt-1 leading-relaxed">
              Sent automatically in chat when you update an order status (within the 24-hour messaging window).
            </p>
          </div>

          <div className="border-t border-white/[0.08]" />

          <div className="flex flex-col gap-2.5">
            {ORDER_MSGS.map(([k, n, d]) => (
              <label
                key={n}
                className="rounded-xl bg-white/[0.025] hover:bg-white/[0.045] border border-white/[0.08] flex items-start gap-3 p-3.5 cursor-pointer transition-colors"
              >
                <input
                  type="checkbox"
                  checked={f.msgs[k]}
                  onChange={(e) => set('msgs', { ...f.msgs, [k]: e.target.checked })}
                  className="mt-0.5 w-4 h-4 accent-white shrink-0"
                />
                <span className="flex flex-col gap-0.5 min-w-0">
                  <span className="font-sans text-[13.5px] font-medium text-white">{n}</span>
                  <span className="font-sans text-[12px] text-white/55 leading-relaxed">{d}</span>
                </span>
              </label>
            ))}
          </div>
        </section>

        <section className="zone-b-grey2 p-5 sm:p-6 flex flex-col gap-5">
          <div>
            <h3 className="font-sans text-[15px] font-semibold text-white tracking-[-0.01em]">
              Policies & assistant tone
            </h3>
            <p className="font-sans text-[13px] text-white/55 mt-1 leading-relaxed">
              Payment terms, return rules, and how your assistant addresses customers.
            </p>
          </div>

          <div className="border-t border-white/[0.08]" />

          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {fg('Delivery notes', 'extra', area('extra', 'Free delivery on orders above BDT 2,000. Outside Dhaka the delivery charge is paid in advance.', 2), 'Free delivery thresholds, advance charges, or weight rules.')}
              {fg('Payment methods', 'pay', area('pay', 'Cash on delivery. bKash: 01XXXXXXXXX (personal). Outside Dhaka, the delivery charge is paid in advance.', 2), 'COD, bKash/Nagad details, and any advance requirements.')}
            </div>

            {fg('Returns and exchange', 'returns', area('returns', 'Exchange within 3 days if the product is unused and the tag is on. No cash refunds.', 2), 'Time window and conditions — or write “No returns or exchanges”.')}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              {fg('Language', null, (
                <div className={`${inputCls} opacity-65 cursor-not-allowed select-none`} aria-readonly="true">
                  Bangla / English / Banglish
                </div>
              ), 'Automatically matches the customer’s language.')}
              {fg('Customer greeting style', null, (
                <div className="flex flex-col gap-2 pt-1">
                  {radio('addr', 'sir', 'Sir / Ma’am')}
                  {radio('addr', 'bhaiya', 'Bhaiya / Apu')}
                  <label className="flex items-center gap-2.5 font-sans text-[13.5px] text-white/85 cursor-pointer">
                    <input type="checkbox" checked={f.firstName} onChange={(e) => set('firstName', e.target.checked)} className="w-4 h-4 accent-white" />
                    Include customer’s first name
                  </label>
                </div>
              ), 'For example: “Rina, Ma’am”.')}
            </div>
          </div>
        </section>
      </div>

      <AnimatePresence mode="wait">
        {feedback && <Feedback key="form-fb" type={feedback.type} message={feedback.message} />}
      </AnimatePresence>

      <div className="flex flex-wrap items-center gap-4 pt-1">
        <button
          type="submit"
          disabled={saving}
          className="btn-light-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 text-[13px] font-semibold cursor-pointer disabled:opacity-50"
        >
          {saving && <span className="w-3.5 h-3.5 rounded-full border-2 border-black/30 border-t-black animate-spin" />}
          {saving ? 'Saving…' : submitLabel}
          {!saving && <ArrowRight className="w-3.5 h-3.5" />}
        </button>
        <span className="font-sans text-[12px] text-white/50">All fields are required.</span>
      </div>
    </form>
  );
}
