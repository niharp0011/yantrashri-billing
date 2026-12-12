'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useLanguage, LanguageSelector } from '@/lib/i18n/LanguageContext';
import { useApp } from '@/lib/context/AppContext';
import { Mail, KeyRound, ShieldCheck, ArrowRight, Shield, Clock, RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import { AppLoader } from '@/components/ui/AppLoader';
import { getPostLoginRedirectPath, isCashierRole } from '@/lib/auth/roles';

export default function LoginPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const { user, authInitialized, setUser, refreshProfile } = useApp();

  const [rolePreset, setRolePreset] = useState<'OWNER' | 'CASHIER'>('OWNER');

  // Email + Password states - strictly unpopulated for security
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

  // Redirect already authenticated users cleanly (Cashier -> /pos, Owner/Admin -> /)
  useEffect(() => {
    if (authInitialized && user && !requiresOtp) {
      router.replace(getPostLoginRedirectPath(user.role));
    }
  }, [authInitialized, user, requiresOtp, router]);

  // Strict OTP Lifecycle & Escalating Cooldown Timers
  // Resend cooldown timer: starts at 60s, strictly stops at 0, never auto-restarts
  const [resendCooldown, setResendCooldown] = useState(60);
  // OTP code validity timer: strictly 5 minutes (300s)
  const [codeExpirySeconds, setCodeExpirySeconds] = useState(300);
  // Progressive security cooldowns (5-min, 15-min, 24-hr lockout after multiple failures)
  const [securityCooldown, setSecurityCooldown] = useState(0);
  const [isLocked24h, setIsLocked24h] = useState(false);

  // Server hydration on mount: hydrate active OTP session & role lock across reloads
  useEffect(() => {
    async function hydrateActiveOtp() {
      if (!email) return;
      try {
        const res = await fetch(`/api/auth/otp/status?email=${encodeURIComponent(email)}`);
        const data = await res.json();
        if ((data.active || data.hasActiveOtp) && data.expiresInSeconds > 0) {
          setRequiresOtp(true);
          if (data.activeRole === 'CASHIER') {
            setRolePreset('CASHIER');
          } else {
            setRolePreset('OWNER');
          }
          setCodeExpirySeconds(data.expiresInSeconds || 300);
          setResendCooldown(data.resendInSeconds || 0);
          setIsLocked24h(data.isLocked24h || false);
        }
      } catch {
        // Fallback gracefully
      }
    }
    hydrateActiveOtp();
  }, []);

  useEffect(() => {
    if (!requiresOtp) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      setCodeExpirySeconds((prev) => (prev > 0 ? prev - 1 : 0));
      setSecurityCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [requiresOtp]);

  // Non-production testing bridge for deterministic E2E timer verification
  useEffect(() => {
    if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
      (window as any).__setOtpTimersForTesting = (resendSec: number, expirySec?: number) => {
        setResendCooldown(resendSec);
        if (typeof expirySec === 'number') setCodeExpirySeconds(expirySec);
      };
    }
  }, []);

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleRolePreset = (role: 'OWNER' | 'CASHIER') => {
    if (requiresOtp) {
      toast.warning(t('roleLockedNotice'));
      return;
    }
    setRolePreset(role);
    setRequiresOtp(false);
    setPassword('');
  };

  const handleBackToPassword = async () => {
    try {
      await fetch(`/api/auth/otp/status?email=${encodeURIComponent(email)}`, {
        method: 'DELETE',
      });
    } catch {
      // Ignore network cleanup errors
    }
    setRequiresOtp(false);
    setOtp('');
  };

  const getEmailLabel = () => {
    if (rolePreset === 'OWNER') return 'Owner / Admin Email';
    return 'Cashier Email or Mobile';
  };

  const getEmailPlaceholder = () => {
    if (rolePreset === 'OWNER') return 'admin@business.com';
    return 'cashier@business.com or 10-digit mobile';
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await fetch('/api/auth/login-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          role: rolePreset === 'OWNER' ? 'ADMIN' : 'CASHIER',
        }),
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
        setOtp(''); // Keep OTP input clean and ready for user entry
        setResendCooldown(data.resendInSeconds ?? 60);
        setCodeExpirySeconds(data.expiresInSeconds ?? 300);
        setSecurityCooldown(data.cooldownSeconds && data.cooldownSeconds > 60 ? data.cooldownSeconds : 0);
        setIsLocked24h(data.isLocked24h || false);
        toast.info(data.message || 'OTP sent to your email');
      } else if (data.success) {
        if (data.user) {
          setUser(data.user);
          refreshProfile();
        }
        toast.success(`Welcome back, ${data.user.name}`);
        router.replace(data.redirectTo || getPostLoginRedirectPath(data.user?.role));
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
        body: JSON.stringify({
          email,
          role: rolePreset === 'OWNER' ? 'ADMIN' : 'CASHIER',
        }),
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
      // ONLY THEN reset resendCooldown back to 60s and codeExpirySeconds back to 300s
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
        body: JSON.stringify({
          email,
          otp,
          role: rolePreset === 'OWNER' ? 'ADMIN' : 'CASHIER',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.cooldownSeconds) {
          setSecurityCooldown(data.cooldownSeconds);
          setIsLocked24h(data.isLocked24h || false);
        }
        throw new Error(data.error || 'Verification failed');
      }

      if (data.user) {
        setUser(data.user);
        refreshProfile();
      }

      toast.success(`Security verified. Welcome, ${data.user.name}!`);
      router.replace(getPostLoginRedirectPath(data.user?.role));
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#FAF8F5] p-4 text-[#222222]">
      <div className="w-[95vw] sm:w-full max-w-md bg-[#FFFFFF] rounded-xl border border-[#E5DFD7] shadow-[0_4px_24px_rgba(34,34,34,0.06)] overflow-hidden">
        {/* Framed Language & Status Strip inside Card Header */}
        <div className="flex items-center justify-between border-b border-[#E5DFD7] px-6 py-2.5 bg-[#FAF8F5]">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#8A8278]">
            <Shield className="w-3.5 h-3.5 text-[#A66A35]" />
            <span>{t('secureTerminalTitle')}</span>
          </div>
          <LanguageSelector />
        </div>

        {/* Header Branding */}
        <div className="p-6 md:p-7 text-center border-b border-[#E5DFD7] bg-[#FFFFFF] relative">
          <div className="flex justify-center mb-3">
            <div className="w-14 h-14 rounded-xl bg-[#FAF8F5] flex items-center justify-center p-2 border border-[#E5DFD7] shadow-2xs">
              <Image
                src="/brand/yantrashri-symbol-transparent.png"
                alt="Yantrashri Logo"
                width={42}
                height={42}
                className="object-contain"
                priority
              />
            </div>
          </div>
          <h1 className="text-lg md:text-xl font-bold tracking-tight text-[#222222] font-sans">
            YANTRASHRI BILLING PRO
          </h1>
          <p className="text-[11px] text-[#A66A35] font-semibold tracking-wider uppercase mt-1">
            {t('appSubtitle')}
          </p>

          {/* Mutual Role Selector & Lock During OTP */}
          <div className="flex gap-1.5 mt-5 p-1 rounded-lg bg-[#FAF8F5] border border-[#D4CCC0] text-[11px]">
            <button
              type="button"
              disabled={requiresOtp && rolePreset === 'CASHIER'}
              onClick={() => handleRolePreset('OWNER')}
              title={requiresOtp && rolePreset === 'CASHIER' ? t('roleLockedNotice') : undefined}
              className={`flex-1 py-1.5 rounded-md font-medium transition-all ${
                rolePreset === 'OWNER'
                  ? 'bg-[#A66A35] text-white font-bold shadow-2xs cursor-pointer'
                  : requiresOtp
                  ? 'opacity-35 cursor-not-allowed text-[#8A8278]'
                  : 'text-[#5C5852] hover:text-[#222222] cursor-pointer'
              }`}
            >
              {t('ownerAdminRole')}
            </button>
            <button
              type="button"
              disabled={requiresOtp && rolePreset === 'OWNER'}
              onClick={() => handleRolePreset('CASHIER')}
              title={requiresOtp && rolePreset === 'OWNER' ? t('roleLockedNotice') : undefined}
              className={`flex-1 py-1.5 rounded-md font-medium transition-all ${
                rolePreset === 'CASHIER'
                  ? 'bg-[#A66A35] text-white font-bold shadow-2xs cursor-pointer'
                  : requiresOtp
                  ? 'opacity-35 cursor-not-allowed text-[#8A8278]'
                  : 'text-[#5C5852] hover:text-[#222222] cursor-pointer'
              }`}
            >
              {t('cashierRole')}
            </button>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-6 md:p-7 bg-[#FFFFFF]">
          {!requiresOtp ? (
            <form onSubmit={handleEmailLogin} className="space-y-4" autoComplete="off">
              {/* Hidden Decoy Inputs to Prevent Browser Autofill */}
              <div style={{ position: 'absolute', opacity: 0, height: 0, width: 0, overflow: 'hidden', zIndex: -1 }}>
                <input type="text" name="fake_username_autofill" tabIndex={-1} autoComplete="off" />
                <input type="password" name="fake_password_autofill" tabIndex={-1} autoComplete="off" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#222222] mb-1.5">
                  {getEmailLabel()}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#8A8278] absolute left-3 top-3 pointer-events-none" />
                  <input
                    type={rolePreset === 'CASHIER' ? 'text' : 'email'}
                    name="admin_user_login"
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
                    placeholder={getEmailPlaceholder()}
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
                    name="admin_pwd_login"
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
                    <span>
                      {rolePreset === 'OWNER' ? t('sendOtp') : 'Sign In'}
                    </span>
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
                        ? t('codeExpiresIn', { time: formatTimer(codeExpirySeconds) })
                        : t('codeExpiredNotice')}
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
                    ? t('otpLocked24h')
                    : securityCooldown > 0
                    ? `Locked for ${formatTimer(securityCooldown)}`
                    : resendCooldown > 0
                    ? t('resendIn', { time: formatTimer(resendCooldown) })
                    : resending
                    ? 'Sending...'
                    : t('resendOtp')}
                </span>
              </button>

              <button
                type="button"
                onClick={handleBackToPassword}
                className="w-full text-center text-xs text-[#5C5852] hover:text-[#222222] py-1 font-medium cursor-pointer"
              >
                {t('backToPassword')}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
