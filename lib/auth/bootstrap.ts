import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';

let bootstrapPromise: Promise<void> | null = null;
let isBootstrapped = false;

export function getMasterAdminEmail(): string {
  return (process.env.YANTRASHRI_ADMIN_EMAIL || '').trim().toLowerCase();
}

export function isMasterAdminEmail(email: string | null | undefined): boolean {
  const master = getMasterAdminEmail();
  if (!master || !email) return false;
  return email.trim().toLowerCase() === master;
}

/**
 * Idempotent bootstrap function called automatically on server startup and auth initialization.
 * Reads master system account and initial business profile strictly from environment variables:
 * YANTRASHRI_BUSINESS_NAME, YANTRASHRI_ADMIN_NAME, YANTRASHRI_ADMIN_PHONE,
 * YANTRASHRI_ADMIN_EMAIL, YANTRASHRI_ADMIN_ADDRESS, YANTRASHRI_UPI_ID, YANTRASHRI_ADMIN_PASSWORD.
 */
export async function ensureSystemUsersBootstrap(): Promise<void> {
  if (isBootstrapped) return;
  if (bootstrapPromise) return bootstrapPromise;

  bootstrapPromise = (async () => {
    try {
      const adminEmail = getMasterAdminEmail();
      const adminPassword = (process.env.YANTRASHRI_ADMIN_PASSWORD || '').trim();
      const adminName = (process.env.YANTRASHRI_ADMIN_NAME || '').trim() || 'System Administrator';
      const adminPhone = (process.env.YANTRASHRI_ADMIN_PHONE || '').trim() || null;

      const businessName = (process.env.YANTRASHRI_BUSINESS_NAME || '').trim();
      const businessAddress = (process.env.YANTRASHRI_ADMIN_ADDRESS || '').trim();
      const upiId = (process.env.YANTRASHRI_UPI_ID || '').trim() || null;

      // 1. Seed or update master admin user strictly from environment configuration
      if (adminEmail) {
        const existingMaster = await prisma.user.findUnique({
          where: { email: adminEmail },
        });

        if (existingMaster) {
          const updateData: {
            name: string;
            phone: string | null;
            isActive: boolean;
            isBlocked: boolean;
            passwordHash?: string;
          } = {
            name: adminName,
            phone: adminPhone,
            isActive: true,
            isBlocked: false,
          };
          if (adminPassword) {
            updateData.passwordHash = bcrypt.hashSync(adminPassword, 10);
          }
          await prisma.user.update({
            where: { email: adminEmail },
            data: updateData,
          });
        } else if (adminPassword) {
          await prisma.user.create({
            data: {
              name: adminName,
              email: adminEmail,
              passwordHash: bcrypt.hashSync(adminPassword, 10),
              role: 'ADMIN',
              phone: adminPhone,
              isActive: true,
              isBlocked: false,
            },
          });
        } else {
          console.warn(
            '[Bootstrap] YANTRASHRI_ADMIN_PASSWORD is not set in environment; skipping master admin creation.'
          );
        }
      }

      // 2. Initialize BusinessProfile from env only when none exists yet
      const existingProfile = await prisma.businessProfile.findFirst();
      if (!existingProfile && (businessName || adminEmail || adminPhone || businessAddress || upiId)) {
        await prisma.businessProfile.create({
          data: {
            id: 'default-profile',
            name: businessName,
            tradeName: businessName || null,
            address: businessAddress,
            phone: adminPhone || '',
            email: adminEmail,
            upiId,
            upiPayeeName: businessName || adminName,
            gstin: null,
            pan: null,
            city: '',
            pincode: '',
            stateCode: '24',
            stateName: 'Gujarat',
            bankName: null,
            bankAccountNo: null,
            bankIfsc: null,
            bankBranch: null,
            termsAndConditions: null,
          },
        });
      }

      // 3. Ensure default Main Godown exists on fresh PostgreSQL / SQLite databases
      await prisma.godown.upsert({
        where: { code: 'MAIN' },
        create: {
          name: 'Main Godown',
          code: 'MAIN',
          location: 'Primary Store',
          isDefault: true,
          isActive: true,
          isDeleted: false,
        },
        update: {
          isActive: true,
          isDeleted: false,
        },
      });

      isBootstrapped = true;
    } catch (err: any) {
      console.error('[Bootstrap Error] Failed to initialize system state:', err.message);
    } finally {
      bootstrapPromise = null;
    }
  })();

  return bootstrapPromise;
}
