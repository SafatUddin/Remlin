import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Eye, EyeOff, ArrowRight, Check, CreditCard, Zap } from 'lucide-react';
import { RemlinLogo } from './RemlinLogo';
import { Tab } from '../types';
import { signup, getGoogleConnectUrl, AuthResponse } from '../lib/api';
import { CONTACT_EMAIL, contactMailto } from '../../shared/contact';

// Keep in step with MIN_PASSWORD_LENGTH in server/auth.ts.
const MIN_PASSWORD_LENGTH = 8;

interface SignupPageProps {
  onNavigate: (tab: Tab) => void;
  onSignupSuccess: (auth: AuthResponse) => void;
}

export default function SignupPage({ onNavigate, onSignupSuccess }: SignupPageProps) {
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [signupError, setSignupError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreeTerms || isLoading) return;

    // Catch the most common mistake before a round trip.
    if (password.length < MIN_PASSWORD_LENGTH) {
      setSignupError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }

    setSignupError('');
    setIsLoading(true);
    try {
      const auth = await signup({
        fullName: fullName.trim(),
        businessName: businessName.trim(),
        email: email.trim(),
        password,
        phone: mobileNumber.trim() || undefined,
      });
      onSignupSuccess(auth);
    } catch (err: any) {
      setSignupError(err.message || 'Failed to create account. Please try again.');
      setIsLoading(false);
    }
    // On success this page unmounts; leaving isLoading set also blocks a double-submit.
  };

  return (
    <div className="min-h-screen app-bg-gradient text-[#e2e2e2] font-sans flex overflow-y-auto selection:bg-white/10 selection:text-white relative">
      {/* Background soft blurs according to DESIGN.md */}
      <div className="ambient-bloom-tl" />
      <div className="ambient-bloom-br" />

      {/* Left Sidebar branding (40%) */}
      <aside className="hidden lg:flex lg:w-[40%] zone-b-grey1 flex-col justify-between p-12 relative border-r border-white/10">
        {/* Ambient top light aura */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-40">
          <div className="absolute -top-1/4 -left-1/4 w-full h-full rounded-full bg-white/[0.015] blur-[120px]" />
        </div>

        <div className="relative z-10 space-y-12">
          {/* Brand Logo Header */}
          <div className="flex items-center gap-2.5 cursor-pointer" onClick={() => onNavigate('landing')}>
            <RemlinLogo size={18} className="w-7 h-7 !rounded-lg" />
            <span className="font-sans font-bold text-md text-white tracking-tight">Remlin</span>
          </div>

          {/* Core pitch */}
          <div className="space-y-6">
            <h1 className="text-4xl lg:text-5xl font-sans font-bold text-white leading-[1.15] tracking-tight max-w-sm">
              Scale your shop to autonomous infinity
            </h1>

            <ul className="space-y-4 pt-4">
              <li className="flex items-center gap-3.5 group">
                <div className="w-8 h-8 rounded bg-white/[0.04] flex items-center justify-center border border-white/[0.08] group-hover:border-white/20 transition-colors">
                  <Check className="h-4 w-4 text-white" />
                </div>
                <span className="text-sm text-white/70 font-medium">Free 14-day trial</span>
              </li>
              <li className="flex items-center gap-3.5 group">
                <div className="w-8 h-8 rounded bg-white/[0.04] flex items-center justify-center border border-white/[0.08] group-hover:border-white/20 transition-colors">
                  <CreditCard className="h-4 w-4 text-white" />
                </div>
                <span className="text-sm text-white/70 font-medium">No credit card required</span>
              </li>
              <li className="flex items-center gap-3.5 group">
                <div className="w-8 h-8 rounded bg-white/[0.04] flex items-center justify-center border border-white/[0.08] group-hover:border-white/20 transition-colors">
                  <Zap className="h-4 w-4 text-white" />
                </div>
                <span className="text-sm text-white/70 font-medium">Connect all channels in 2 minutes</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Engine status block */}
        <div className="relative z-10 pt-12">
          <div className="p-4 bg-[#070708]/90 border border-white/[0.07] rounded-lg max-w-[280px]">
            <p className="font-sans text-[8px] text-white/45 uppercase tracking-[0.18em] mb-1 font-bold">ENGINE STATUS</p>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="font-sans text-[9px] uppercase tracking-wider text-white/85 font-semibold">AI Command Node Active</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Right Onboarding form (60%) */}
      <main className="w-full lg:w-[60%] bg-[#070708] flex flex-col justify-center items-center px-6 py-12 overflow-y-auto">
        <div className="w-full max-w-[480px]">
          {/* Mobile brand header (shown on small screens) */}
          <div className="lg:hidden flex items-center justify-center mb-10 cursor-pointer" onClick={() => onNavigate('landing')}>
            <RemlinLogo className="h-9 w-auto" />
          </div>

          {/* Form Header */}
          <header className="text-center lg:text-left mb-8 space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-sans font-bold text-white tracking-tight">Create your command center</h2>
            <div className="flex items-center justify-center lg:justify-start gap-2">
              <span className="text-xs text-white/40">Join 5,000+ elite merchants</span>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded border border-white/10 bg-white/[0.05] text-[8px] font-bold text-white uppercase tracking-wider font-sans">
                PRO TIER
              </span>
            </div>
          </header>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {signupError && (
              <div role="alert" className="bg-[#ea4335]/10 border border-[#ea4335]/20 text-[#ea4335] text-[11px] p-2.5 rounded text-center font-sans">
                {signupError}
              </div>
            )}

            {/* Row 1: Name Fields */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="font-sans text-[9px] font-bold text-white/50 uppercase tracking-[0.15em] block" htmlFor="full-name">
                  Full Name
                </label>
                <input 
                  id="full-name"
                  type="text"
                  required
                  autoComplete="name"
                  placeholder="John Doe"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full bg-[#161618] border border-white/[0.06] rounded px-3.5 py-2.5 text-xs text-white placeholder-white/20 focus:border-white/20 transition-all outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="font-sans text-[9px] font-bold text-white/50 uppercase tracking-[0.15em] block" htmlFor="business-name">
                  Business Name
                </label>
                <input 
                  id="business-name"
                  type="text"
                  required
                  autoComplete="organization"
                  placeholder="Acme Corp"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="w-full bg-[#161618] border border-white/[0.06] rounded px-3.5 py-2.5 text-xs text-white placeholder-white/20 focus:border-white/20 transition-all outline-none"
                />
              </div>
            </div>

            {/* Row 2: Contacts */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="font-sans text-[9px] font-bold text-white/50 uppercase tracking-[0.15em] block" htmlFor="mobile-number">
                  Mobile Number <span className="normal-case tracking-normal font-medium text-white/30">(optional)</span>
                </label>
                <input
                  id="mobile-number"
                  type="tel"
                  autoComplete="tel"
                  placeholder="+880 1XXX XXXXXX"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  className="w-full bg-[#161618] border border-white/[0.06] rounded px-3.5 py-2.5 text-xs text-white placeholder-white/20 focus:border-white/20 transition-all outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="font-sans text-[9px] font-bold text-white/50 uppercase tracking-[0.15em] block" htmlFor="email">
                  Email Address
                </label>
                <input 
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="john@acme.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-[#161618] border border-white/[0.06] rounded px-3.5 py-2.5 text-xs text-white placeholder-white/20 focus:border-white/20 transition-all outline-none"
                />
              </div>
            </div>

            {/* Row 3: Password */}
            <div className="space-y-1.5 relative">
              <label className="font-sans text-[9px] font-bold text-white/50 uppercase tracking-[0.15em] block" htmlFor="password">
                Password
              </label>
              <input 
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={MIN_PASSWORD_LENGTH}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-[#161618] border border-white/[0.06] rounded px-3.5 py-2.5 text-xs text-white placeholder-white/20 focus:border-white/20 transition-all outline-none pr-10"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-[32px] text-white/30 hover:text-white transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {/* Terms checkbox */}
            <div className="flex items-start gap-3 py-1">
              <input 
                id="terms"
                type="checkbox"
                required
                checked={agreeTerms}
                onChange={(e) => setAgreeTerms(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-white/[0.08] bg-[#161618] text-white focus:ring-0 focus:ring-offset-0 cursor-pointer"
              />
              <label className="text-xs text-white/50 leading-tight cursor-pointer select-none" htmlFor="terms">
                I agree to the{' '}
                <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-white hover:underline transition-all font-semibold">Terms of Service</a>
                {' '}and{' '}
                <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-white hover:underline transition-all font-semibold">Privacy Policy</a>.
              </label>
            </div>

            {/* Submit Button */}
            <button 
              type="submit"
              disabled={isLoading || !agreeTerms}
              className="w-full bg-gradient-to-br from-[#2552c6] to-[#14307c] border border-blue-400/40 text-white shadow-[0_6px_22px_rgba(37,82,198,0.45)] hover:brightness-110 py-4 rounded-xl font-bold font-sans text-[11px] uppercase tracking-widest transition-all active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isLoading ? (
                <span>CREATING COMMAND CENTER...</span>
              ) : (
                <>
                  Claim Your AI Sales Agent
                  <ArrowRight className="h-3.5 w-3.5 text-black" />
                </>
              )}
            </button>
          </form>

          {/* Onboarding Footer */}
          <footer className="mt-8 pt-6 border-t border-white/[0.06] text-center space-y-5">
            {/* Divider */}
            <div className="flex items-center gap-3 w-full">
              <div className="flex-1 h-px bg-white/[0.06]" />
              <span className="font-sans text-[9px] text-white/30 uppercase tracking-widest font-bold">or</span>
              <div className="flex-1 h-px bg-white/[0.06]" />
            </div>

            {/* Google Sign-Up */}
            <button
              type="button"
              onClick={() => { window.location.href = getGoogleConnectUrl(); }}
              className="w-full flex items-center justify-center gap-2.5 bg-transparent border border-white/[0.12] hover:border-white/25 hover:bg-white/[0.04] text-white py-3 font-sans text-[11px] uppercase tracking-widest font-bold transition-all active:scale-[0.98] rounded cursor-pointer"
            >
              <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
                <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"/>
                <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"/>
                <path fill="#FBBC05" d="M3.964 10.707A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.707V4.961H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.039l3.007-2.332z"/>
                <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.961L3.964 7.293C4.672 5.163 6.656 3.58 9 3.58z"/>
              </svg>
              Continue with Google
            </button>

            <p className="text-xs text-white/50 font-sans">
              Already have an account?{' '}
              <button 
                onClick={() => onNavigate('login')}
                className="text-white font-bold hover:underline transition-colors ml-1 cursor-pointer"
              >
                Sign In
              </button>
            </p>

            <p className="text-[11px] text-white/40 font-sans">
              Questions? <a href={contactMailto()} className="text-white/70 hover:text-white hover:underline transition-colors">{CONTACT_EMAIL}</a>
            </p>

            <div className="flex justify-center gap-6 text-white/30 text-[9px] font-sans uppercase tracking-wider font-bold">
              <span>GDPR Compliant</span>
              <span>AES-256 Encryption</span>
            </div>
          </footer>
        </div>
      </main>
    </div>
  );
}
