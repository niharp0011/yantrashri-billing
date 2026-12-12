import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { generateInvoicePdfBuffer } from '@/lib/pdf/generator';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    const { id } = await params;
    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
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

    const safeNumber = invoice.invoiceNumber.replace(/[\/\\]/g, '_');

    return new NextResponse(pdfBuffer as any, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="Invoice-${safeNumber}.pdf"`,
      },
    });
  } catch (error: any) {
    console.error('PDF error:', error);
    return apiErrorResponse(error);
  }
}
