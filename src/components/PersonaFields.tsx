import React from 'react';
import { MessageCircle } from 'lucide-react';
import AutoTextarea from './AutoTextarea';

/** Tone of Voice, Response Format, Sales Rules and Order Management — shared by AI Persona and Onboarding. */
export default function PersonaFields({
  tone,
  onToneChange,
  instructions,
  onInstructionsChange,
}: {
  tone: string;
  onToneChange: (v: string) => void;
  instructions: string;
  onInstructionsChange: (v: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-6 items-start">
      <div className="space-y-5">
        <div className="space-y-2">
          <div>
            <h3 className="font-sans font-semibold text-[14.5px] text-white">Tone of voice</h3>
            <p className="text-[12.5px] text-white/55 mt-0.5">Define how your AI assistant sounds in customer chats.</p>
          </div>
          <AutoTextarea
            rows={4}
            value={tone}
            onChange={(e) => onToneChange(e.target.value)}
            className="zone-b-input w-full p-3.5 font-sans text-[13.5px] text-white placeholder:text-white/35 outline-none transition-all"
            placeholder="e.g. Warm, concise, helpful, and polite"
          />
        </div>

        <div className="space-y-2">
          <div>
            <h3 className="font-sans font-semibold text-[14.5px] text-white">Response format</h3>
            <p className="text-[12.5px] text-white/55 mt-0.5">Replies are formatted naturally for chat channels.</p>
          </div>
          <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl px-3.5 py-3 flex items-center gap-2.5">
            <MessageCircle className="h-4 w-4 text-white/65 shrink-0" />
            <span className="text-[13px] text-white/85 font-medium">Conversational</span>
          </div>
        </div>
      </div>

      <div className="space-y-5">
        <div className="space-y-2">
          <div>
            <h3 className="font-sans font-semibold text-[14.5px] text-white">Sales rules & guidelines</h3>
            <p className="text-[12.5px] text-white/55 mt-0.5">Custom instructions for discounts, upsells, and handling objections.</p>
          </div>
          <AutoTextarea
            rows={4}
            value={instructions}
            onChange={(e) => onInstructionsChange(e.target.value)}
            className="zone-b-input w-full p-3.5 font-sans text-[13.5px] text-white placeholder:text-white/35 outline-none transition-all"
            placeholder="e.g. Free delivery over BDT 2,000. Suggest matching accessories when relevant."
          />
        </div>

        <div className="space-y-2">
          <h3 className="font-sans font-semibold text-[14.5px] text-white">Order management</h3>
          <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl p-3.5">
            <p className="text-[13px] text-white/70 leading-relaxed">
              When a customer confirms their order, the AI automatically creates it while <span className="font-semibold text-white">AI Copilot is on</span>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
