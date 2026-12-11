import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  User,
  Lock,
  Building2,
  Trash2,
  Eye,
  EyeOff,
  Upload,
} from 'lucide-react';
import DashboardHeader from './DashboardHeader';
import type { PublicMerchant, PublicStore, OnboardingResponse } from '../lib/api';
import BusinessProfileForm from './BusinessProfileForm';
import {
  Feedback,
  SectionCard,
  Field,
  Input,
  SaveButton,
} from './profile/ProfileFormParts';
import type { FeedbackProps } from './profile/ProfileFormParts';

// ── Page-level types ──────────────────────────────────────────────────────────

interface SettingsPageProps {
  merchant: PublicMerchant | null;
  store: PublicStore | null;
  onUpdateProfile: (input: {
    name?: string;
    phone?: string;
    email?: string;
    currentPassword?: string;
    password?: string;
  }) => Promise<void>;
  onBusinessSaved: (response: OnboardingResponse) => void;
  onUploadAvatar: (file: File) => Promise<void>;
  onDeleteAvatar: () => Promise<void>;
}

// ── Avatar section ────────────────────────────────────────────────────────────

function AvatarSection({
  merchant,
  onUploadAvatar,
  onDeleteAvatar,
}: {
  merchant: PublicMerchant | null;
  onUploadAvatar: (file: File) => Promise<void>;
  onDeleteAvatar: () => Promise<void>;
}) {
  const [dragActive, setDragActive] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackProps | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);

  // Revoke object URL when component unmounts or preview changes
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const showFeedback = useCallback((fb: FeedbackProps) => {
    setFeedback(fb);
    const t = setTimeout(() => setFeedback(null), 3500);
    return () => clearTimeout(t);
  }, []);

  const processFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith('image/')) {
        showFeedback({ type: 'error', message: 'Please select an image file.' });
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        showFeedback({ type: 'error', message: 'Image must be 2 MB or smaller.' });
        return;
      }
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      const objectUrl = URL.createObjectURL(file);
      previewUrlRef.current = objectUrl;
      setPreview(objectUrl);
      setPendingFile(file);
    },
    [showFeedback],
  );

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(e.type === 'dragenter' || e.type === 'dragover');
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = '';
  };

  const handleUpload = async () => {
    if (!pendingFile) return;
    setUploading(true);
    try {
      await onUploadAvatar(pendingFile);
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      setPreview(null);
      setPendingFile(null);
      showFeedback({ type: 'success', message: 'Profile picture updated.' });
    } catch (err: any) {
      showFeedback({ type: 'error', message: err?.message || 'Upload failed. Please try again.' });
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async () => {
    if (!merchant?.avatarUrl && !preview) return;
    if (preview) {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
      setPreview(null);
      setPendingFile(null);
      return;
    }
    setUploading(true);
    try {
      await onDeleteAvatar();
      showFeedback({ type: 'success', message: 'Profile picture removed.' });
    } catch (err: any) {
      showFeedback({ type: 'error', message: err?.message || 'Failed to remove picture.' });
    } finally {
      setUploading(false);
    }
  };

  const displayAvatar = preview || merchant?.avatarUrl || null;

  return (
    <SectionCard
      title="Profile picture"
      description="Shown in your merchant portal header. JPEG, PNG, WebP, or GIF up to 2 MB."
    >
      <div
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        className={`flex flex-col sm:flex-row sm:items-center gap-4 rounded-xl transition-colors ${
          dragActive ? 'bg-white/[0.06] ring-1 ring-white/30 p-3 -m-3' : ''
        }`}
      >
        {/* Circular avatar preview */}
        <div className="shrink-0">
          <div className="w-16 h-16 rounded-full overflow-hidden bg-white/[0.06] border border-white/15 flex items-center justify-center">
            {displayAvatar ? (
              <img
                src={displayAvatar}
                alt="Profile"
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            ) : (
              <User className="w-7 h-7 text-white/35" />
            )}
          </div>
        </div>

        {/* Clean inline controls */}
        <div className="flex-1 flex flex-col gap-2.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="btn-glass px-3.5 py-2 text-[12.5px] font-medium text-white/90 hover:text-white rounded-xl inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5 text-white/70" />
              {displayAvatar ? 'Change photo' : 'Upload photo'}
            </button>

            {pendingFile && (
              <button
                type="button"
                onClick={handleUpload}
                disabled={uploading}
                className="btn-light-primary px-4 py-2 text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {uploading ? (
                  <span className="w-3 h-3 rounded-full border-2 border-black/30 border-t-black animate-spin" />
                ) : null}
                Save photo
              </button>
            )}

            {displayAvatar && !uploading && (
              <button
                type="button"
                onClick={handleRemove}
                className="px-3 py-2 text-[12.5px] font-medium text-[#ff9d92] hover:bg-[rgba(96,20,14,0.35)] rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            )}
          </div>

          <p className="text-[12px] text-white/50 truncate">
            {pendingFile
              ? `Selected: ${pendingFile.name}`
              : 'You can also drag and drop an image here.'}
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={handleFileChange}
          />

          <AnimatePresence mode="wait">
            {feedback && <Feedback key="fb" type={feedback.type} message={feedback.message} />}
          </AnimatePresence>
        </div>
      </div>
    </SectionCard>
  );
}

// ── Personal information section ──────────────────────────────────────────────

function PersonalInfoSection({
  merchant,
  onUpdateProfile,
}: {
  merchant: PublicMerchant | null;
  onUpdateProfile: SettingsPageProps['onUpdateProfile'];
}) {
  const [name, setName] = useState(merchant?.name || '');
  const [email, setEmail] = useState(merchant?.email || '');
  const [phone, setPhone] = useState(merchant?.phone || '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackProps | null>(null);

  // Sync if merchant data changes (e.g. after successful save in another section)
  useEffect(() => {
    setName(merchant?.name || '');
    setEmail(merchant?.email || '');
    setPhone(merchant?.phone || '');
  }, [merchant?.name, merchant?.email, merchant?.phone]);

  const showFeedback = useCallback((fb: FeedbackProps) => {
    setFeedback(fb);
    const t = setTimeout(() => setFeedback(null), 3500);
    return () => clearTimeout(t);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showFeedback({ type: 'error', message: 'Full name is required.' });
      return;
    }
    setSaving(true);
    try {
      await onUpdateProfile({ name: name.trim(), email: email.trim(), phone: phone.trim() });
      showFeedback({ type: 'success', message: 'Personal information saved.' });
    } catch (err: any) {
      showFeedback({ type: 'error', message: err?.message || 'Failed to save. Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard
      title="Personal information"
      description="Your name and contact details shown in the merchant console."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Full name">
            <Input
              value={name}
              onChange={setName}
              placeholder="Jane Smith"
              disabled={saving}
              autoComplete="name"
            />
          </Field>
          <Field
            label="Email address"
            note="Takes effect immediately with no verification email."
          >
            <Input
              type="email"
              value={email}
              onChange={setEmail}
              placeholder="you@example.com"
              disabled={saving}
              autoComplete="email"
            />
          </Field>
        </div>
        <div className="sm:max-w-[calc(50%-0.5rem)]">
          <Field label="Phone number">
            <Input
              type="tel"
              value={phone}
              onChange={setPhone}
              placeholder="+880 1XXX-XXXXXX"
              disabled={saving}
              autoComplete="tel"
            />
          </Field>
        </div>

        <AnimatePresence mode="wait">
          {feedback && <Feedback key="fb" type={feedback.type} message={feedback.message} />}
        </AnimatePresence>

        <SaveButton loading={saving} label="Save changes" />
      </form>
    </SectionCard>
  );
}

// ── Business information section ──────────────────────────────────────────────

function BusinessInfoSection({
  merchant,
  store,
  onBusinessSaved,
}: {
  merchant: PublicMerchant | null;
  store: PublicStore | null;
  onBusinessSaved: SettingsPageProps['onBusinessSaved'];
}) {
  if (!merchant || !store) return null;
  return <BusinessProfileForm merchant={merchant} store={store} onComplete={onBusinessSaved} submitLabel="Save your business" />;
}

// ── Security section ──────────────────────────────────────────────────────────

function SecuritySection({
  merchant,
  onUpdateProfile,
}: {
  merchant: PublicMerchant | null;
  onUpdateProfile: SettingsPageProps['onUpdateProfile'];
}) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackProps | null>(null);

  const showFeedback = useCallback((fb: FeedbackProps) => {
    setFeedback(fb);
    const t = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(t);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      showFeedback({ type: 'error', message: 'Current password is required.' });
      return;
    }
    if (newPassword.length < 8) {
      showFeedback({ type: 'error', message: 'New password must be at least 8 characters.' });
      return;
    }
    if (newPassword.length > 128) {
      showFeedback({ type: 'error', message: 'New password must be 128 characters or fewer.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      showFeedback({ type: 'error', message: 'New passwords do not match.' });
      return;
    }
    setSaving(true);
    try {
      await onUpdateProfile({ currentPassword, password: newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showFeedback({ type: 'success', message: 'Password changed. Other active sessions have been signed out.' });
    } catch (err: any) {
      showFeedback({ type: 'error', message: err?.message || 'Failed to change password.' });
    } finally {
      setSaving(false);
    }
  };

  const EyeToggle = ({
    show,
    onToggle,
  }: {
    show: boolean;
    onToggle: () => void;
  }) => (
    <button
      type="button"
      onClick={onToggle}
      className="text-white/55 hover:text-white transition-colors cursor-pointer"
      tabIndex={-1}
      aria-label={show ? 'Hide password' : 'Show password'}
    >
      {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
    </button>
  );

  // Google-only accounts don't have a passwordHash; the server returns a 400 with a
  // clear message — we surface that error text directly rather than guessing client-side.

  return (
    <SectionCard
      title="Change password"
      description="Use 8–128 characters. Updating your password signs out all other active sessions."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="sm:max-w-[calc(50%-0.5rem)]">
          <Field label="Current password">
            <Input
              type={showCurrent ? 'text' : 'password'}
              value={currentPassword}
              onChange={setCurrentPassword}
              placeholder="Enter current password"
              disabled={saving}
              autoComplete="current-password"
              rightSlot={<EyeToggle show={showCurrent} onToggle={() => setShowCurrent((v) => !v)} />}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="New password">
            <Input
              type={showNew ? 'text' : 'password'}
              value={newPassword}
              onChange={setNewPassword}
              placeholder="At least 8 characters"
              disabled={saving}
              autoComplete="new-password"
              rightSlot={<EyeToggle show={showNew} onToggle={() => setShowNew((v) => !v)} />}
            />
          </Field>
          <Field label="Confirm new password">
            <Input
              type={showConfirm ? 'text' : 'password'}
              value={confirmPassword}
              onChange={setConfirmPassword}
              placeholder="Re-enter new password"
              disabled={saving}
              autoComplete="new-password"
              rightSlot={<EyeToggle show={showConfirm} onToggle={() => setShowConfirm((v) => !v)} />}
            />
          </Field>
        </div>

        <AnimatePresence mode="wait">
          {feedback && <Feedback key="fb" type={feedback.type} message={feedback.message} />}
        </AnimatePresence>

        <SaveButton loading={saving} label="Update password" />
      </form>
    </SectionCard>
  );
}

// ── Nav tab ───────────────────────────────────────────────────────────────────

type SettingsTab = 'profile' | 'business' | 'security';

const TABS: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
  { id: 'profile', label: 'Profile', icon: <User className="w-3.5 h-3.5" /> },
  { id: 'business', label: 'Business', icon: <Building2 className="w-3.5 h-3.5" /> },
  { id: 'security', label: 'Security', icon: <Lock className="w-3.5 h-3.5" /> },
];

// ── Main page ─────────────────────────────────────────────────────────────────

export default function SettingsPage({
  merchant,
  store,
  onUpdateProfile,
  onBusinessSaved,
  onUploadAvatar,
  onDeleteAvatar,
}: SettingsPageProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');

  return (
    <div className="w-full flex-grow flex flex-col text-left">
      <DashboardHeader title="Settings" searchPlaceholder="Search settings…" />

      <div className="w-full flex-grow space-y-5 p-4 sm:p-6 md:p-8">
        {/* Page header + Obsidian glass tab pills */}
        <div className="flex flex-col gap-4">
          <div>
            <h1 className="font-sans font-bold text-[19px] text-white tracking-[-0.01em]">
              Settings
            </h1>
            <p className="text-[13px] text-white/55 mt-0.5">
              Manage your account profile, business details, and security.
            </p>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar shrink-0 flex-nowrap">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full border text-[13px] font-sans transition-all cursor-pointer whitespace-nowrap backdrop-blur-md ${
                    isActive
                      ? 'bg-gradient-to-b from-white/18 to-white/8 border-white/30 text-white font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_4px_12px_rgba(0,0,0,0.35)]'
                      : 'bg-white/[0.03] border-white/[0.08] text-white/60 hover:text-white hover:bg-white/[0.08] hover:border-white/18'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Section content */}
        <AnimatePresence mode="wait">
          {activeTab === 'profile' && (
            <motion.div
              key="profile"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="flex flex-col gap-5"
            >
              <AvatarSection
                merchant={merchant}
                onUploadAvatar={onUploadAvatar}
                onDeleteAvatar={onDeleteAvatar}
              />
              <PersonalInfoSection merchant={merchant} onUpdateProfile={onUpdateProfile} />
            </motion.div>
          )}

          {activeTab === 'business' && (
            <motion.div
              key="business"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
            >
              <BusinessInfoSection merchant={merchant} store={store} onBusinessSaved={onBusinessSaved} />
            </motion.div>
          )}

          {activeTab === 'security' && (
            <motion.div
              key="security"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
            >
              <SecuritySection merchant={merchant} onUpdateProfile={onUpdateProfile} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
