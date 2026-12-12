'use client';

import React, { useState, useEffect } from 'react';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { useApp } from '@/lib/context/AppContext';
import { INDIAN_STATES } from '@/lib/gst/engine';
import {
  Settings,
  Building2,
  QrCode,
  Landmark,
  MessageSquare,
  ShieldCheck,
  Download,
  Upload,
  Users,
  UserPlus,
  Ban,
  Unlock,
  Trash2,
  Search,
  Shield,
  Receipt,
  FileSpreadsheet,
  X,
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  RotateCcw,
  RefreshCw,
  Clock,
  UserCog,
  Database,
  HelpCircle,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import { AdminProfileSection } from './AdminProfileSection';
import { MasterDataSection } from './MasterDataSection';
import { RecycleBinSection } from './RecycleBinSection';
import { ActionConfirmModal } from '@/components/common/ActionConfirmModal';
import { validateUserOnboardingInput } from '@/lib/validation/onboarding';
import { AppLoader } from '@/components/ui/AppLoader';
import { isAdminOrOwnerRole, isCashierRole, normalizeRoleLower } from '@/lib/auth/roles';

export const SettingsView: React.FC<{ profile: any; onProfileUpdated: () => void }> = ({
  profile,
  onProfileUpdated,
}) => {
  const { t } = useLanguage();
  const { user: currentUser } = useApp();

  const [activeTab, setActiveTab] = useState<
    'business' | 'adminProfile' | 'masters' | 'staff' | 'upi' | 'bank' | 'whatsapp' | 'security' | 'backup' | 'recycleBin' | 'about'
  >('business');

  const [formData, setFormData] = useState({
    name: '',
    tradeName: '',
    gstin: '',
    pan: '',
    stateCode: '24',
    stateName: 'Gujarat',
    drugLicense: '',
    fssaiLicense: '',
    address: '',
    city: '',
    pincode: '',
    phone: '',
    email: '',
    invoicePrefix: 'YNT/26-27/',
    upiId: '',
    upiPayeeName: '',
    bankName: '',
    bankAccountNo: '',
    bankIfsc: '',
    bankBranch: '',
    termsAndConditions: '',
    defaultTemplate: 'CLASSIC_A4',
    autoEmailEnabled: true,
    autoWhatsAppMode: 'WA_ME',
    invoiceEditWindowMinutes: 10,
    allowCashierInvoiceEdit: true,
  });

  const [loading, setLoading] = useState(false);
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restoring, setRestoring] = useState(false);

  // Staff & User Access Management State
  const [staffUsers, setStaffUsers] = useState<any[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [staffSearch, setStaffSearch] = useState('');
  const [staffRoleFilter, setStaffRoleFilter] = useState<'ALL' | 'CASHIER' | 'ADMIN'>('ALL');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [actionInProgressId, setActionInProgressId] = useState<string | null>(null);
  const [userToDelete, setUserToDelete] = useState<any | null>(null);

  // 15-Day Recycle Bin State
  const [recycleBinItems, setRecycleBinItems] = useState<any[]>([]);

  const fetchRecycleBin = async () => {
    try {
      const res = await fetch('/api/recycle-bin');
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setRecycleBinItems(data.items);
      }
    } catch (err) {
      console.error('Failed to load recycle bin:', err);
    }
  };

  useEffect(() => {
    fetchRecycleBin();
  }, []);

  // Add Staff / User Onboarding Form State
  const [newStaff, setNewStaff] = useState({
    name: '',
    businessName: '',
    phone: '',
    email: '',
    address: '',
    stateCode: '24',
    role: 'CASHIER' as 'CASHIER' | 'ADMIN',
    password: '',
    gstin: '',
    upiId: '',
  });
  const [isSubmittingStaff, setIsSubmittingStaff] = useState(false);

  const openAddStaffModal = () => {
    setNewStaff({
      name: '',
      businessName: formData.name || profile?.name || '',
      phone: '',
      email: '',
      address: formData.address || profile?.address || '',
      stateCode: formData.stateCode || profile?.stateCode || '24',
      role: 'CASHIER',
      password: '',
      gstin: formData.gstin || profile?.gstin || '',
      upiId: formData.upiId || profile?.upiId || '',
    });
    setIsAddModalOpen(true);
  };

  useEffect(() => {
    if (profile) {
      setFormData({
        name: profile.name || '',
        tradeName: profile.tradeName || '',
        gstin: profile.gstin || '',
        pan: profile.pan || '',
        stateCode: profile.stateCode || '24',
        stateName: profile.stateName || 'Gujarat',
        drugLicense: profile.drugLicense || '',
        fssaiLicense: profile.fssaiLicense || '',
        address: profile.address || '',
        city: profile.city || '',
        pincode: profile.pincode || '',
        phone: profile.phone || '',
        email: profile.email || '',
        invoicePrefix: profile.invoicePrefix || 'YNT/26-27/',
        upiId: profile.upiId || '',
        upiPayeeName: profile.upiPayeeName || '',
        bankName: profile.bankName || '',
        bankAccountNo: profile.bankAccountNo || '',
        bankIfsc: profile.bankIfsc || '',
        bankBranch: profile.bankBranch || '',
        termsAndConditions: profile.termsAndConditions || '',
        defaultTemplate: profile.defaultTemplate || 'CLASSIC_A4',
        autoEmailEnabled: profile.autoEmailEnabled ?? true,
        autoWhatsAppMode: profile.autoWhatsAppMode || 'WA_ME',
        invoiceEditWindowMinutes: profile.invoiceEditWindowMinutes !== undefined ? profile.invoiceEditWindowMinutes : 10,
        allowCashierInvoiceEdit: profile.allowCashierInvoiceEdit !== undefined ? profile.allowCashierInvoiceEdit : true,
      });
    }
  }, [profile]);

  const fetchStaffUsers = async () => {
    setLoadingStaff(true);
    try {
      const res = await fetch('/api/users');
      const data = await res.json();
      if (res.ok && data.users) {
        setStaffUsers(data.users);
      }
    } catch (err) {
      console.error('Failed to load staff accounts:', err);
    } finally {
      setLoadingStaff(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'staff') {
      fetchStaffUsers();
    }
  }, [activeTab]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await fetch('/api/settings/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update settings');

      toast.success(t('profileSaved'));
      onProfileUpdated();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadBackup = async () => {
    if (downloadingBackup) return;
    setDownloadingBackup(true);
    try {
      const res = await fetch('/api/settings/backup');
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to download backup snapshot');
      }
      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') || '';
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const filename = match?.[1] || `Yantrashri_Backup_${new Date().toISOString().split('T')[0]}.enc.json`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast.success('Encrypted backup downloaded');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setDownloadingBackup(false);
    }
  };

  const handleRestoreBackup = async () => {
    if (!restoreFile || restoring) return;
    setRestoring(true);

    try {
      const text = await restoreFile.text();
      const payload = JSON.parse(text);

      const res = await fetch('/api/settings/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Restore failed');

      toast.success(data.message || 'Database restored successfully');
      setRestoreFile(null);
      onProfileUpdated();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setRestoring(false);
    }
  };

  // 1-Click Toggle Block / Unblock Staff
  const handleToggleBlock = async (user: any) => {
    if (isProtectedUser(user)) {
      toast.error(
        user.isMasterAccount
          ? 'Built-in Master account cannot be blocked.'
          : 'Primary Administrator account cannot be blocked.'
      );
      return;
    }

    setActionInProgressId(user.id);
    const willBlock = !user.isBlocked;

    try {
      const res = await fetch(`/api/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isBlocked: willBlock }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update user status');

      setStaffUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, isBlocked: willBlock } : u))
      );

      toast.success(
        willBlock
          ? `${user.name} has been blocked. Terminal access revoked.`
          : `${user.name} has been unblocked. Terminal access restored.`
      );
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setActionInProgressId(null);
    }
  };

  // Remove Staff Member
  const handleDeleteStaff = async () => {
    if (!userToDelete) return;
    if (isProtectedUser(userToDelete)) {
      toast.error(
        userToDelete.isMasterAccount
          ? 'Built-in Master account cannot be deleted.'
          : 'Primary Administrator account cannot be deleted.'
      );
      setUserToDelete(null);
      return;
    }

    setActionInProgressId(userToDelete.id);
    try {
      const res = await fetch(`/api/users/${userToDelete.id}`, {
        method: 'DELETE',
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete user');

      setStaffUsers((prev) => prev.filter((u) => u.id !== userToDelete.id));
      toast.success(`Staff account for ${userToDelete.name} was removed.`);
      setUserToDelete(null);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setActionInProgressId(null);
    }
  };

  // Add New Staff / User Account
  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();

    const validation = validateUserOnboardingInput(newStaff);
    if (!validation.ok) {
      toast.error(validation.error);
      return;
    }

    setIsSubmittingStaff(true);

    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validation.data),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create staff account');

      toast.success(`Account for ${data.user.name} (${data.user.role}) created successfully!`);
      setIsAddModalOpen(false);
      setNewStaff({
        name: '',
        businessName: '',
        phone: '',
        email: '',
        address: '',
        stateCode: '24',
        role: 'CASHIER',
        password: '',
        gstin: '',
        upiId: '',
      });
      fetchStaffUsers();
      onProfileUpdated();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSubmittingStaff(false);
    }
  };

  const isProtectedUser = (user: any) => {
    return (
      Boolean(user.isMasterAccount) ||
      user.id === currentUser?.id ||
      isAdminOrOwnerRole(user.role)
    );
  };

  const filteredStaff = staffUsers.filter((u) => {
    const matchesSearch =
      u.name.toLowerCase().includes(staffSearch.toLowerCase()) ||
      u.email.toLowerCase().includes(staffSearch.toLowerCase()) ||
      (u.phone && u.phone.includes(staffSearch));

    if (staffRoleFilter === 'ALL') return matchesSearch;
    if (staffRoleFilter === 'CASHIER') return matchesSearch && isCashierRole(u.role);
    if (staffRoleFilter === 'ADMIN') return matchesSearch && isAdminOrOwnerRole(u.role);
    return matchesSearch;
  });

  const totalStaffCount = staffUsers.length;
  const activeCashiersCount = staffUsers.filter((u) => isCashierRole(u.role) && !u.isBlocked).length;
  const adminCount = staffUsers.filter((u) => isAdminOrOwnerRole(u.role) && !u.isBlocked).length;
  const blockedCount = staffUsers.filter((u) => u.isBlocked).length;

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#FAF8F5] text-[#222222]">
      {/* Header */}
      <div className="p-4 bg-[#FFFFFF] border-b border-[#E5DFD7] flex items-center justify-between shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        <div>
          <h2 className="text-base font-bold text-[#222222] flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#A66A35]" />
            <span>{t('settingsTitle')}</span>
          </h2>
          <p className="text-xs text-[#5C5852]">
            Configure business identity, Cashier & staff access, GST slabs, dynamic UPI QR & security
          </p>
        </div>
      </div>

      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Settings Navigation Tabs: Horizontal Scroll Strip on Mobile, Vertical Rail on Desktop */}
        <div className="w-full md:w-60 bg-[#FAF8F5] border-b md:border-b-0 md:border-r border-[#E5DFD7] p-2 md:p-2.5 flex md:flex-col overflow-x-auto md:overflow-x-visible no-scrollbar space-x-1 md:space-x-0 md:space-y-1 text-xs shrink-0 select-none">
          {/* 1. Business Profile */}
          <button
            type="button"
            onClick={() => setActiveTab('business')}
            className={`flex items-center gap-2 md:gap-2.5 px-3 py-2 md:py-2.5 rounded-lg md:rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 md:w-full ${activeTab === 'business'
              ? 'bg-[#F5ECE2] text-[#805025] font-bold border-b-2 md:border-b-0 md:border-l-4 border-[#A66A35] shadow-2xs'
              : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222] font-medium'
              }`}
          >
            <Building2 className="w-4 h-4 text-[#A66A35] shrink-0" />
            <span>{t('tabBusinessProfile')}</span>
          </button>

          {/* 2. My Account */}
          <button
            type="button"
            onClick={() => setActiveTab('adminProfile')}
            className={`flex items-center gap-2 md:gap-2.5 px-3 py-2 md:py-2.5 rounded-lg md:rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 md:w-full ${activeTab === 'adminProfile'
              ? 'bg-[#F5ECE2] text-[#805025] font-bold border-b-2 md:border-b-0 md:border-l-4 border-[#A66A35] shadow-2xs'
              : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222] font-medium'
              }`}
          >
            <UserCog className="w-4 h-4 text-[#A66A35] shrink-0" />
            <span>{t('tabMyAccount')}</span>
          </button>

          {/* 3. Users & Roles */}
          <button
            type="button"
            onClick={() => setActiveTab('staff')}
            className={`flex items-center gap-2 md:gap-2.5 px-3 py-2 md:py-2.5 rounded-lg md:rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 md:w-full ${activeTab === 'staff'
              ? 'bg-[#F5ECE2] text-[#805025] font-bold border-b-2 md:border-b-0 md:border-l-4 border-[#A66A35] shadow-2xs'
              : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222] font-medium'
              }`}
          >
            <Users className="w-4 h-4 text-[#A66A35] shrink-0" />
            <div className="flex items-center justify-between gap-1.5 flex-1">
              <span>{t('tabUsersRoles')}</span>
              {blockedCount > 0 && (
                <span className="text-[10px] bg-[#FEE2E2] text-[#B91C1C] px-1.5 py-0.5 rounded-full font-bold">
                  {blockedCount}
                </span>
              )}
            </div>
          </button>

          {/* 4. Tax & Unit Settings */}
          <button
            type="button"
            onClick={() => setActiveTab('masters')}
            className={`flex items-center gap-2 md:gap-2.5 px-3 py-2 md:py-2.5 rounded-lg md:rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 md:w-full ${activeTab === 'masters'
              ? 'bg-[#F5ECE2] text-[#805025] font-bold border-b-2 md:border-b-0 md:border-l-4 border-[#A66A35] shadow-2xs'
              : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222] font-medium'
              }`}
          >
            <Database className="w-4 h-4 text-[#A66A35] shrink-0" />
            <span>{t('tabTaxUnits')}</span>
          </button>

          {/* 5. UPI & Payment Settings */}
          <button
            type="button"
            onClick={() => setActiveTab('upi')}
            className={`flex items-center gap-2 md:gap-2.5 px-3 py-2 md:py-2.5 rounded-lg md:rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 md:w-full ${activeTab === 'upi'
              ? 'bg-[#F5ECE2] text-[#805025] font-bold border-b-2 md:border-b-0 md:border-l-4 border-[#A66A35] shadow-2xs'
              : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222] font-medium'
              }`}
          >
            <QrCode className="w-4 h-4 text-[#A66A35] shrink-0" />
            <span>{t('tabUpiPayment')}</span>
          </button>

          {/* 6. Bank Accounts */}
          <button
            type="button"
            onClick={() => setActiveTab('bank')}
            className={`flex items-center gap-2 md:gap-2.5 px-3 py-2 md:py-2.5 rounded-lg md:rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 md:w-full ${activeTab === 'bank'
              ? 'bg-[#F5ECE2] text-[#805025] font-bold border-b-2 md:border-b-0 md:border-l-4 border-[#A66A35] shadow-2xs'
              : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222] font-medium'
              }`}
          >
            <Landmark className="w-4 h-4 text-[#A66A35] shrink-0" />
            <span>{t('tabBankAccounts')}</span>
          </button>

          {/* 7. WhatsApp Settings */}
          <button
            type="button"
            onClick={() => setActiveTab('whatsapp')}
            className={`flex items-center gap-2 md:gap-2.5 px-3 py-2 md:py-2.5 rounded-lg md:rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 md:w-full ${activeTab === 'whatsapp'
              ? 'bg-[#F5ECE2] text-[#805025] font-bold border-b-2 md:border-b-0 md:border-l-4 border-[#A66A35] shadow-2xs'
              : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222] font-medium'
              }`}
          >
            <MessageSquare className="w-4 h-4 text-[#A66A35] shrink-0" />
            <span>{t('tabWhatsapp')}</span>
          </button>

          {/* 8. Security & Permissions */}
          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`flex items-center gap-2 md:gap-2.5 px-3 py-2 md:py-2.5 rounded-lg md:rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 md:w-full ${activeTab === 'security'
              ? 'bg-[#F5ECE2] text-[#805025] font-bold border-b-2 md:border-b-0 md:border-l-4 border-[#A66A35] shadow-2xs'
              : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222] font-medium'
              }`}
          >
            <ShieldCheck className="w-4 h-4 text-[#A66A35] shrink-0" />
            <span>{t('tabSecurity')}</span>
          </button>

          {/* 9. Backup & Restore */}
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`flex items-center gap-2 md:gap-2.5 px-3 py-2 md:py-2.5 rounded-lg md:rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 md:w-full ${activeTab === 'backup'
              ? 'bg-[#F5ECE2] text-[#805025] font-bold border-b-2 md:border-b-0 md:border-l-4 border-[#A66A35] shadow-2xs'
              : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222] font-medium'
              }`}
          >
            <Download className="w-4 h-4 text-[#A66A35] shrink-0" />
            <span>{t('tabBackupRestore')}</span>
          </button>

          {/* 10. Recycle Bin */}
          <button
            type="button"
            onClick={() => setActiveTab('recycleBin')}
            className={`flex items-center gap-2 md:gap-2.5 px-3 py-2 md:py-2.5 rounded-lg md:rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 md:w-full ${activeTab === 'recycleBin'
              ? 'bg-[#F5ECE2] text-[#805025] font-bold border-b-2 md:border-b-0 md:border-l-4 border-[#A66A35] shadow-2xs'
              : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222] font-medium'
              }`}
          >
            <Trash2 className="w-4 h-4 text-[#A66A35] shrink-0" />
            <div className="flex items-center justify-between gap-1.5 flex-1">
              <span>{t('tabRecycleBin')}</span>
              {recycleBinItems.length > 0 && (
                <span className="text-[10px] bg-[#F5ECE2] text-[#805025] px-1.5 py-0.5 rounded-full font-bold border border-[#E5DFD7]">
                  {recycleBinItems.length}
                </span>
              )}
            </div>
          </button>

          {/* 11. About & Support */}
          <button
            type="button"
            onClick={() => setActiveTab('about')}
            className={`flex items-center gap-2 md:gap-2.5 px-3 py-2 md:py-2.5 rounded-lg md:rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 md:w-full ${activeTab === 'about'
              ? 'bg-[#F5ECE2] text-[#805025] font-bold border-b-2 md:border-b-0 md:border-l-4 border-[#A66A35] shadow-2xs'
              : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222] font-medium'
              }`}
          >
            <HelpCircle className="w-4 h-4 text-[#A66A35] shrink-0" />
            <span>About & Support</span>
          </button>
        </div>

        {/* Tab Content Area */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-[#FAF8F5]">
          {activeTab === 'adminProfile' ? (
            <AdminProfileSection onProfileUpdated={onProfileUpdated} />
          ) : activeTab === 'masters' ? (
            <MasterDataSection />
          ) : activeTab === 'staff' ? (
            /* Staff & User Access Management Panel */
            <div className="max-w-5xl space-y-5">
              {/* Top Banner & Action */}
              <div className="bg-[#FFFFFF] p-5 rounded-xl border border-[#E5DFD7] shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-[#222222] flex items-center gap-2">
                    <Users className="w-5 h-5 text-[#A66A35]" />
                    <span>Staff & User Access Control</span>
                  </h3>
                  <p className="text-xs text-[#5C5852] mt-0.5">
                    Manage POS Cashier counters and Administrator accounts. Block or remove credentials instantly with 1-click.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddStaffModal}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs rounded-lg shadow-2xs transition-all cursor-pointer active:scale-98 self-start sm:self-auto"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Add Staff Member</span>
                </button>
              </div>

              {/* KPI Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-[#FFFFFF] p-3.5 rounded-lg border border-[#E5DFD7] shadow-2xs">
                  <div className="text-[11px] font-semibold text-[#5C5852]">Total Staff</div>
                  <div className="text-xl font-bold text-[#222222] mt-1 font-mono">{totalStaffCount}</div>
                </div>
                <div className="bg-[#FFFFFF] p-3.5 rounded-lg border border-[#E5DFD7] shadow-2xs">
                  <div className="text-[11px] font-semibold text-[#1E6F50]">Active Cashiers</div>
                  <div className="text-xl font-bold text-[#1E6F50] mt-1 font-mono">{activeCashiersCount}</div>
                </div>
                <div className="bg-[#FFFFFF] p-3.5 rounded-lg border border-[#E5DFD7] shadow-2xs">
                  <div className="text-[11px] font-semibold text-[#A66A35]">Administrators</div>
                  <div className="text-xl font-bold text-[#A66A35] mt-1 font-mono">{adminCount}</div>
                </div>
                <div className="bg-[#FFFFFF] p-3.5 rounded-lg border border-[#E5DFD7] shadow-2xs">
                  <div className="text-[11px] font-semibold text-[#B91C1C]">Blocked Accounts</div>
                  <div className="text-xl font-bold text-[#B91C1C] mt-1 font-mono">{blockedCount}</div>
                </div>
              </div>

              {/* Filter and Search Bar */}
              <div className="bg-[#FFFFFF] p-3 rounded-lg border border-[#E5DFD7] shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-[#8A8278] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={staffSearch}
                    onChange={(e) => setStaffSearch(e.target.value)}
                    placeholder="Search staff by name, email, or phone..."
                    className="w-full pl-9 pr-3 py-1.5 rounded-md border border-[#D4CCC0] bg-[#FAF8F5] text-[#222222] focus:outline-hidden focus:border-[#A66A35]"
                  />
                </div>

                <div className="flex items-center gap-1.5 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setStaffRoleFilter('ALL')}
                    className={`px-3 py-1.5 rounded-md font-medium transition-all cursor-pointer ${staffRoleFilter === 'ALL'
                      ? 'bg-[#A66A35] text-white font-bold shadow-2xs'
                      : 'bg-[#FAF8F5] text-[#5C5852] hover:text-[#222222] border border-[#E5DFD7]'
                      }`}
                  >
                    All Accounts
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffRoleFilter('CASHIER')}
                    className={`px-3 py-1.5 rounded-md font-medium transition-all cursor-pointer ${staffRoleFilter === 'CASHIER'
                      ? 'bg-[#A66A35] text-white font-bold shadow-2xs'
                      : 'bg-[#FAF8F5] text-[#5C5852] hover:text-[#222222] border border-[#E5DFD7]'
                      }`}
                  >
                    Cashiers (POS)
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffRoleFilter('ADMIN')}
                    className={`px-3 py-1.5 rounded-md font-medium transition-all cursor-pointer ${staffRoleFilter === 'ADMIN'
                      ? 'bg-[#A66A35] text-white font-bold shadow-2xs'
                      : 'bg-[#FAF8F5] text-[#5C5852] hover:text-[#222222] border border-[#E5DFD7]'
                      }`}
                  >
                    Administrators
                  </button>
                </div>
              </div>

              {/* Staff Accounts Table */}
              <div className="bg-[#FFFFFF] rounded-xl border border-[#E5DFD7] shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-[#222222]">
                    <thead className="bg-[#FAF8F5] border-b border-[#E5DFD7] text-[#5C5852] uppercase font-bold text-[10px] tracking-wider">
                      <tr>
                        <th className="py-3 px-4">User</th>
                        <th className="py-3 px-4">Role</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Contact</th>
                        <th className="py-3 px-4">Joined Date</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5DFD7]">
                      {loadingStaff ? (
                        <tr>
                          <td colSpan={6} className="p-0">
                            <AppLoader size="lg" label="Loading staff accounts..." />
                          </td>
                        </tr>
                      ) : filteredStaff.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-[#5C5852]">
                            No staff members found matching criteria.
                          </td>
                        </tr>
                      ) : (
                        filteredStaff.map((u) => {
                          const isProtected = isProtectedUser(u);
                          const isActing = actionInProgressId === u.id;

                          return (
                            <tr
                              key={u.id}
                              className={`hover:bg-[#FAF8F5] transition-colors ${u.isBlocked ? 'bg-[#FFFBFB]' : ''
                                }`}
                            >
                              {/* User Info */}
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-3">
                                  <div
                                    className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs uppercase border ${isAdminOrOwnerRole(u.role)
                                      ? 'bg-[#F5ECE2] text-[#A66A35] border-[#D4CCC0]'
                                      : 'bg-[#F2EEE8] text-[#5C5852] border-[#E5DFD7]'
                                      }`}
                                  >
                                    {u.name.charAt(0)}
                                  </div>
                                  <div>
                                    <div className="font-bold text-[#222222] flex items-center gap-1.5">
                                      <span>{u.name}</span>
                                      {isProtected && (
                                        <span className="text-[9px] bg-[#FAF8F5] border border-[#D4CCC0] text-[#A66A35] px-1.5 py-0.2 rounded font-semibold">
                                          Protected
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-[#5C5852] font-mono">{u.email}</div>
                                  </div>
                                </div>
                              </td>

                              {/* Role */}
                              <td className="py-3 px-4">
                                {isAdminOrOwnerRole(u.role) ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#F5ECE2] text-[#805025] border border-[#E5DFD7]">
                                    <Shield className="w-3 h-3 text-[#A66A35]" />
                                    <span>{normalizeRoleLower(u.role) === 'owner' ? 'Shop Owner' : 'Administrator'}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#F2EEE8] text-[#5C5852] border border-[#E5DFD7]">
                                    <Receipt className="w-3 h-3 text-[#8A8278]" />
                                    <span>Cashier (POS)</span>
                                  </span>
                                )}
                              </td>

                              {/* Status */}
                              <td className="py-3 px-4">
                                {u.isBlocked ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF2F2] text-[#B91C1C] border border-[#FCA5A5]">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626]"></span>
                                    <span>Blocked</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#ECFDF5] text-[#1E6F50] border border-[#A7F3D0]">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]"></span>
                                    <span>Active</span>
                                  </span>
                                )}
                              </td>

                              {/* Contact */}
                              <td className="py-3 px-4 text-[#5C5852] text-[11px]">
                                {u.phone || '—'}
                              </td>

                              {/* Joined Date */}
                              <td className="py-3 px-4 text-[#5C5852] text-[11px] font-mono">
                                {new Date(u.createdAt).toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </td>

                              {/* Actions */}
                              <td className="py-3 px-4 text-right">
                                {isProtected ? (
                                  <span className="text-[11px] text-[#8A8278] italic">
                                    {u.email?.toLowerCase() === 'yantrashritechnologies@gmail.com'
                                      ? 'System Master'
                                      : 'Primary Admin'}
                                  </span>
                                ) : (
                                  <div className="inline-flex items-center gap-1.5">
                                    {/* 1-Click Block / Unblock Toggle */}
                                    <button
                                      type="button"
                                      disabled={isActing}
                                      onClick={() => handleToggleBlock(u)}
                                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold border transition-all cursor-pointer ${u.isBlocked
                                        ? 'bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#1E6F50] border-[#A7F3D0]'
                                        : 'bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]'
                                        } disabled:opacity-50`}
                                      title={u.isBlocked ? 'Unblock user' : 'Block user from POS & login'}
                                    >
                                      {isActing ? (
                                        <AppLoader size="sm" />
                                      ) : u.isBlocked ? (
                                        <>
                                          <Unlock className="w-3 h-3" />
                                          <span>Unblock</span>
                                        </>
                                      ) : (
                                        <>
                                          <Ban className="w-3 h-3" />
                                          <span>Block</span>
                                        </>
                                      )}
                                    </button>

                                    {/* 1-Click Remove User */}
                                    <button
                                      type="button"
                                      disabled={isActing}
                                      onClick={() => setUserToDelete(u)}
                                      className="p-1 rounded-md text-[#8A8278] hover:text-[#B91C1C] hover:bg-[#FEF2F2] border border-transparent hover:border-[#FECACA] transition-all cursor-pointer disabled:opacity-50"
                                      title="Remove staff account"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : activeTab === 'recycleBin' ? (
            <RecycleBinSection
              onItemRestored={() => {
                fetchRecycleBin();
                if (onProfileUpdated) onProfileUpdated();
              }}
            />
          ) : activeTab === 'about' ? (
            <div className="max-w-3xl space-y-6">
              <div className="bg-[#FFFFFF] p-6 rounded-xl border border-[#E5DFD7] shadow-xs space-y-6">
                <div className="flex items-center gap-4 border-b border-[#E5DFD7] pb-5">
                  <div className="w-16 h-16 rounded-xl bg-[#FAF8F5] border border-[#E5DFD7] flex items-center justify-center p-2.5 shadow-2xs">
                    <img src="/brand/yantrashri-symbol-transparent.png" alt="Yantrashri Logo" className="object-contain w-full h-full" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-[#222222]">Yantrashri Smart GST Billing Pro</h2>
                    <p className="text-xs text-[#A66A35] font-semibold tracking-wide uppercase mt-0.5">Version 2.0.0 Pro • Enterprise POS & ERP</p>
                    <p className="text-xs text-[#5C5852] mt-1">High-performance Indian retail, wholesale & distribution billing engine.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-lg bg-[#FAF8F5] border border-[#E5DFD7] flex flex-col justify-between">
                    <div>
                      <div className="text-xs font-bold text-[#222222] flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-[#A66A35]" />
                        <span>Developed by</span>
                      </div>
                      <p className="text-sm font-bold text-[#805025] mt-1.5">Yantrashri Technologies</p>
                      <p className="text-xs text-[#5C5852] mt-1">Ideas Into Impact. Engineering scalable SaaS & desktop business software.</p>
                    </div>
                    <div className="mt-4">
                      <a
                        href="https://yantrashri.vercel.app/"
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          if (typeof window !== 'undefined' && (window as any).electron?.openExternal) {
                            e.preventDefault();
                            (window as any).electron.openExternal('https://yantrashri.vercel.app/');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs transition-all shadow-xs cursor-pointer"
                      >
                        <span>Visit Website</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>

                  <div className="p-4 rounded-lg bg-[#FAF8F5] border border-[#E5DFD7] flex flex-col justify-between">
                    <div>
                      <div className="text-xs font-bold text-[#222222] flex items-center gap-1.5">
                        <HelpCircle className="w-4 h-4 text-[#A66A35]" />
                        <span>Technical Support & Help</span>
                      </div>
                      <p className="text-sm font-bold text-[#805025] mt-1.5">Direct Developer Assistance</p>
                      <p className="text-xs text-[#5C5852] mt-1">Report issues, request custom features, or get dedicated integration support.</p>
                    </div>
                    <div className="mt-4">
                      <a
                        href="https://yantrashri.vercel.app/contact"
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          if (typeof window !== 'undefined' && (window as any).electron?.openExternal) {
                            e.preventDefault();
                            (window as any).electron.openExternal('https://yantrashri.vercel.app/contact');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFFFFF] hover:bg-[#F5ECE2] text-[#805025] font-bold text-xs border border-[#A66A35] transition-all shadow-xs cursor-pointer"
                      >
                        <span>Contact Support</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Existing Settings Tabs Form */
            <form onSubmit={handleSaveProfile} className="max-w-2xl space-y-6 text-xs">
              {activeTab === 'business' && (
                <div className="space-y-4 bg-[#FFFFFF] p-6 rounded-lg border border-[#E5DFD7] shadow-2xs">
                  <h3 className="text-sm font-bold text-[#222222] border-b border-[#E5DFD7] pb-2">
                    Business Entity & Tax Configuration
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-[#222222] mb-1">Company / Shop Legal Name *</label>
                      <input
                        type="text"
                        required
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 font-bold text-[#222222]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-[#222222] mb-1">Trade Name / Brand</label>
                      <input
                        type="text"
                        value={formData.tradeName}
                        onChange={(e) => setFormData({ ...formData, tradeName: e.target.value })}
                        className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 text-[#222222]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-[#222222] mb-1">15-Digit GSTIN *</label>
                      <input
                        type="text"
                        required
                        maxLength={15}
                        value={formData.gstin}
                        onChange={(e) => setFormData({ ...formData, gstin: e.target.value.toUpperCase() })}
                        className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 font-mono font-bold uppercase text-[#222222]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-[#222222] mb-1">State & POS Jurisdiction *</label>
                      <select
                        value={formData.stateCode}
                        onChange={(e) => {
                          const code = e.target.value;
                          setFormData({
                            ...formData,
                            stateCode: code,
                            stateName: INDIAN_STATES[code] || formData.stateName,
                          });
                        }}
                        className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 text-[#222222]"
                      >
                        {Object.entries(INDIAN_STATES).map(([code, name]) => (
                          <option key={code} value={code}>
                            [{code}] {name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-[#222222] mb-1">PAN Card Number</label>
                      <input
                        type="text"
                        maxLength={10}
                        value={formData.pan}
                        onChange={(e) => setFormData({ ...formData, pan: e.target.value.toUpperCase() })}
                        className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 font-mono uppercase text-[#222222]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-[#222222] mb-1">Billing Address</label>
                      <input
                        type="text"
                        value={formData.address}
                        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                        className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 text-[#222222]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-[#222222] mb-1">City</label>
                      <input
                        type="text"
                        value={formData.city}
                        onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                        className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 text-[#222222]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-[#222222] mb-1">Pincode</label>
                      <input
                        type="text"
                        maxLength={6}
                        value={formData.pincode}
                        onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                        className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 text-[#222222]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-[#222222] mb-1">Contact Phone</label>
                      <input
                        type="text"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 text-[#222222]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-[#222222] mb-1">Official Email</label>
                      <input
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 text-[#222222]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="mt-4 px-6 py-2.5 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-md shadow-2xs transition-all active:scale-98 disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
                  >
                    {loading && <AppLoader size="sm" onDark />}
                    <span>{loading ? t('loading') : t('save')}</span>
                  </button>
                </div>
              )}

              {activeTab === 'upi' && (
                <div className="space-y-4 bg-[#FFFFFF] p-6 rounded-lg border border-[#E5DFD7] shadow-2xs">
                  <h3 className="text-sm font-bold text-[#222222] border-b border-[#E5DFD7] pb-2">
                    UPI & Payment Settings
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block font-semibold text-[#222222] mb-1">Primary Shop UPI ID *</label>
                      <input
                        type="text"
                        value={formData.upiId}
                        onChange={(e) => setFormData({ ...formData, upiId: e.target.value })}
                        placeholder="e.g. yourstore@okbank"
                        className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 font-mono text-[#222222]"
                      />
                      <p className="text-[#5C5852] text-[11px] mt-1">Direct bank settlements to your shop account</p>
                    </div>

                    <div>
                      <label className="block font-semibold text-[#222222] mb-1">UPI Payee Display Name</label>
                      <input
                        type="text"
                        value={formData.upiPayeeName}
                        onChange={(e) => setFormData({ ...formData, upiPayeeName: e.target.value })}
                        placeholder="Registered payee or business name"
                        className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 text-[#222222]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="mt-4 px-6 py-2.5 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-md shadow-2xs transition-all active:scale-98 disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
                  >
                    {loading && <AppLoader size="sm" onDark />}
                    <span>{loading ? t('loading') : t('save')}</span>
                  </button>
                </div>
              )}

              {activeTab === 'bank' && (
                <div className="space-y-4 bg-[#FFFFFF] p-6 rounded-lg border border-[#E5DFD7] shadow-2xs">
                  <h3 className="text-sm font-bold text-[#222222] border-b border-[#E5DFD7] pb-2">
                    Bank Account Details for Tax Invoices
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block font-semibold text-[#222222] mb-1">Bank Name</label>
                      <input
                        type="text"
                        value={formData.bankName}
                        onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                        className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 text-[#222222]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-[#222222] mb-1">Account Number</label>
                      <input
                        type="text"
                        value={formData.bankAccountNo}
                        onChange={(e) => setFormData({ ...formData, bankAccountNo: e.target.value })}
                        className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 font-mono text-[#222222]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-[#222222] mb-1">IFSC Code</label>
                      <input
                        type="text"
                        value={formData.bankIfsc}
                        onChange={(e) => setFormData({ ...formData, bankIfsc: e.target.value.toUpperCase() })}
                        className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 font-mono uppercase text-[#222222]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-[#222222] mb-1">Branch Name</label>
                      <input
                        type="text"
                        value={formData.bankBranch}
                        onChange={(e) => setFormData({ ...formData, bankBranch: e.target.value })}
                        className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 text-[#222222]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="mt-4 px-6 py-2.5 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-md shadow-2xs transition-all active:scale-98 disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
                  >
                    {loading && <AppLoader size="sm" onDark />}
                    <span>{loading ? t('loading') : t('save')}</span>
                  </button>
                </div>
              )}

              {activeTab === 'whatsapp' && (
                <div className="space-y-4 bg-[#FFFFFF] p-6 rounded-lg border border-[#E5DFD7] shadow-2xs">
                  <h3 className="text-sm font-bold text-[#222222] border-b border-[#E5DFD7] pb-2">
                    WhatsApp Settings
                  </h3>

                  <div className="p-4 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#1E6F50] space-y-2">
                    <div className="font-bold text-[#1E6F50]">
                      1-Click WhatsApp Invoice Dispatch (Active by default)
                    </div>
                    <p className="text-xs text-[#065F46] leading-relaxed">
                      Instant direct delivery. When you finalize a bill, clicking &quot;WhatsApp Bill&quot; opens WhatsApp Desktop or Web pre-filled with the itemized bill summary, total amount, and your UPI payment link.
                    </p>
                  </div>

                  <div className="p-4 rounded-lg bg-[#FAF8F5] border border-[#E5DFD7] space-y-2">
                    <div className="font-bold text-[#222222]">
                      Mode B: Direct Personal Number QR Bridge
                    </div>
                    <p className="text-xs text-[#5C5852] leading-relaxed">
                      See <code className="font-mono bg-[#F2EEE8] px-1 py-0.5 rounded border border-[#E5DFD7]">setup.txt</code> in project root for instructions on pairing your personal WhatsApp to send invoices in the background without popups.
                    </p>
                  </div>
                </div>
              )}

              {activeTab === 'security' && (
                <div className="space-y-6 bg-[#FFFFFF] p-6 rounded-lg border border-[#E5DFD7] shadow-2xs">
                  <h3 className="text-sm font-bold text-[#222222] border-b border-[#E5DFD7] pb-2">
                    Terminal Security & Permissions
                  </h3>

                  <div className="">
                    {/* Cashier Invoice Edit Permission Toggle */}
                    <div className="flex items-center justify-between mb-3 p-3 rounded-lg bg-[#FAF8F5] border border-[#E5DFD7]">
                      <div>
                        <label className="block font-semibold text-[#222222] text-xs">
                          Allow Cashier to Edit Invoices:
                        </label>
                        <p className="text-[#5C5852] text-[11px] mt-0.5">
                          When disabled, cashiers cannot edit any invoices. When enabled, cashiers can edit customer details within the time window below.
                        </p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.allowCashierInvoiceEdit}
                          onChange={(e) => setFormData({ ...formData, allowCashierInvoiceEdit: e.target.checked })}
                          className="w-4 h-4 accent-[#A66A35] cursor-pointer"
                        />
                      </label>
                    </div>

                    <label className="block font-semibold text-[#222222] mb-1">
                      Cashier Invoice Edit Window (Minutes) [Max 10m]:
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={10}
                        disabled={!formData.allowCashierInvoiceEdit}
                        value={formData.invoiceEditWindowMinutes}
                        onChange={(e) => {
                          const val = Math.min(10, Math.max(0, Number(e.target.value) || 0));
                          setFormData({ ...formData, invoiceEditWindowMinutes: val });
                        }}
                        className={`w-32 border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 font-mono font-bold text-[#222222] ${!formData.allowCashierInvoiceEdit ? 'opacity-50 cursor-not-allowed' : ''
                          }`}
                      />
                      <span className="text-xs font-semibold text-[#A66A35] bg-[#F5ECE2] px-2.5 py-1 rounded border border-[#E5DFD7]">
                        Max 10 Minutes Allowed
                      </span>
                    </div>
                    <p className="text-[#5C5852] text-[11px] mt-1">
                      Owner/Admin can edit bills at any time. When permission is active, cashiers can only edit within this window (0 to 10 minutes) from invoice creation.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="mt-4 px-6 py-2.5 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-md shadow-2xs transition-all active:scale-98 disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
                  >
                    {loading && <AppLoader size="sm" onDark />}
                    <span>{loading ? t('loading') : t('save')}</span>
                  </button>
                </div>
              )}

              {activeTab === 'backup' && (
                <div className="space-y-6 bg-[#FFFFFF] p-6 rounded-lg border border-[#E5DFD7] shadow-2xs">
                  <h3 className="text-sm font-bold text-[#222222] border-b border-[#E5DFD7] pb-2">
                    Backup & Restore
                  </h3>

                  <div className="space-y-2">
                    <h4 className="font-bold text-[#222222]">1. Download Encrypted Snapshot</h4>
                    <p className="text-[#5C5852] text-xs">
                      Exports your complete database (business profile, products, stock, godowns, masters, invoices, purchases, returns, expenses, customer/supplier Khata ledgers) into a secure encrypted backup file.
                    </p>
                    <button
                      type="button"
                      disabled={downloadingBackup}
                      onClick={handleDownloadBackup}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-md shadow-2xs transition-all active:scale-98 disabled:opacity-50 cursor-pointer"
                    >
                      {downloadingBackup ? <AppLoader size="sm" onDark /> : <Download className="w-4 h-4" />}
                      <span>{downloadingBackup ? 'Preparing Backup...' : 'Download Encrypted Backup'}</span>
                    </button>
                  </div>

                  <div className="space-y-3 pt-4 border-t border-[#E5DFD7]">
                    <h4 className="font-bold text-[#222222]">2. Restore Database from Backup File</h4>
                    <p className="text-[#5C5852] text-xs">
                      Select an encrypted <code className="font-mono bg-[#FAF8F5] px-1 py-0.5 rounded border border-[#E5DFD7]">.enc.json</code> backup file to restore accounting data.
                    </p>
                    <input
                      type="file"
                      accept=".json"
                      onChange={(e) => setRestoreFile(e.target.files?.[0] || null)}
                      className="block text-xs text-[#222222] border border-[#D4CCC0] rounded-md p-2 cursor-pointer hover:bg-gray-200"
                    />
                    {restoreFile && (
                      <button
                        type="button"
                        disabled={restoring}
                        onClick={handleRestoreBackup}
                        className="px-5 py-2 bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 text-white font-bold rounded-md shadow-2xs transition-all inline-flex items-center gap-2 cursor-pointer"
                      >
                        {restoring && <AppLoader size="sm" onDark />}
                        <span>{restoring ? 'Restoring Database...' : 'Confirm Restore Database'}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </form>
          )}
        </div>
      </div>

      {/* Add Staff Member / User Onboarding Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#222222]/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-xl border border-[#E5DFD7] shadow-xl animate-in fade-in zoom-in-95 duration-150 my-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5DFD7] bg-[#FAF8F5] sticky top-0 z-10">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#A66A35]" />
                <h3 className="font-bold text-sm text-[#222222]">Create Staff / User Account</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-[#8A8278] hover:text-[#222222] p-1 rounded-md transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleCreateStaff} className="p-6 space-y-3.5 text-xs">
              {/* Role Selection */}
              <div>
                <label className="block font-semibold text-[#222222] mb-1.5">Select Role *</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewStaff({ ...newStaff, role: 'CASHIER' })}
                    className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${newStaff.role === 'CASHIER'
                      ? 'border-[#A66A35] bg-[#F5ECE2] shadow-2xs'
                      : 'border-[#E5DFD7] bg-[#FAF8F5] hover:bg-[#F2EEE8]'
                      }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold text-[#805025]">
                      <Receipt className="w-3.5 h-3.5" />
                      <span>Cashier (POS)</span>
                    </div>
                    <p className="text-[10px] text-[#5C5852] mt-1 leading-snug">
                      Bill generation, inventory lookup, cash/UPI counter POS terminal.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewStaff({ ...newStaff, role: 'ADMIN' })}
                    className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${newStaff.role === 'ADMIN'
                      ? 'border-[#A66A35] bg-[#F5ECE2] shadow-2xs'
                      : 'border-[#E5DFD7] bg-[#FAF8F5] hover:bg-[#F2EEE8]'
                      }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold text-[#805025]">
                      <Shield className="w-3.5 h-3.5 text-[#A66A35]" />
                      <span>Administrator</span>
                    </div>
                    <p className="text-[10px] text-[#5C5852] mt-1 leading-snug">
                      Full access to inventory, reports, staff management, and billing.
                    </p>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* 1. Full Name / Owner Name */}
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Full Name / Owner Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="Enter full name"
                    value={newStaff.name}
                    onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })}
                    className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 text-[#222222] focus:outline-hidden focus:border-[#A66A35]"
                  />
                </div>

                {/* 2. Business / Shop Name */}
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Business / Shop Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="Registered business name"
                    value={newStaff.businessName}
                    onChange={(e) => setNewStaff({ ...newStaff, businessName: e.target.value })}
                    className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 text-[#222222] focus:outline-hidden focus:border-[#A66A35]"
                  />
                </div>

                {/* 3. Mobile Number */}
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Mobile Number (10-digit) *</label>
                  <input
                    type="tel"
                    required
                    maxLength={13}
                    placeholder="10-digit mobile number"
                    value={newStaff.phone}
                    onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value })}
                    className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 font-mono text-[#222222] focus:outline-hidden focus:border-[#A66A35]"
                  />
                </div>

                {/* 4. Email Address */}
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    placeholder="user@business.com"
                    value={newStaff.email}
                    onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
                    className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 text-[#222222] focus:outline-hidden focus:border-[#A66A35]"
                  />
                </div>

                {/* 5. Business Address & State */}
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#222222] mb-1">Business Address *</label>
                  <input
                    type="text"
                    required
                    placeholder="Shop / office address & city"
                    value={newStaff.address}
                    onChange={(e) => setNewStaff({ ...newStaff, address: e.target.value })}
                    className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 text-[#222222] focus:outline-hidden focus:border-[#A66A35]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">State *</label>
                  <select
                    required
                    value={newStaff.stateCode}
                    onChange={(e) => setNewStaff({ ...newStaff, stateCode: e.target.value })}
                    className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 text-[#222222] focus:outline-hidden focus:border-[#A66A35]"
                  >
                    {Object.entries(INDIAN_STATES).map(([code, name]) => (
                      <option key={code} value={code}>
                        [{code}] {name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 6. Password / Login PIN */}
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Password / Login PIN *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Minimum 6 characters"
                    value={newStaff.password}
                    onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
                    className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 text-[#222222] focus:outline-hidden focus:border-[#A66A35]"
                  />
                </div>

                {/* 7. Optional GSTIN & UPI ID */}
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">GSTIN (Optional)</label>
                  <input
                    type="text"
                    maxLength={15}
                    placeholder="15-character GSTIN"
                    value={newStaff.gstin}
                    onChange={(e) => setNewStaff({ ...newStaff, gstin: e.target.value.toUpperCase() })}
                    className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 font-mono uppercase text-[#222222] focus:outline-hidden focus:border-[#A66A35]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">UPI ID (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. business@bank"
                    value={newStaff.upiId}
                    onChange={(e) => setNewStaff({ ...newStaff, upiId: e.target.value })}
                    className="w-full border border-[#D4CCC0] bg-[#FFFFFF] rounded-md p-2 font-mono text-[#222222] focus:outline-hidden focus:border-[#A66A35]"
                  />
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E5DFD7]">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 border border-[#D4CCC0] hover:bg-[#F2EEE8] text-[#5C5852] font-semibold rounded-md transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingStaff}
                  className="px-5 py-2 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-md shadow-2xs transition-all disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isSubmittingStaff && <AppLoader size="sm" onDark />}
                  <span>{isSubmittingStaff ? 'Creating Account...' : 'Create Account'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ActionConfirmModal
        isOpen={!!userToDelete}
        onClose={() => setUserToDelete(null)}
        onConfirm={handleDeleteStaff}
        isLoading={actionInProgressId === userToDelete?.id}
        title="Remove Staff Member?"
        subtitle="Deletes staff login and POS access"
        message={
          <>
            Are you sure you want to permanently remove <strong className="text-[#222222]">{userToDelete?.name}</strong> ({userToDelete?.email}) from the system?
          </>
        }
        infoCallout={
          <>
            ℹ️ This staff member will no longer be able to log in to the POS or admin terminal. Existing bills generated by this user will be preserved for financial auditing.
          </>
        }
        confirmLabel={actionInProgressId === userToDelete?.id ? 'Removing...' : 'Confirm Remove'}
        variant="danger"
        iconType="trash"
      />
    </div>
  );
};
