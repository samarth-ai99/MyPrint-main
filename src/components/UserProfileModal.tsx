import React, { useEffect, useRef, useState } from 'react';
import { X, Upload, CheckCircle2, Trash2, Save } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  AVATAR_EMOJIS,
  type AvatarEmoji,
  type UserProfileData,
} from '../types/order';
import { saveUserProfile } from '../firebase';

interface UserProfileModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  profile: UserProfileData | null;
  onProfileSaved: (saved: UserProfileData) => void;
}

function compressAvatarPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected photo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        if (dataUrl.length > 110000) {
          resolve(canvas.toDataURL('image/jpeg', 0.55));
        } else {
          resolve(dataUrl);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  open,
  onClose,
  user,
  profile,
  onProfileSaved,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [stateVal, setStateVal] = useState('');
  const [pincode, setPincode] = useState('');
  const [avatarEmoji, setAvatarEmoji] = useState<AvatarEmoji>('😎');
  const [photoDataUrl, setPhotoDataUrl] = useState('');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    setDisplayName(profile?.displayName || user.displayName || '');
    setPhone(profile?.phone || '');
    setAddressLine(profile?.addressLine || '');
    setCity(profile?.city || '');
    setStateVal(profile?.state || '');
    setPincode(profile?.pincode || '');
    setAvatarEmoji(profile?.avatarEmoji || '😎');
    setPhotoDataUrl(profile?.photoDataUrl || '');
    setErrorMsg(null);
    setSavedSuccess(false);
  }, [open, user, profile]);

  if (!open || !user) return null;

  const handlePhotoUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please pick a PNG, JPG, or WebP photo.');
      return;
    }
    setErrorMsg(null);
    try {
      const compressed = await compressAvatarPhoto(file);
      setPhotoDataUrl(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not process profile photo.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedSuccess(false);

    const cleanPhone = phone.replace(/\D/g, '').slice(0, 10);
    const cleanPin = pincode.replace(/\D/g, '').slice(0, 6);

    if (cleanPhone && !/^[6-9][0-9]{9}$/.test(cleanPhone)) {
      setErrorMsg('Phone number must be a valid 10-digit Indian mobile number (starting with 6–9).');
      return;
    }
    if (cleanPin && !/^[1-9][0-9]{5}$/.test(cleanPin)) {
      setErrorMsg('Pincode must be a valid 6-digit Indian pincode.');
      return;
    }

    setSaving(true);
    try {
      const payload: Omit<UserProfileData, 'uid' | 'updatedAt'> = {
        displayName: displayName.trim().slice(0, 100),
        phone: cleanPhone,
        addressLine: addressLine.trim().slice(0, 300),
        city: city.trim().slice(0, 80),
        state: stateVal.trim().slice(0, 80),
        pincode: cleanPin,
        avatarEmoji,
        photoDataUrl,
      };
      await saveUserProfile(user.uid, payload);
      onProfileSaved({ uid: user.uid, ...payload });
      setSavedSuccess(true);
      setTimeout(() => {
        onClose();
      }, 650);
    } catch {
      setErrorMsg('Could not save profile right now. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-profile-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111827]/75 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#FAF9F6] dark:bg-[#131A2A] tactile-card max-h-[92vh] overflow-y-auto">
        {/* Top Bar */}
        <div className="px-5 py-4 bg-[#111827] text-white flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#BEF264] text-[#111827] border-[1.5px] border-white flex items-center justify-center text-xl overflow-hidden shrink-0">
              {photoDataUrl ? (
                <img
                  src={photoDataUrl}
                  alt="Profile avatar"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{avatarEmoji}</span>
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="user-profile-title"
                className="font-display text-lg font-extrabold leading-tight truncate"
              >
                My Profile
              </h2>
              <p className="font-mono-num text-xs text-slate-300 truncate">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile dialog"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {/* Avatar Picker: Emoji or Photo Upload */}
          <div>
            <p className="text-xs font-mono-num font-bold uppercase text-[#4B5563] dark:text-[#94A3B8] mb-2.5">
              Pick Your Avatar Emoji or Upload Photo
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {AVATAR_EMOJIS.map((emoji) => {
                const selected = !photoDataUrl && avatarEmoji === emoji;
                return (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      setAvatarEmoji(emoji);
                      setPhotoDataUrl('');
                    }}
                    aria-label={`Select ${emoji} avatar`}
                    className={`w-11 h-11 rounded-xl border-[1.5px] text-xl flex items-center justify-center cursor-pointer transition-transform ${
                      selected
                        ? 'bg-[#BEF264] border-[#111827] shadow-[2px_2px_0px_#111827] scale-105'
                        : 'bg-white dark:bg-[#0B0F19] border-[#111827]/25 dark:border-[#334155] hover:border-[#2563EB]'
                    }`}
                  >
                    {emoji}
                  </button>
                );
              })}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handlePhotoUpload(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="tactile-btn h-11 px-3.5 rounded-xl bg-white dark:bg-[#0B0F19] text-[#111827] dark:text-[#F8FAFC] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#BEF264]" />
                {photoDataUrl ? 'Change Photo' : 'Upload Photo'}
              </button>

              {photoDataUrl && (
                <button
                  type="button"
                  onClick={() => setPhotoDataUrl('')}
                  aria-label="Remove uploaded profile photo"
                  className="h-11 px-2.5 rounded-xl border border-red-500/40 text-red-600 dark:text-red-400 text-xs font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Saved Delivery Defaults */}
          <div className="space-y-3 pt-4 border-t border-[#111827]/12 dark:border-[#334155]">
            <p className="text-xs font-mono-num font-bold uppercase text-[#4B5563] dark:text-[#94A3B8]">
              Default Checkout Info (Auto-Fills Future Orders)
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="profile-name"
                  className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1] mb-1"
                >
                  Full Name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  maxLength={100}
                  placeholder="Your full name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-white dark:bg-[#0B0F19] text-sm text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label
                  htmlFor="profile-phone"
                  className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1] mb-1"
                >
                  10-Digit Mobile / WhatsApp
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="9876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  className="w-full px-3 py-2.5 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-white dark:bg-[#0B0F19] font-mono-num text-sm text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="profile-address"
                className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1] mb-1"
              >
                Delivery Address
              </label>
              <input
                id="profile-address"
                type="text"
                maxLength={300}
                placeholder="Room 204, Hostel 5, Campus Road"
                value={addressLine}
                onChange={(e) => setAddressLine(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-white dark:bg-[#0B0F19] text-sm text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label
                  htmlFor="profile-city"
                  className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1] mb-1"
                >
                  City
                </label>
                <input
                  id="profile-city"
                  type="text"
                  maxLength={80}
                  placeholder="Bengaluru"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-white dark:bg-[#0B0F19] text-sm text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label
                  htmlFor="profile-state"
                  className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1] mb-1"
                >
                  State
                </label>
                <input
                  id="profile-state"
                  type="text"
                  maxLength={80}
                  placeholder="Karnataka"
                  value={stateVal}
                  onChange={(e) => setStateVal(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-white dark:bg-[#0B0F19] text-sm text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label
                  htmlFor="profile-pincode"
                  className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1] mb-1"
                >
                  6-Digit Pincode
                </label>
                <input
                  id="profile-pincode"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="560001"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full px-3 py-2.5 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-white dark:bg-[#0B0F19] font-mono-num text-sm text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-600 text-red-700 dark:text-red-300 text-xs font-semibold"
            >
              {errorMsg}
            </div>
          )}

          {savedSuccess && (
            <div className="p-3 rounded-xl bg-[#BEF264] text-[#111827] border border-[#111827] text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Profile saved! Checkout details auto-filled.
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border-[1.5px] border-[#111827]/30 dark:border-[#334155] text-sm font-bold text-[#374151] dark:text-[#CBD5E1] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="tactile-btn px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-display font-extrabold text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
