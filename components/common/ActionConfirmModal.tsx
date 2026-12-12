'use client';

import React, { useEffect } from 'react';
import { AlertTriangle, Trash2, HelpCircle, Info } from 'lucide-react';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { AppLoader } from '@/components/ui/AppLoader';

export interface ActionConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  subtitle?: string;
  message: React.ReactNode;
  infoCallout?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'primary';
  iconType?: 'trash' | 'alert' | 'help' | 'info';
  isLoading?: boolean;
}

export const ActionConfirmModal: React.FC<ActionConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  subtitle,
  message,
  infoCallout,
  confirmLabel,
  cancelLabel,
  variant = 'danger',
  iconType,
  isLoading = false,
}) => {
  const { t } = useLanguage();

  // Close on Escape key press
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onClose]);

  if (!isOpen) return null;

  // Determine Icon & Icon container styling based on variant/iconType
  const resolvedIconType = iconType || (variant === 'danger' ? 'trash' : variant === 'warning' ? 'alert' : 'help');

  const renderIcon = () => {
    switch (resolvedIconType) {
      case 'trash':
        return <Trash2 className="w-5 h-5 text-[#DC2626]" />;
      case 'alert':
        return <AlertTriangle className="w-5 h-5 text-[#B45309]" />;
      case 'info':
        return <Info className="w-5 h-5 text-[#A66A35]" />;
      case 'help':
      default:
        return <HelpCircle className="w-5 h-5 text-[#A66A35]" />;
    }
  };

  const iconBgClasses =
    variant === 'danger'
      ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
      : variant === 'warning'
      ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
      : 'bg-[#F5ECE2] border-[#E5DFD7] text-[#A66A35]';

  const confirmBtnClasses =
    variant === 'danger'
      ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
      : variant === 'warning'
      ? 'bg-[#D97706] hover:bg-[#B45309] text-white'
      : 'bg-[#A66A35] hover:bg-[#805025] text-white';

  const defaultConfirmLabel =
    variant === 'danger'
      ? t('delete') || 'Delete'
      : t('confirm') || 'Confirm';

  const defaultCancelLabel = t('cancel') || 'Cancel';

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isLoading) {
          onClose();
        }
      }}
    >
      <div
        className="w-[95vw] sm:w-full max-w-sm sm:max-w-md max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header with Icon Badge */}
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-full flex items-center justify-center border shrink-0 ${iconBgClasses}`}>
            {renderIcon()}
          </div>
          <div>
            <h4 className="font-bold text-sm text-[#222222]">{title}</h4>
            {subtitle && <p className="text-[11px] text-[#5C5852] mt-0.5">{subtitle}</p>}
          </div>
        </div>

        {/* Message Body */}
        <div className="text-[#5C5852] leading-relaxed text-xs">
          {message}
        </div>

        {/* Info Callout Box */}
        {infoCallout && (
          <div className="p-2.5 rounded-lg bg-[#FAF8F5] border border-[#E5DFD7] text-[11px] text-[#5C5852] leading-normal">
            {infoCallout}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F2EEE8]">
          <button
            type="button"
            disabled={isLoading}
            onClick={onClose}
            className="px-3.5 py-1.5 border border-[#D4CCC0] text-[#5C5852] hover:bg-[#F2EEE8] font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-50"
          >
            {cancelLabel || defaultCancelLabel}
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={onConfirm}
            className={`px-4 py-1.5 font-bold rounded-md shadow-2xs transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5 ${confirmBtnClasses}`}
          >
            {isLoading && <AppLoader size="sm" onDark />}
            <span>{confirmLabel || defaultConfirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
