import CartFollowUpSettings from './CartFollowUpSettings';
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Save,
  CheckCircle,
  AlertCircle,
  Building2,
} from 'lucide-react';
import { AIPersona } from '../types';
import type { PublicMerchant, PublicStore, OnboardingResponse } from '../lib/api';
import BusinessProfileForm from './BusinessProfileForm';
import PersonaFields from './PersonaFields';
import DashboardHeader from './DashboardHeader';

interface AgentPersonaProps {
  persona: AIPersona;
  onSavePersona: (newPersona: AIPersona) => Promise<void>;
  merchant: PublicMerchant | null;
  store: PublicStore | null;
  onBusinessSaved: (response: OnboardingResponse) => void;
}

export default function AgentPersona({
  persona,
  onSavePersona,
  merchant,
  store,
  onBusinessSaved
}: AgentPersonaProps) {
  const [personaTone, setPersonaTone] = useState(persona.tone);
  const [personaStyle] = useState<'bullets' | 'narrative'>('narrative'); // Always narrative now
  const [personaInstructions, setPersonaInstructions] = useState(persona.customInstructions);
  const [autoFinalizeOrdersAlways] = useState(!!persona.autoFinalizeOrdersAlways);
  const openingText = persona.openingText || '';
  const [shareBusinessInfo, setShareBusinessInfo] = useState(persona.shareBusinessInfo ?? true);

  const [isSavingPersona, setIsSavingPersona] = useState(false);
  const [showSaveSuccess, setShowSaveSuccess] = useState(false);
  const [personaError, setPersonaError] = useState('');

  const handleSavePersonaClick = async () => {
    setPersonaError('');
    setIsSavingPersona(true);
    try {
      await onSavePersona({
        tone: personaTone,
        style: personaStyle,
        customInstructions: personaInstructions,
        autoFinalizeOrdersAlways,
        openingText,
        shareBusinessInfo
      });
      setShowSaveSuccess(true);
      setTimeout(() => {
        setShowSaveSuccess(false);
      }, 3000);
    } catch (err: any) {
      setPersonaError(err.message || 'Failed to save persona.');
    } finally {
      setIsSavingPersona(false);
    }
  };

  return (
    <div className="w-full flex-grow flex flex-col text-left">
      <DashboardHeader title="AI persona" searchPlaceholder="Search settings…" />

      <div className="w-full flex-grow p-4 sm:p-6 md:p-8 space-y-6">
        {/* Page Header */}
        <div>
          <h1 className="font-sans font-bold text-[19px] text-white tracking-[-0.01em]">
            AI persona
          </h1>
          <p className="text-[13px] text-white/55 mt-0.5">
            Configure how your AI assistant communicates with customers, follows sales rules, and handles orders.
          </p>
        </div>

        {/* Persona Card — Obsidian glass */}
        <section className="zone-b-grey2 p-5 sm:p-7 flex flex-col gap-6">
          <div>
            <h2 className="font-sans text-[15px] font-semibold text-white tracking-[-0.01em]">
              Assistant voice & rules
            </h2>
            <p className="text-[13px] text-white/55 mt-1 leading-relaxed">
              Define your assistant’s tone and custom instructions for every conversation.
            </p>
          </div>

          <div className="border-t border-white/[0.08]" />

          <PersonaFields
            tone={personaTone}
            onToneChange={setPersonaTone}
            instructions={personaInstructions}
            onInstructionsChange={setPersonaInstructions}
          />

          <AnimatePresence>
            {personaError && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="status-danger rounded-xl px-4 py-3 flex items-center gap-2.5 text-[13px]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <p>{personaError}</p>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {showSaveSuccess && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="status-success rounded-xl px-4 py-3 flex items-center gap-2.5 text-[13px]"
              >
                <CheckCircle className="h-4 w-4 shrink-0" />
                <p>Persona saved and applied to your assistant.</p>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="border-t border-white/[0.08] pt-5 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={handleSavePersonaClick}
              disabled={isSavingPersona}
              className="btn-light-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 text-[13px] font-semibold cursor-pointer disabled:opacity-50"
            >
              {isSavingPersona ? (
                <span className="w-3.5 h-3.5 rounded-full border-2 border-black/30 border-t-black animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {isSavingPersona ? 'Saving…' : 'Save persona'}
            </button>
            <span className="font-sans text-[12px] text-white/50">
              Changes take effect immediately on new replies.
            </span>
          </div>
        </section>

        <CartFollowUpSettings />

        {/* Your business — details the AI answers from */}
        {merchant && store && (
          <div className="space-y-4 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-sans font-semibold text-[16px] text-white flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-white/60" />
                  Your business
                </h2>
                <p className="text-[13px] text-white/55 mt-0.5">
                  Store details, delivery rates, and policies your assistant answers from.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={shareBusinessInfo}
                onClick={() => setShareBusinessInfo(!shareBusinessInfo)}
                title={shareBusinessInfo ? 'The AI shares your phone, address and open hours with customers' : 'The AI will not share your phone, address or open hours'}
                className="inline-flex items-center gap-2.5 rounded-full bg-white/[0.04] hover:bg-white/[0.07] border border-white/12 pl-3.5 pr-2 py-1.5 transition-colors cursor-pointer"
              >
                <span className="font-sans text-[12.5px] font-medium text-white/80">
                  Share business information
                </span>
                <span
                  className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${
                    shareBusinessInfo ? 'bg-white' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full shadow-sm transition-transform ${
                      shareBusinessInfo ? 'translate-x-4 bg-[#08090b]' : 'translate-x-0 bg-white/80'
                    }`}
                  />
                </span>
              </button>
            </div>
            <BusinessProfileForm merchant={merchant} store={store} onComplete={onBusinessSaved} submitLabel="Save your business" />
          </div>
        )}
      </div>
    </div>
  );
}
