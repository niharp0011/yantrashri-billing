'use client';

import React, { useState, useEffect } from 'react';
import { User, Building2, Mail, Phone, Lock, CheckCircle, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { AppLoader } from '@/components/ui/AppLoader';

interface AdminProfileSectionProps {
  onProfileUpdated?: () => void;
}

export const AdminProfileSection: React.FC<AdminProfileSectionProps> = ({ onProfileUpdated }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [adminName, setAdminName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('ADMIN');

  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [businessName, setBusinessName] = useState('');

  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/profile');
      const data = await res.json();
      if (data.user) {
        setAdminName(data.user.name || '');
        setEmail(data.user.email || '');
        setPhone(data.user.phone || '');
        setRole(data.user.role || 'ADMIN');
      }
      if (data.business) {
        setBusinessName(data.business.name || '');
        setAddress(data.business.address || '');
        setCity(data.business.city || '');
        setPincode(data.business.pincode || '');
      }
    } catch {
      toast.error('Failed to load profile details');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminName.trim()) {
      toast.error('Admin name is required');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/admin/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminName: adminName.trim(),
          address: address.trim(),
          city: city.trim(),
          pincode: pincode.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update profile');

      toast.success('Admin profile & business address saved successfully');
      if (onProfileUpdated) onProfileUpdated();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <AppLoader size="lg" label="Loading administrator profile..." />
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-5">
      {/* Top Banner */}
      <div className="bg-[#FFFFFF] p-5 rounded-xl border border-[#E5DFD7] shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#F5ECE2] text-[#805025] flex items-center justify-center border border-[#E5DFD7]">
            <User className="w-5 h-5 text-[#A66A35]" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#222222]">
              My Account
            </h3>
            <p className="text-xs text-[#5C5852] mt-0.5">
              Manage your administrator name, contact information, and registered business dispatch address.
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {/* Admin Personal Information Card */}
        <div className="bg-[#FFFFFF] p-6 rounded-2xl border border-[#E5DFD7] shadow-2xs space-y-4">
          <h4 className="font-bold text-sm text-[#222222] flex items-center gap-2 border-b border-[#E5DFD7] pb-3">
            <ShieldCheck className="w-4 h-4 text-[#A66A35]" />
            <span>Administrator Identity</span>
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {/* Editable Admin Name */}
            <div>
              <label className="block font-semibold text-[#222222] mb-1">
                Admin Full Name *
              </label>
              <input
                type="text"
                required
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                placeholder="e.g. Bhavin Patel"
                className="w-full border border-[#D4CCC0] rounded-lg p-2.5 bg-[#FFFFFF] text-[#222222] font-semibold focus:border-[#A66A35] focus:outline-hidden"
              />
              <p className="text-[11px] text-[#5C5852] mt-1">
                Displayed in the top navigation bar and audit logs.
              </p>
            </div>

            {/* Role Badge (Read-only) */}
            <div>
              <label className="block font-semibold text-[#222222] mb-1">
                Assigned Authority Role
              </label>
              <div className="p-2.5 rounded-lg bg-[#FAF8F5] border border-[#E5DFD7] text-xs font-mono font-bold text-[#805025] flex items-center justify-between">
                <span>{role}</span>
                <span className="px-2 py-0.5 rounded text-[10px] bg-[#F5ECE2] text-[#805025] uppercase">
                  Full Authority
                </span>
              </div>
            </div>

            {/* LOCKED Email Address */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block font-semibold text-[#222222]">
                  Registered Email Address
                </label>
                <span className="text-[10px] font-bold text-[#805025] bg-[#F5ECE2] px-1.5 py-0.2 rounded border border-[#E5DFD7] flex items-center gap-1">
                  <Lock className="w-2.5 h-2.5 text-[#A66A35]" />
                  <span>Locked</span>
                </span>
              </div>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#8A8278] absolute left-3 top-3" />
                <input
                  type="email"
                  disabled
                  readOnly
                  value={email}
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#E5DFD7] bg-[#F2EEE8] text-[#5C5852] font-mono cursor-not-allowed select-all"
                />
              </div>
              <p className="text-[11px] text-[#8A8278] mt-1">
                Locked for OTP authentication security.
              </p>
            </div>

            {/* LOCKED Mobile Number */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block font-semibold text-[#222222]">
                  Registered Mobile Number
                </label>
                <span className="text-[10px] font-bold text-[#805025] bg-[#F5ECE2] px-1.5 py-0.2 rounded border border-[#E5DFD7] flex items-center gap-1">
                  <Lock className="w-2.5 h-2.5 text-[#A66A35]" />
                  <span>Locked</span>
                </span>
              </div>
              <div className="relative">
                <Phone className="w-4 h-4 text-[#8A8278] absolute left-3 top-3" />
                <input
                  type="text"
                  disabled
                  readOnly
                  value={phone || ''}
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#E5DFD7] bg-[#F2EEE8] text-[#5C5852] font-mono cursor-not-allowed select-all"
                />
              </div>
              <p className="text-[11px] text-[#8A8278] mt-1">
                Locked for SME owner identity verification.
              </p>
            </div>
          </div>
        </div>

        {/* Business Address Card */}
        <div className="bg-[#FFFFFF] p-6 rounded-2xl border border-[#E5DFD7] shadow-2xs space-y-4">
          <h4 className="font-bold text-sm text-[#222222] flex items-center gap-2 border-b border-[#E5DFD7] pb-3">
            <Building2 className="w-4 h-4 text-[#A66A35]" />
            <span>Business / Company Address (Reflects on Bills & Invoices)</span>
          </h4>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-[#222222] mb-1">
                Company / Trade Name
              </label>
              <input
                type="text"
                disabled
                readOnly
                value={businessName}
                className="w-full border border-[#E5DFD7] rounded-lg p-2.5 bg-[#FAF8F5] text-[#222222] font-semibold cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#222222] mb-1">
                Business Street Address *
              </label>
              <textarea
                rows={2}
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Enter business street address"
                className="w-full border border-[#D4CCC0] rounded-lg p-2.5 bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#222222] mb-1">City *</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Enter city"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2.5 bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Pincode *</label>
                <input
                  type="text"
                  required
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="6-digit pincode"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2.5 bg-[#FFFFFF] text-[#222222] font-mono focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Action Button */}
        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#A66A35] hover:bg-[#805025] disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-2xs transition-all cursor-pointer"
          >
            {saving ? <AppLoader size="sm" onDark /> : <CheckCircle className="w-4 h-4" />}
            <span>{saving ? 'Saving...' : 'Save Profile & Address'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
