'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { useLanguage, LanguageSelector } from '@/lib/i18n/LanguageContext';
import { Mail, KeyRound, ShieldCheck, ArrowRight, Clock, RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import { useRouter, usePathname } from 'next/navigation';
import { AppLoader } from '@/components/ui/AppLoader';
import { isCashierRole } from '@/lib/auth/roles';

interface LoginModalProps {
  onSuccess: (user: any) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({ onSuccess }) => {
  const { t } = useLanguage();
  const router = useRouter();
  const pathname = usePathname();

  // Email + 2FA states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [requiresOtp, setRequiresOtp] = useState(false);
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  // Enable editing on any genuine user interaction (click, focus, touch)
  const enableEditing = () => {
    setIsReadOnly(false);
  };

  // Clean initial state on mount
  useEffect(() => {
    setEmail('');
    setPassword('');
  }, []);

  // Strict OTP Lifecycle & Escalating Cooldown Timers
  // Resend cooldown timer: starts at 60s, strictly stops at 0, never auto-restarts
  const [resendCooldown, setResendCooldown] = useState(60);
  // OTP code validity timer: strictly 5 minutes (300s)
  const [codeExpirySeconds, setCodeExpirySeconds] = useState(300);
  // Progressive security cooldowns (5-min, 15-min, 24-hr lockout after multiple failures)
  const [securityCooldown, setSecurityCooldown] = useState(0);
  const [isLocked24h, setIsLocked24h] = useState(false);

  useEffect(() => {
    if (!requiresOtp) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      setCodeExpirySeconds((prev) => (prev > 0 ? prev - 1 : 0));
      setSecurityCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [requiresOtp]);

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await fetch('/api/auth/login-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.cooldownSeconds) {
          setSecurityCooldown(data.cooldownSeconds);
          setIsLocked24h(data.isLocked24h || false);
        }
        throw new Error(data.error || 'Login failed');
      }

      if (data.requiresOtp) {
        setRequiresOtp(true);
        setOtp(''); // Clean empty OTP input ready for user entry
        setResendCooldown(data.resendInSeconds ?? 60);
        setCodeExpirySeconds(data.expiresInSeconds ?? 300);
        setSecurityCooldown(data.cooldownSeconds && data.cooldownSeconds > 60 ? data.cooldownSeconds : 0);
        setIsLocked24h(data.isLocked24h || false);
        toast.info(data.message || 'OTP sent to your email');
      } else if (data.success) {
        toast.success(`Welcome back, ${data.user.name}`);
        onSuccess(data.user);
        if (isCashierRole(data.user?.role) && pathname !== '/pos') {
          router.replace('/pos');
        }
      }
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const isResendDisabled = resending || resendCooldown > 0 || securityCooldown > 0 || isLocked24h;

  const handleResendOtp = async () => {
    if (isResendDisabled) return;
    setResending(true);

    try {
      const res = await fetch('/api/auth/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.cooldownSeconds) {
          setSecurityCooldown(data.cooldownSeconds);
          setIsLocked24h(data.isLocked24h || false);
        }
        throw new Error(data.error || 'Failed to resend OTP');
      }

      setOtp('');
      // ONLY reset timers when resend request genuinely succeeds
      setResendCooldown(data.resendInSeconds ?? 60);
      setCodeExpirySeconds(data.expiresInSeconds ?? 300);
      setSecurityCooldown(0);
      setIsLocked24h(data.isLocked24h || false);
      toast.success(data.message || 'New 6-digit OTP sent to your email');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setResending(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.cooldownSeconds) {
          setSecurityCooldown(data.cooldownSeconds);
          setIsLocked24h(data.isLocked24h || false);
        }
        throw new Error(data.error || 'Verification failed');
      }

      toast.success(`Security verified. Welcome, ${data.user.name}!`);
      onSuccess(data.user);
      if (isCashierRole(data.user?.role) && pathname !== '/pos') {
        router.replace('/pos');
      }
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/80 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-xl bg-[#FFFFFF] border border-[#E5DFD7] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header Branding */}
        <div className="bg-[#FFFFFF] p-6 text-center relative border-b border-[#E5DFD7]">
          <div className="absolute top-4 right-4">
            <LanguageSelector />
          </div>
          <div className="flex justify-center mb-2">
            <div className="w-12 h-12 rounded-lg bg-[#FAF8F5] flex items-center justify-center p-2 border border-[#E5DFD7]">
              <Image
                src="/brand/yantrashri-symbol-transparent.png"
                alt="Yantrashri Logo"
                width={36}
                height={36}
                className="object-contain"
                priority
              />
            </div>
          </div>
          <h2 className="text-lg font-bold tracking-tight text-[#222222] font-sans">{t('brandName')}</h2>
          <p className="text-xs text-[#5C5852] mt-0.5">{t('loginSubtitle')}</p>
        </div>

        {/* Form Body */}
        <div className="p-6 bg-[#FFFFFF]">
          {!requiresOtp ? (
            <form onSubmit={handleEmailLogin} className="space-y-4" autoComplete="off">
              {/* Hidden Decoy Inputs to Prevent Browser Autofill */}
              <div style={{ position: 'absolute', opacity: 0, height: 0, width: 0, overflow: 'hidden', zIndex: -1 }}>
                <input type="text" name="fake_username_autofill_modal" tabIndex={-1} autoComplete="off" />
                <input type="password" name="fake_password_autofill_modal" tabIndex={-1} autoComplete="off" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#222222] mb-1.5">
                  {t('enterEmail')}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#8A8278] absolute left-3 top-3 pointer-events-none" />
                  <input
                    type="text"
                    name="modal_user_login"
                    value={email}
                    readOnly={isReadOnly}
                    onFocus={enableEditing}
                    onPointerDown={enableEditing}
                    onClick={enableEditing}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    placeholder="email@business.com or 10-digit mobile"
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-[#D4CCC0] bg-[#FFFFFF] text-[#222222] focus:outline-hidden focus:border-[#A66A35]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#222222] mb-1.5">
                  {t('enterPassword')}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#8A8278] absolute left-3 top-3 pointer-events-none" />
                  <input
                    type="password"
                    name="modal_pwd_login"
                    value={password}
                    readOnly={isReadOnly}
                    onFocus={enableEditing}
                    onPointerDown={enableEditing}
                    onClick={enableEditing}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="new-password"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-[#D4CCC0] bg-[#FFFFFF] text-[#222222] focus:outline-hidden focus:border-[#A66A35]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs transition-all shadow-xs disabled:opacity-50 active:scale-[0.99] cursor-pointer"
              >
                {loading ? (
                  <>
                    <AppLoader size="sm" onDark />
                    <span>{t('loading')}</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="text-center">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#F5ECE2] text-[#805025] mb-2 border border-[#E5DFD7]">
                  <ShieldCheck className="w-6 h-6 text-[#A66A35]" />
                </div>
                <h3 className="text-sm font-bold text-[#222222]">{t('enterOtp')}</h3>
                <p className="text-xs text-[#5C5852] mt-1">{t('otpSentMsg')}</p>
              </div>

              <div>
                <input
                  type="text"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  required
                  autoFocus
                  placeholder="000000"
                  className="w-full text-center tracking-[0.5em] font-mono text-2xl py-2.5 rounded-lg border border-[#D4CCC0] bg-[#FFFFFF] text-[#222222] focus:outline-hidden focus:border-[#A66A35]"
                />

                {/* Minimal clean expiry text line */}
                <div className="mt-2 text-center">
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#5C5852] font-medium">
                    <Clock className="w-3.5 h-3.5 text-[#A66A35]" />
                    <span className="tabular-nums font-mono">
                      {codeExpirySeconds > 0
                        ? `Code expires in ${formatTimer(codeExpirySeconds)}`
                        : 'Code expired. Please request a new OTP.'}
                    </span>
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || otp.length !== 6 || codeExpirySeconds === 0}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs transition-all shadow-xs disabled:opacity-50 active:scale-[0.99] cursor-pointer"
              >
                {loading && <AppLoader size="sm" onDark />}
                <span>{loading ? t('loading') : t('verifyAndLogin')}</span>
              </button>

              {/* Timing & Cooldown-aware Resend OTP Button */}
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={isResendDisabled}
                className={`w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs transition-all ${
                  isResendDisabled
                    ? 'border border-[#E5DFD7] bg-[#FAF8F5] text-[#8A8278] cursor-not-allowed opacity-75'
                    : 'border-2 border-[#A66A35] bg-[#FFFFFF] hover:bg-[#F5ECE2] text-[#805025] font-bold shadow-xs cursor-pointer active:scale-[0.99]'
                }`}
              >
                {resending ? <AppLoader size="sm" /> : <RotateCw className="w-3.5 h-3.5" />}
                <span>
                  {isLocked24h
                    ? 'Account OTP locked for 24 hours'
                    : securityCooldown > 0
                    ? `Locked for ${formatTimer(securityCooldown)}`
                    : resendCooldown > 0
                    ? `Resend OTP in ${formatTimer(resendCooldown)}`
                    : resending
                    ? 'Sending new OTP...'
                    : 'Resend OTP'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setRequiresOtp(false)}
                className="w-full text-center text-xs text-[#5C5852] hover:text-[#222222] py-1 font-medium cursor-pointer"
              >
                Back to password
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
