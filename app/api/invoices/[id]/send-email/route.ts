import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { generateInvoicePdfBuffer } from '@/lib/pdf/generator';
import { sendMailWithRetry } from '@/lib/email/mailer';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const targetEmail = body.email;

    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    const emailToSend = targetEmail || invoice.customerEmail;
    if (!emailToSend) {
      return NextResponse.json({ error: 'No customer email address provided' }, { status: 400 });
    }

    const profile = await prisma.businessProfile.findFirst();
    const pdfBuffer = await generateInvoicePdfBuffer(
      {
        ...invoice,
        items: invoice.items as any,
      },
      (profile || {
        name: process.env.YANTRASHRI_BUSINESS_NAME || '',
        address: process.env.YANTRASHRI_ADMIN_ADDRESS || '',
        city: '',
        pincode: '',
        phone: process.env.YANTRASHRI_ADMIN_PHONE || '',
        email: process.env.YANTRASHRI_ADMIN_EMAIL || '',
        stateCode: '24',
        stateName: 'Gujarat',
      }) as any
    );

    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;

    if (!smtpUser || !smtpPass) {
      // In dev mode or without SMTP configured yet
      return NextResponse.json({
        success: true,
        mockSent: true,
        message: `Email prepared for ${emailToSend}. Configure SMTP in .env / setup.txt for live delivery.`,
      });
    }

    const safeNumber = invoice.invoiceNumber.replace(/[\/\\]/g, '_');

    const senderBusinessName = profile?.name || process.env.YANTRASHRI_BUSINESS_NAME || 'Tax Invoice';

    await sendMailWithRetry({
      from: `"${senderBusinessName}" <${smtpUser}>`,
      to: emailToSend,
      subject: `Tax Invoice ${invoice.invoiceNumber} - ${senderBusinessName}`,
      text: `Dear ${invoice.customerName},\n\nPlease find attached your invoice ${invoice.invoiceNumber} for the amount of ₹${invoice.grandTotal.toFixed(2)}.\n\nThank you for doing business with us!\n${senderBusinessName}${profile?.phone ? `\nPhone: ${profile.phone}` : ''}`,
      attachments: [
        {
          filename: `Invoice-${safeNumber}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        },
      ],
    });

    return NextResponse.json({
      success: true,
      message: `Invoice successfully sent to ${emailToSend}`,
    });
  } catch (error: any) {
    console.error('Send invoice email error:', error);
    return apiErrorResponse(error, 'Failed to dispatch email');
  }
}
