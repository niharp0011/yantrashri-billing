import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';

export interface EncryptedPayload {
  iv: string;
  content: string;
  tag: string;
}

function getKey(): Buffer {
  const secret = process.env.BACKUP_ENCRYPTION_KEY?.trim();
  if (!secret || secret.length < 32) {
    throw new Error(
      'BACKUP_ENCRYPTION_KEY is missing or shorter than 32 characters. Check your .env file.'
    );
  }
  return crypto.createHash('sha256').update(secret, 'utf8').digest();
}

export function encryptData(data: string): EncryptedPayload {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);

  const encrypted = Buffer.concat([
    cipher.update(data, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return {
    iv: iv.toString('hex'),
    content: encrypted.toString('hex'),
    tag: tag.toString('hex'),
  };
}

export function decryptData(payload: EncryptedPayload): string {
  if (!payload?.iv || !payload?.content || !payload?.tag) {
    throw new Error('Corrupted or invalid encrypted backup format.');
  }

  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    getKey(),
    Buffer.from(payload.iv, 'hex')
  );

  decipher.setAuthTag(Buffer.from(payload.tag, 'hex'));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.content, 'hex')),
    decipher.final(),
  ]);

  return decrypted.toString('utf8');
}