import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { isAdminOrOwnerRole } from '@/lib/auth/roles';
import { logAudit } from '@/lib/auth/audit';
import { EMAIL_REGEX, GSTIN_REGEX, INDIAN_MOBILE_REGEX, UPI_ID_REGEX, normalizeIndianMobile } from '@/lib/validation/onboarding';
import { INDIAN_STATES } from '@/lib/gst/engine';

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    let profile = await prisma.businessProfile.findFirst();
    if (!profile) {
      profile = await prisma.businessProfile.create({
        data: { id: 'default-profile' },
      });
    }
    return NextResponse.json({ profile });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    if (!isAdminOrOwnerRole(session.role)) {
      return NextResponse.json({ error: 'Permission denied: Only Owners/Admins can edit business settings' }, { status: 403 });
    }

    const body = await request.json();

    // Validate Business Profile fields cleanly when saving Business Settings
    if (body.name !== undefined && String(body.name).trim().length < 2) {
      return NextResponse.json({ error: 'Business / Shop Name is required (minimum 2 characters).' }, { status: 400 });
    }
    if (body.phone !== undefined && String(body.phone).trim() !== '') {
      const normalizedPhone = normalizeIndianMobile(body.phone);
      if (!INDIAN_MOBILE_REGEX.test(normalizedPhone)) {
        return NextResponse.json({ error: 'Contact Phone must be a valid 10-digit Indian mobile number.' }, { status: 400 });
      }
      body.phone = normalizedPhone;
    }
    if (body.email !== undefined && String(body.email).trim() !== '' && !EMAIL_REGEX.test(String(body.email).trim().toLowerCase())) {
      return NextResponse.json({ error: 'Please enter a valid Official Email Address.' }, { status: 400 });
    }
    if (body.gstin !== undefined && String(body.gstin).trim() !== '' && !GSTIN_REGEX.test(String(body.gstin).trim().toUpperCase())) {
      return NextResponse.json({ error: 'Invalid 15-character GSTIN format.' }, { status: 400 });
    }
    if (body.upiId !== undefined && String(body.upiId).trim() !== '' && !UPI_ID_REGEX.test(String(body.upiId).trim())) {
      return NextResponse.json({ error: 'Invalid UPI ID format (expected format like store@bank).' }, { status: 400 });
    }
    if (body.stateCode !== undefined && !INDIAN_STATES[String(body.stateCode).trim()]) {
      return NextResponse.json({ error: 'Please select a valid State & POS Jurisdiction.' }, { status: 400 });
    }

    let profile = await prisma.businessProfile.findFirst();

    if (!profile) {
      profile = await prisma.businessProfile.create({
        data: { id: 'default-profile' },
      });
    }

    const updated = await prisma.businessProfile.update({
      where: { id: profile.id },
      data: {
        name: body.name !== undefined ? body.name : profile.name,
        tradeName: body.tradeName !== undefined ? body.tradeName : profile.tradeName,
        gstin: body.gstin !== undefined ? body.gstin : profile.gstin,
        pan: body.pan !== undefined ? body.pan : profile.pan,
        stateCode: body.stateCode !== undefined ? body.stateCode : profile.stateCode,
        stateName: body.stateName !== undefined ? body.stateName : profile.stateName,
        drugLicense: body.drugLicense !== undefined ? body.drugLicense : profile.drugLicense,
        fssaiLicense: body.fssaiLicense !== undefined ? body.fssaiLicense : profile.fssaiLicense,
        address: body.address !== undefined ? body.address : profile.address,
        city: body.city !== undefined ? body.city : profile.city,
        pincode: body.pincode !== undefined ? body.pincode : profile.pincode,
        phone: body.phone !== undefined ? body.phone : profile.phone,
        email: body.email !== undefined ? body.email : profile.email,
        invoicePrefix: body.invoicePrefix !== undefined ? body.invoicePrefix : profile.invoicePrefix,
        upiId: body.upiId !== undefined ? body.upiId : profile.upiId,
        upiPayeeName: body.upiPayeeName !== undefined ? body.upiPayeeName : profile.upiPayeeName,
        bankName: body.bankName !== undefined ? body.bankName : profile.bankName,
        bankAccountNo: body.bankAccountNo !== undefined ? body.bankAccountNo : profile.bankAccountNo,
        bankIfsc: body.bankIfsc !== undefined ? body.bankIfsc : profile.bankIfsc,
        bankBranch: body.bankBranch !== undefined ? body.bankBranch : profile.bankBranch,
        termsAndConditions: body.termsAndConditions !== undefined ? body.termsAndConditions : profile.termsAndConditions,
        defaultTemplate: body.defaultTemplate !== undefined ? body.defaultTemplate : profile.defaultTemplate,
        autoEmailEnabled: body.autoEmailEnabled !== undefined ? Boolean(body.autoEmailEnabled) : profile.autoEmailEnabled,
        autoWhatsAppMode: body.autoWhatsAppMode !== undefined ? body.autoWhatsAppMode : profile.autoWhatsAppMode,
        invoiceEditWindowMinutes: body.invoiceEditWindowMinutes !== undefined ? Math.min(10, Math.max(0, Number(body.invoiceEditWindowMinutes))) : (profile as any).invoiceEditWindowMinutes ?? 10,
        allowCashierInvoiceEdit: body.allowCashierInvoiceEdit !== undefined ? Boolean(body.allowCashierInvoiceEdit) : (profile as any).allowCashierInvoiceEdit ?? true,
      } as any,
    });

    await logAudit({
      action: 'SETTINGS_CHANGE',
      entityType: 'SETTINGS',
      entityId: profile.id,
      performedByUserId: session?.userId,
      performedByRole: session?.role,
      performedByName: session?.name,
      newValue: `Updated business profile: ${updated.name} (GSTIN: ${updated.gstin})`,
    });

    return NextResponse.json({ success: true, profile: updated });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
