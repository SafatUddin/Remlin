import React, { useEffect, useState } from 'react';
import { Check, Copy, ArrowRight } from 'lucide-react';
import { getCourier, getCachedCourier, saveCourier, skipCourier, disconnectCourier } from '../lib/api';
import type { CourierStatus } from '../lib/api';

type Choice = 'self' | 'pathao' | 'steadfast';

const FIELDS: Record<'pathao' | 'steadfast', [string, string, boolean][]> = {
  pathao: [['clientId', 'Client ID', false], ['clientSecret', 'Client Secret', true], ['storeId', 'Store ID', false]],
  steadfast: [['apiKey', 'API Key', false], ['secretKey', 'Secret Key', true]],
};
const HELP = {
  pathao: 'Pathao: merchant panel → Developer API gives the Client ID and Client Secret; your store page shows the Store ID.',
  steadfast: 'Steadfast: merchant portal → API gives the API Key and Secret Key.',
};

const card = 'zone-b-grey2';
const inputCls = 'zone-b-input w-full px-3.5 py-2.5 text-[13.5px] text-white placeholder-white/35 disabled:opacity-50';

export default function CourierStep({ onChange, onDone }: { onChange: (s: CourierStatus) => void; onDone: () => void }) {
  const initialCourier = getCachedCourier();
  const [status, setStatus] = useState<CourierStatus | null>(initialCourier);
  const [choice, setChoice] = useState<Choice>(
    initialCourier?.provider ? initialCourier.provider : initialCourier?.skipped ? 'self' : 'pathao',
  );
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  const apply = (s: CourierStatus) => {
    setStatus(s);
    if (s.provider) setChoice(s.provider);
    else if (s.skipped) setChoice('self');
    onChange(s);
  };

  useEffect(() => {
    getCourier().then(apply).catch(() => setError('Could not load courier settings.'));
  }, []);

  const run = async (fn: () => Promise<CourierStatus>, after?: () => void) => {
    setBusy(true);
    setError('');
    try {
      apply(await fn());
      setKeys({});
      after?.();
    } catch (e: any) {
      setError(e?.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const copy = (text: string, id: string) => {
    navigator.clipboard?.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(''), 1500);
  };

  const connected = status?.connected && status.provider === choice;
  const fields = choice === 'self' ? [] : FIELDS[choice];
  const label = choice === 'pathao' ? 'Pathao' : 'Steadfast';

  return (
    <div className="flex flex-col gap-5">
      {/* Choice selector pills */}
      <div className="flex flex-wrap items-center gap-2.5">
        {([['self', 'I’ll book parcels myself'], ['pathao', 'Pathao'], ['steadfast', 'Steadfast']] as [Choice, string][]).map(([id, text]) => {
          const isSelected = choice === id;
          const isActiveSaved = id === 'self' ? status?.skipped : status?.connected && status.provider === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => { setChoice(id); setError(''); }}
              className={`px-4 py-2 rounded-full border font-sans text-[13px] transition-all cursor-pointer inline-flex items-center gap-2 ${
                isSelected
                  ? 'bg-gradient-to-b from-white/20 to-white/10 border-white/35 text-white font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(0,0,0,0.35)]'
                  : isActiveSaved
                  ? 'bg-[rgba(20,90,55,0.22)] border-[rgba(61,220,132,0.35)] text-[#7ff0b0] font-medium'
                  : 'bg-white/[0.03] border-white/[0.08] text-white/60 hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              <span>{text}</span>
              {isActiveSaved && (
                <span className="text-[11.5px] text-[#7ff0b0]">
                  · {id === 'self' ? 'chosen' : 'connected'}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {error && <div className="status-danger text-[13px] p-3.5 rounded-xl font-sans">{error}</div>}

      {choice !== 'self' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
          {/* Left card: API credentials */}
          <section className={`${card} p-5 sm:p-6 flex flex-col gap-5`}>
            <div>
              <h3 className="font-sans text-[15px] font-semibold text-white">{label} API credentials</h3>
              <p className="font-sans text-[13px] text-white/55 mt-1 leading-relaxed">
                {HELP[choice as 'pathao' | 'steadfast']} Stored encrypted and never shown again.
              </p>
            </div>

            <div className="border-t border-white/[0.08]" />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {fields.map(([key, l, secret]) => (
                <div key={key} className="flex flex-col gap-1.5">
                  <label className="font-sans text-[13px] font-medium text-white/85">{l}</label>
                  <input
                    type={secret ? 'password' : 'text'}
                    autoComplete="off"
                    disabled={busy}
                    value={keys[key] || ''}
                    placeholder={connected ? 'Saved — type to replace' : `Enter ${l.toLowerCase()}`}
                    onChange={(e) => setKeys((k) => ({ ...k, [key]: e.target.value }))}
                    className={inputCls}
                  />
                </div>
              ))}
            </div>

            <div className="mt-auto pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={busy || fields.some(([k]) => !(keys[k] || '').trim())}
                onClick={() => run(() => saveCourier(choice as 'pathao' | 'steadfast', keys), onDone)}
                className="btn-light-primary inline-flex items-center gap-2 font-sans text-[13px] font-semibold px-5 py-2.5 cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Saving…' : connected ? 'Update and continue' : 'Save and continue'}
                <ArrowRight className="h-4 w-4" />
              </button>
              {connected && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(disconnectCourier)}
                  className="px-3.5 py-2 rounded-xl text-[13px] font-medium text-[#ff9d92] hover:bg-[rgba(96,20,14,0.35)] transition-colors cursor-pointer"
                >
                  Disconnect
                </button>
              )}
              {connected && (
                <span className="inline-flex items-center gap-1.5 font-sans text-[13px] text-[#7ff0b0]">
                  <Check className="h-4 w-4" />
                  {label} connected
                </span>
              )}
            </div>
          </section>

          {/* Right card: Webhook setup */}
          <section className={`${card} p-5 sm:p-6 flex flex-col gap-5`}>
            <div>
              <h3 className="font-sans text-[15px] font-semibold text-white">Webhook updates</h3>
              <p className="font-sans text-[13px] text-white/55 mt-1 leading-relaxed">
                Paste these into the Webhook section of your {label} panel{choice === 'steadfast' ? ' (use Token as Auth token)' : ''}. Order statuses and tracking links will then update automatically.
              </p>
            </div>

            <div className="border-t border-white/[0.08]" />

            <div className="flex flex-col gap-4">
              {([['Webhook address', status?.webhookUrls[choice as 'pathao' | 'steadfast']], ['Token', status?.webhookToken]] as [string, string | null | undefined][]).map(([l, v]) => (
                <div key={l} className="flex flex-col gap-1.5">
                  <span className="font-sans text-[13px] font-medium text-white/85">{l}</span>
                  <div className="relative">
                    <input readOnly value={v || ''} placeholder="Loading…" className={`${inputCls} font-mono text-[12.5px] pr-12`} />
                    {v && (
                      <button
                        type="button"
                        onClick={() => copy(v, l)}
                        aria-label={`Copy ${l}`}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-white/55 hover:text-white cursor-pointer"
                      >
                        {copied === l ? <Check className="h-4 w-4 text-[#7ff0b0]" /> : <Copy className="h-4 w-4" />}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <p className="font-sans text-[12px] text-white/50 leading-relaxed mt-auto">
              When booking a parcel in {label}, enter the order’s Ref (shown under the customer’s name in Orders) as the Invoice / Merchant Order ID so updates match automatically.
            </p>
          </section>
        </div>
      )}

      {choice === 'self' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
          <section className={`${card} p-5 sm:p-6 flex flex-col gap-5`}>
            <div>
              <h3 className="font-sans text-[15px] font-semibold text-white">Book parcels yourself</h3>
              <p className="font-sans text-[13px] text-white/55 mt-1 leading-relaxed">
                Manage courier bookings outside Remlin. You can switch to Pathao or Steadfast at any time.
              </p>
            </div>
            <div className="border-t border-white/[0.08]" />
            <p className="font-sans text-[13.5px] text-white/75 leading-relaxed">
              When you mark an order as <span className="text-white font-medium">In transit</span>, your assistant lets the customer know their parcel is on the way (without a live tracking link).
            </p>
            <div className="mt-auto pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => run(skipCourier, onDone)}
                className="btn-light-primary inline-flex items-center gap-2 font-sans text-[13px] font-semibold px-5 py-2.5 cursor-pointer disabled:opacity-50"
              >
                {status?.skipped ? 'Keep self-booking and continue' : 'Use self-booking and continue'}
                <ArrowRight className="h-4 w-4" />
              </button>
              {status?.skipped && (
                <span className="inline-flex items-center gap-1.5 font-sans text-[13px] text-[#7ff0b0]">
                  <Check className="h-4 w-4" />
                  Saved
                </span>
              )}
            </div>
          </section>

          <section className={`${card} p-5 sm:p-6 flex flex-col gap-4`}>
            <div>
              <h3 className="font-sans text-[15px] font-semibold text-white">Why connect a courier later?</h3>
              <p className="font-sans text-[13px] text-white/55 mt-1 leading-relaxed">
                What you unlock when you link Pathao or Steadfast.
              </p>
            </div>
            <div className="border-t border-white/[0.08]" />
            <ul className="space-y-2.5 font-sans text-[13px] text-white/70 leading-relaxed">
              <li className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-white/60 mt-1.5 shrink-0" />
                <span>Automatic tracking links sent to customers as soon as an order is marked <span className="text-white font-medium">In transit</span>.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-white/60 mt-1.5 shrink-0" />
                <span>Live delivery status updates (picked up, out for delivery, delivered) matched via the order Ref ID.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-white/60 mt-1.5 shrink-0" />
                <span>Fewer manual “where is my order?” messages for your team to handle.</span>
              </li>
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
