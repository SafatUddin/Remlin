import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Lock, ArrowRight, ArrowLeft, Building2, Plug, Package, Bot, Rocket, Truck } from 'lucide-react';
import type { Tab } from '../types';
import type { PublicMerchant, PublicStore, OnboardingResponse } from '../lib/api';
import BusinessProfileForm from './BusinessProfileForm';
import CourierStep from './CourierStep';
import PersonaStep from './PersonaStep';
import { AIPersona } from '../types';
import { getCourier, getCachedCourier } from '../lib/api';
import type { CourierStatus } from '../lib/api';

interface OnboardingPageProps {
  merchant: PublicMerchant | null;
  store: PublicStore | null;
  onProfileSaved: (response: OnboardingResponse) => void;
  channelsPanel: React.ReactNode;
  persona: AIPersona;
  onSavePersona: (p: AIPersona) => Promise<void>;
  catalogPanel: React.ReactNode;
  profileComplete: boolean;
  merchantName?: string;
  productCount: number;
  connectedPlatforms: Set<string>;
  hasPersona: boolean;
  conversationCount: number;
  onNavigate: (tab: Tab) => void;
}

interface GuideRow {
  id: string;
  title: string;
  eta: string;
  step?: string;
  done: boolean;
  locked?: boolean;
  status: string;
  text: string;
  steps: string[];
  cta?: { label: string; to: Tab };
}

const TAB_ON =
  'bg-gradient-to-b from-white/20 to-white/10 border-white/35 text-white font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(0,0,0,0.35)]';
const TAB_DONE =
  'bg-[rgba(20,90,55,0.22)] border-[rgba(61,220,132,0.32)] text-[#7ff0b0] hover:bg-[rgba(20,90,55,0.32)]';
const TAB_OFF =
  'bg-white/[0.03] border-white/[0.08] text-white/60 hover:text-white hover:bg-white/[0.08] hover:border-white/18';

export default function OnboardingPage({
  merchant,
  store,
  onProfileSaved,
  channelsPanel,
  persona,
  onSavePersona,
  catalogPanel,
  profileComplete,
  merchantName,
  productCount,
  connectedPlatforms,
  hasPersona,
  conversationCount,
  onNavigate,
}: OnboardingPageProps) {
  const [courier, setCourier] = useState<CourierStatus | null>(() => getCachedCourier());
  const [courierChecked, setCourierChecked] = useState(false);
  useEffect(() => {
    if (profileComplete && !courierChecked) {
      getCourier()
        .then(setCourier)
        .catch(() => {})
        .finally(() => setCourierChecked(true));
    }
  }, [profileComplete, courierChecked]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(() => (window.location.hash.startsWith('#onboarding?') ? (/shopify/i.test(window.location.hash) ? 'products' : 'channel') : null));

  const connected = connectedPlatforms.size > 0;
  const live = connected && conversationCount > 0;

  const rows: GuideRow[] = [
    {
      id: 'channel', step: 'channel', title: 'Connect your pages', eta: '2 min', done: connected, 
      status: connected ? 'Your page is connected.' : 'No page is connected.',
      text: 'Connecting your pages is what lets the assistant read and answer messages. Instagram and WhatsApp come with Meta sign-in.',
      steps: ['Press Connect on Facebook, Instagram or WhatsApp.', 'Sign in and choose your page.', 'Leave every permission switched on.'],
      cta: { label: 'Connect your pages', to: 'integrations' },
    },
    {
      id: 'business', step: 'business', title: 'Your business', eta: '3 min', done: profileComplete,
      status: profileComplete ? 'Saved — your assistant answers from it.' : 'Still missing: business name, what you sell, hotline and address',
      text: 'Your assistant answers from what you write here. What is not written, it does not know.',
      steps: ['Write what you sell, your open hours and the number a customer can call.', 'Add your address, delivery charges and how customers pay, then press Save.'],
      cta: { label: 'Fill it in', to: 'settings' },
    },
    {
      id: 'products', step: 'products', title: 'Add your products', eta: '10 min', done: productCount > 0, locked: !profileComplete,
      status: productCount > 0 ? `${productCount} in the catalog.` : profileComplete ? 'Nothing in the catalog yet.' : 'Finish “Your business” first.',
      text: 'Your assistant sells only what is in your catalog — with the price, the stock and a photo it can recognise.',
      steps: ['Add products one by one, or connect your store.', 'Give each one a photo so the AI can match a customer’s picture.'],
      cta: { label: 'Add your products', to: 'catalog' },
    },
    {
      id: 'courier', step: 'courier', title: 'Connect your courier', eta: '5 min',
      done: !!courier && (courier.connected || courier.skipped), locked: !profileComplete,
      status: courier?.connected ? `${courier.provider === 'pathao' ? 'Pathao' : 'Steadfast'} is connected.` : courier?.skipped ? 'You book parcels yourself.' : profileComplete ? 'No courier is connected.' : 'Finish “Your business” first.',
      text: 'With a courier connected, your customer can be told where the parcel is without anybody typing it. Choose how parcels are sent — this is needed to go live.',
      steps: ['Choose Pathao or Steadfast, or “I’ll book parcels myself”.', 'Paste the keys from the courier’s panel and press Save.', 'Paste the webhook address and token shown into the courier’s panel.'],
      cta: { label: 'Connect a courier', to: 'settings' },
    },
    {
      id: 'persona', step: 'persona', title: 'Set your AI persona', eta: '3 min', done: hasPersona, locked: !profileComplete,
      status: hasPersona ? 'Instructions written.' : profileComplete ? 'Your assistant uses the default voice.' : 'Finish “Your business” first.',
      text: 'Tell your assistant how to talk and what rules to follow, such as payment and returns.',
      steps: ['Choose a tone and style.', 'Write your payment and return rules in the custom instructions.', 'Press Save.'],
      cta: { label: 'Open AI Persona', to: 'persona' },
    },
    {
      id: 'live', step: 'live', title: 'Go live', eta: 'Automatic', done: live, locked: !profileComplete || !connected || !(courier?.connected || courier?.skipped),
      status: live ? 'You are live — customers are getting answers.' : 'Starts once a channel is connected and a customer writes in.',
      text: 'After a channel is connected, your assistant answers everyone who writes to it. Conversations appear in the Inbox.',
      steps: [],
      cta: connected ? { label: 'Open Inbox', to: 'inbox' } : undefined,
    },
  ];

  const done = rows.filter((r) => r.done).length;
  const openStep = (r: GuideRow) => setStep(r.step!);
  const next = rows.find((r) => !r.done && !r.locked && r.cta);

  if (step) {
    const idx = rows.findIndex((r) => r.id === step);
    const cur = rows[idx];
    const icons: Record<string, React.ReactNode> = {
      business: <Building2 className="h-3.5 w-3.5" />, channel: <Plug className="h-3.5 w-3.5" />,
      products: <Package className="h-3.5 w-3.5" />, courier: <Truck className="h-3.5 w-3.5" />, persona: <Bot className="h-3.5 w-3.5" />, live: <Rocket className="h-3.5 w-3.5" />,
    };
    const prev = rows[idx - 1];
    const nxt = rows[idx + 1];
    const intros: Record<string, string> = {
      business: 'Everything your assistant says starts here: who you are, and where a customer can find you.',
      channel: 'Connect Facebook, Instagram and WhatsApp right here. Sign in once and your page starts receiving messages.',
      products: 'Your assistant sells only what is in your catalog. Add a few now — you can add the rest any time.',
      courier: 'Choosing how parcels are sent is needed to go live. A connected courier lets your customer get a tracking link as soon as you hand their order over.',
      persona: 'Tell your assistant how to talk and which rules to follow.',
      live: 'After a channel is connected, your assistant answers everyone who writes to it.',
    };
    const primaryBtn =
      'btn-light-primary inline-flex items-center gap-2 font-sans text-[13px] font-semibold px-5 py-2.5 cursor-pointer';
    const ghostBtn =
      'btn-glass inline-flex items-center gap-2 text-white/85 hover:text-white font-sans text-[13px] font-medium px-4 py-2.5 rounded-xl cursor-pointer transition-colors';

    let body: React.ReactNode = null;
    if (step === 'business') {
      body = merchant && store ? (
        <BusinessProfileForm merchant={merchant} store={store} onComplete={(res) => { onProfileSaved(res); setStep('products'); }} />
      ) : null;
    } else if (step === 'channel') {
      body = <>{channelsPanel}</>;
    } else if (step === 'persona') {
      body = <PersonaStep key={persona.tone + '|' + persona.customInstructions} persona={persona} onSavePersona={onSavePersona} onDone={() => { const n = rows[idx + 1]; if (n && !n.locked) setStep(n.id); }} />;
    } else if (step === 'courier') {
      body = <CourierStep onChange={setCourier} onDone={() => { const n = rows[idx + 1]; if (n && !n.locked) setStep(n.id); }} />;
    } else if (step === 'products') {
      body = (
        <div className="flex flex-col gap-5">
          <div className="zone-b-grey2 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {productCount > 0 ? (
                <span className="w-[18px] h-[18px] rounded-full bg-[#3ddc84] flex items-center justify-center shrink-0">
                  <Check className="h-3 w-3 text-black" strokeWidth={3} />
                </span>
              ) : (
                <span className="w-[18px] h-[18px] rounded-full border border-white/30 shrink-0" />
              )}
              <span className="font-sans text-[13.5px] font-medium text-white">
                {productCount > 0 ? `${productCount} product${productCount === 1 ? '' : 's'} in your catalog` : 'Nothing in the catalog yet'}
              </span>
            </div>
            <button
              onClick={() => onNavigate('catalog')}
              className="font-sans text-[13px] font-medium text-white/70 hover:text-white cursor-pointer inline-flex items-center gap-1.5 transition-colors"
            >
              Open product catalog
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {catalogPanel}
        </div>
      );
    } else if (step === 'live') {
      const items: [string, boolean, boolean][] = [
        ['Your business written', profileComplete, true],
        ['Page connected', connected, true],
        ['Courier chosen', !!(courier?.connected || courier?.skipped), true],
        ['Products in the catalog', productCount > 0, false],
        ['AI persona written', hasPersona, false],
      ];
      const completedItems = items.filter((i) => i[1]).length;
      body = (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
          <section className="zone-b-grey2 overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/[0.08]">
              <h3 className="font-sans text-[15px] font-semibold text-white">Launch checklist</h3>
              <span className="font-sans text-[12.5px] text-white/55">
                {completedItems} of {items.length} complete
              </span>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {items.map(([t, d, req]) => (
                <div key={t} className="flex items-center justify-between gap-4 px-5 sm:px-6 py-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    {d ? (
                      <span className="w-[18px] h-[18px] rounded-full bg-[#3ddc84] flex items-center justify-center shrink-0">
                        <Check className="h-3 w-3 text-black" strokeWidth={3} />
                      </span>
                    ) : (
                      <span className="w-[18px] h-[18px] rounded-full border border-white/30 shrink-0" />
                    )}
                    <span className={`font-sans text-[13.5px] truncate ${d ? 'font-medium text-white' : 'text-white/65'}`}>
                      {t}
                    </span>
                  </div>
                  <span className="font-sans text-[12px] text-white/50 shrink-0">
                    {req ? 'Required' : 'Recommended'}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="zone-b-grey2 p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[12px] font-medium ${
                    live ? 'status-success' : 'status-warning'
                  }`}
                >
                  {live ? 'Live' : 'Practice mode'}
                </span>
              </div>
              <div className="space-y-2">
                <h3 className="font-sans text-[18px] font-bold text-white tracking-[-0.01em]">
                  {live ? 'Your store is live' : 'Ready to start answering customers'}
                </h3>
                <p className="font-sans text-[13.5px] text-white/65 leading-relaxed">
                  {live
                    ? 'Remlin is actively answering incoming messages across your connected channels. Open your Inbox to monitor conversations or jump in manually at any time.'
                    : 'Once a customer messages any connected page, Remlin will reply automatically and show the thread in your unified Inbox.'}
                </p>
              </div>
            </div>

            <div className="border-t border-white/[0.08] pt-5 flex flex-wrap items-center gap-3">
              {connected ? (
                <button onClick={() => onNavigate('inbox')} className={primaryBtn}>
                  <Rocket className="h-4 w-4" />
                  Open Inbox
                </button>
              ) : (
                <button onClick={() => setStep('channel')} className={primaryBtn}>
                  Connect a page
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
              <button onClick={() => setStep(null)} className={ghostBtn}>
                Back to overview
              </button>
            </div>
          </section>
        </div>
      );
    }

    const isLast = step === 'live';
    const hasInlinePrimaryCta = step === 'business' || step === 'courier' || step === 'persona' || step === 'live';
    const continueNode = hasInlinePrimaryCta ? null : (
      <button onClick={() => nxt && setStep(nxt.locked ? null : nxt.id)} className={primaryBtn}>
        Continue
        <ArrowRight className="h-4 w-4" />
      </button>
    );

    return (
      <div className="w-full flex-1 flex flex-col p-4 sm:p-6 md:p-8">
        <div className="w-full flex flex-col gap-5 text-left">
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="font-sans text-[12.5px] font-medium text-white/55">
                Step {idx + 1} of {rows.length} · Setup guide
              </p>
              <h1 className="font-sans text-[22px] sm:text-[26px] font-bold text-white tracking-[-0.02em]">
                {cur.title}
              </h1>
              <p className="font-sans text-[13.5px] text-white/60 max-w-2xl leading-relaxed">
                {intros[step]}
              </p>
            </div>
            <div className="flex items-center gap-2.5 zone-b-grey2 px-3.5 py-2 shrink-0">
              <span className={`shrink-0 px-2.5 py-0.5 rounded-full text-[11.5px] font-medium ${live ? 'status-success' : 'status-warning'}`}>
                {live ? 'Live' : 'Practice mode'}
              </span>
              <p className="font-sans text-[12.5px] text-white/65">
                {live ? 'Answering every customer' : 'Test chats only until live'}
              </p>
            </div>
          </header>

          <nav className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5" aria-label="Setup steps">
            {rows.map((r) => {
              const on = r.id === step;
              const disabled = r.locked && !on;
              return (
                <button
                  key={r.id}
                  disabled={disabled}
                  onClick={() => setStep(r.id)}
                  aria-current={on ? 'step' : undefined}
                  className={`flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-full border font-sans text-[12.5px] font-medium transition-all ${
                    on ? TAB_ON : r.done ? TAB_DONE : TAB_OFF
                  } ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  {r.done ? (
                    <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.6} />
                  ) : disabled ? (
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    icons[r.id]
                  )}
                  <span className="truncate">{r.title}</span>
                </button>
              );
            })}
          </nav>

          <div>{body}</div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/[0.08]">
            <button onClick={() => setStep(prev ? prev.id : null)} className={ghostBtn}>
              <ArrowLeft className="h-4 w-4" />
              {prev ? 'Back' : 'Overview'}
            </button>
            <p className="hidden lg:block font-sans text-[12px] text-white/50">
              Your progress is saved automatically and always available in Onboarding.
            </p>
            <div className="flex items-center gap-2.5">
              {!isLast && (
                <button onClick={() => setStep(nxt && !nxt.locked ? nxt.id : null)} className={ghostBtn}>
                  {hasInlinePrimaryCta ? 'Next step' : 'Skip for now'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
              {continueNode}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full flex-1 flex flex-col p-4 sm:p-6 md:p-8">
      <div className="w-full flex flex-col gap-5 text-left">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="font-sans text-[13px] text-white/55">
              {merchantName ? `Welcome, ${merchantName}` : 'Welcome'}
            </p>
            <h1 className="font-sans text-[22px] font-bold text-white tracking-[-0.02em]">Onboarding</h1>
          </div>
          <button
            onClick={() => setStep(next?.id ?? rows.find((r) => !r.locked)!.id)}
            className="btn-glass px-4 py-2 rounded-xl inline-flex items-center gap-1.5 font-sans text-[13px] font-medium text-white/85 hover:text-white cursor-pointer transition-colors"
          >
            Open setup wizard
            <ChevronRight className="h-4 w-4" />
          </button>
        </header>

        <div className="grid grid-cols-1 xl:grid-cols-[400px_1fr] gap-5 items-stretch">
          {/* Left column: Progress summary + next action */}
          <section className="zone-b-grey2 p-5 sm:p-6 flex flex-col gap-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-sans text-[15px] font-semibold text-white">Setup progress</h2>
              <span className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-medium ${live ? 'status-success' : 'status-warning'}`}>
                {live ? 'Live' : 'Practice mode'}
              </span>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between">
                <div className="font-sans text-[32px] font-bold text-white leading-none tracking-[-0.02em]">
                  {done}
                  <span className="text-[15px] font-medium text-white/50"> / {rows.length}</span>
                </div>
                <span className="font-sans text-[12.5px] text-white/55">
                  {Math.round((done / rows.length) * 100)}% complete
                </span>
              </div>
              <div className="w-full h-[5px] rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-white/75 to-white transition-all duration-300"
                  style={{ width: `${(done / rows.length) * 100}%` }}
                />
              </div>
            </div>

            <div className="border-t border-white/[0.08]" />

            {next ? (
              <div className="flex flex-col gap-3">
                <span className="font-sans text-[12px] font-medium text-white/55">Recommended next step</span>
                <div>
                  <h3 className="font-sans text-[15px] font-semibold text-white">{next.title}</h3>
                  <p className="font-sans text-[13px] text-white/60 leading-relaxed mt-1">{next.text}</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    onClick={() => openStep(next)}
                    className="btn-light-primary inline-flex items-center gap-2 font-sans text-[13px] font-semibold px-4 py-2.5 cursor-pointer"
                  >
                    {next.cta!.label}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-sans text-[12px] text-white/50">About {next.eta}</span>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <p className="font-sans text-[13px] text-white/65 leading-relaxed">
                  {live
                    ? 'All setup steps are complete and your assistant is live.'
                    : 'All setup steps are complete. Your assistant is ready to answer incoming customer messages.'}
                </p>
                <div className="pt-1">
                  <button
                    onClick={() => onNavigate('inbox')}
                    className="btn-light-primary inline-flex items-center gap-2 font-sans text-[13px] font-semibold px-4 py-2.5 cursor-pointer"
                  >
                    <Rocket className="h-3.5 w-3.5" />
                    Open Inbox
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Right column: Hairline-divided setup checklist */}
          <section className="zone-b-grey2 overflow-hidden">
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/[0.08]">
              <h2 className="font-sans text-[15px] font-semibold text-white">Setup checklist</h2>
              <span className="font-sans text-[12.5px] text-white/55">
                Click any step to expand details
              </span>
            </div>

            <div className="divide-y divide-white/[0.06]">
              {rows.map((r) => {
                const open = openId === r.id;
                return (
                  <div key={r.id}>
                    <button
                      onClick={() => setOpenId(open ? null : r.id)}
                      aria-expanded={open}
                      className={`w-full flex items-center gap-3.5 px-5 sm:px-6 py-4 text-left hover:bg-white/[0.03] transition-colors cursor-pointer ${r.locked ? 'opacity-55' : ''}`}
                    >
                      {r.done ? (
                        <span className="w-[18px] h-[18px] rounded-full bg-[#3ddc84] flex items-center justify-center shrink-0">
                          <Check className="h-3 w-3 text-black" strokeWidth={3} />
                        </span>
                      ) : r.locked ? (
                        <Lock className="h-4 w-4 text-white/45 shrink-0" />
                      ) : (
                        <span className="w-[18px] h-[18px] rounded-full border border-white/30 shrink-0" />
                      )}
                      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                        <span className="font-sans text-[14px] font-semibold text-white">{r.title}</span>
                        <span className="font-sans text-[12.5px] text-white/55 truncate">{r.status}</span>
                      </span>
                      <span className="font-sans text-[12px] text-white/50 shrink-0">{r.eta}</span>
                      {open ? (
                        <ChevronDown className="h-4 w-4 text-white/50 shrink-0" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-white/50 shrink-0" />
                      )}
                    </button>
                    {open && (
                      <div className="px-5 sm:px-6 pb-5 pl-12 sm:pl-[56px] flex flex-col gap-3 bg-white/[0.015]">
                        <p className="font-sans text-[13px] text-white/65 leading-relaxed">{r.text}</p>
                        {r.steps.length > 0 && (
                          <ol className="list-decimal pl-4 space-y-1 font-sans text-[13px] text-white/60">
                            {r.steps.map((st) => (
                              <li key={st}>{st}</li>
                            ))}
                          </ol>
                        )}
                        {r.cta && !r.locked && (
                          <div className="pt-1">
                            <button
                              onClick={() => openStep(r)}
                              className="btn-glass inline-flex items-center gap-2 text-white font-sans text-[12.5px] font-medium px-3.5 py-2 rounded-xl transition-colors cursor-pointer"
                            >
                              {r.cta.label}
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
