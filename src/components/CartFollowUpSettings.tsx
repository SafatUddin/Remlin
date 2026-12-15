import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertCircle, CheckCircle, Save, ShoppingCart } from 'lucide-react';
import { getCartFollowUpSettings, saveCartFollowUpSettings, CartFollowUpSettings as Settings } from '../lib/api';

// Keep in step with MIN/MAX_DELAY_HOURS in server/cartFollowUps.ts.
const DELAY_OPTIONS = [1, 2, 3, 6, 12, 22];

const delayLabel = (h: number) => (h === 1 ? '1 hour' : `${h} hours`);

export default function CartFollowUpSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getCartFollowUpSettings()
      .then(setSettings)
      .catch((err) => setLoadError(err.message || 'Could not load follow-up settings.'));
  }, []);

  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 3000);
    return () => clearTimeout(t);
  }, [saved]);

  const update = (patch: Partial<Settings>) => setSettings((s) => (s ? { ...s, ...patch } : s));

  const save = async () => {
    if (!settings || saving) return;
    setSaving(true);
    setError('');
    try {
      setSettings(await saveCartFollowUpSettings(settings));
      setSaved(true);
    } catch (err: any) {
      setError(err.message || 'Could not save follow-up settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="zone-b-grey2 p-5 sm:p-7 flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-sans text-[15px] font-semibold text-white tracking-[-0.01em] flex items-center gap-2">
            <ShoppingCart className="h-4 w-4 text-white/60" />
            Cart follow-ups
          </h2>
          <p className="text-[13px] text-white/55 mt-1 leading-relaxed max-w-[560px]">
            When a customer adds items to their cart and then goes quiet, the assistant sends them one friendly
            reminder. It only messages within 24 hours of the customer's last message, never twice in a row, and
            never in chats waiting for you.
          </p>
        </div>
        {settings && (
          <button
            type="button"
            role="switch"
            aria-checked={settings.enabled}
            onClick={() => update({ enabled: !settings.enabled })}
            className="inline-flex items-center gap-2.5 rounded-full bg-white/[0.04] hover:bg-white/[0.07] border border-white/12 pl-3.5 pr-2 py-1.5 transition-colors cursor-pointer shrink-0"
          >
            <span className="font-sans text-[12.5px] font-medium text-white/80">
              {settings.enabled ? 'On' : 'Off'}
            </span>
            <span className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${settings.enabled ? 'bg-white' : 'bg-white/15'}`}>
              <span
                className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full shadow-sm transition-transform ${
                  settings.enabled ? 'translate-x-4 bg-[#08090b]' : 'translate-x-0 bg-white/80'
                }`}
              />
            </span>
          </button>
        )}
      </div>

      {loadError && (
        <div className="status-danger rounded-xl px-4 py-3 flex items-center gap-2.5 text-[13px]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <p>{loadError}</p>
        </div>
      )}

      {!settings && !loadError && <div className="h-10 rounded-xl bg-white/[0.03] animate-pulse" />}

      {settings && (
        <div className={`flex flex-col gap-5 transition-opacity ${settings.enabled ? '' : 'opacity-60'}`}>
          <div className="border-t border-white/[0.08]" />

          <div className="flex flex-col gap-2">
            <h3 className="font-sans font-semibold text-[14.5px] text-white">Send the reminder after</h3>
            <div className="flex flex-wrap gap-2">
              {DELAY_OPTIONS.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => update({ delayHours: h })}
                  aria-pressed={settings.delayHours === h}
                  className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium border transition-colors cursor-pointer ${
                    settings.delayHours === h
                      ? 'bg-white text-[#08090b] border-white'
                      : 'bg-white/[0.04] text-white/75 border-white/12 hover:bg-white/[0.08]'
                  }`}
                >
                  {delayLabel(h)}
                </button>
              ))}
            </div>
            <p className="text-[12px] text-white/45">of silence from the customer.</p>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="font-sans font-semibold text-[14.5px] text-white">
              Message <span className="font-normal text-white/40 text-[12.5px]">(optional)</span>
            </h3>
            <textarea
              value={settings.message}
              maxLength={500}
              rows={3}
              onChange={(e) => update({ message: e.target.value })}
              placeholder="Leave empty to use the default — it matches the customer's language (English, Bangla or Banglish) and lists their cart."
              className="zone-b-input w-full p-3.5 font-sans text-[13.5px] text-white placeholder:text-white/35 outline-none transition-all resize-none"
            />
            <p className="text-[12px] text-white/45">
              Use <code className="text-white/70">{'{name}'}</code> for the customer's first name and{' '}
              <code className="text-white/70">{'{items}'}</code> for what's in their cart.
            </p>
          </div>
        </div>
      )}

      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="status-danger rounded-xl px-4 py-3 flex items-center gap-2.5 text-[13px]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <p>{error}</p>
          </motion.div>
        )}
        {saved && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="status-success rounded-xl px-4 py-3 flex items-center gap-2.5 text-[13px]"
          >
            <CheckCircle className="h-4 w-4 shrink-0" />
            <p>Follow-up settings saved.</p>
          </motion.div>
        )}
      </AnimatePresence>

      {settings && (
        <div className="border-t border-white/[0.08] pt-5">
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="btn-light-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 text-[13px] font-semibold cursor-pointer disabled:opacity-50"
          >
            {saving ? (
              <span className="w-3.5 h-3.5 rounded-full border-2 border-black/30 border-t-black animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            {saving ? 'Saving…' : 'Save follow-ups'}
          </button>
        </div>
      )}
    </section>
  );
}
