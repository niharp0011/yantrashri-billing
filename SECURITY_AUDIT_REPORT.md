# Yantrashri POS — Security & Functional Audit Report (Final)

**Project:** `yantrashri-pos` (`d:\Yantrashri\yantrashri-pos`)  
**Environment:** Local / Pre-Live (`Next.js 16.4.6`, `TypeScript`, `Prisma 6.19.3 SQLite`, `Electron 45.4.1`)  
**Audit Date:** 2026-12-12  
**Isolation:** Real databases backed up (`prisma/prisma/dev.db.backup`, `prisma/dev.db.backup`); all dynamic HTTP/functional tests executed against an isolated test DB (`dev.test.db`) on `127.0.0.1:3059`, then cleaned up.

---

## 1. HexStrike AI & Security Toolchain Setup (Zero Cost)
- **Installed outside project:** `~/tools/hexstrike-ai` inside WSL2 (`Ubuntu 24.04.3 LTS`) with isolated Python venv `~/tools/hexstrike-ai/hexstrike_env` (`mcp<2`, `fastmcp`, `flask`, `requests`, `psutil`, `beautifulsoup4`, `aiohttp`, `selenium`, `mitmproxy`, `semgrep`).
- **Open-source security binaries installed locally in WSL:** `nuclei v3.11.1`, `gitleaks 8.30.1`, `nmap 7.94`, `ffuf`, `sqlmap`, plus `semgrep 1.187.0` on Windows.
- **MCP Integration:** Created launcher `~/tools/hexstrike-ai/start_mcp.sh` and registered `hexstrike-ai` in `C:\Users\patel\.gemini\config\mcp_config.json`. Verified `hexstrike_server.py` `/health` (`v6.0.0`, `healthy`) and `hexstrike_mcp.py --help`.

---

## 2. Vulnerabilities & Functional Bugs Found and Patched

| # | Severity | Issue | Location | Fix Applied |
|---|----------|-------|----------|-------------|
| 1 | **CRITICAL** | Production 2FA OTP fallback (`'123456'`) when `devOtp` was `undefined` in `NODE_ENV=production` | `lib/auth/otp.ts`, `app/api/auth/login-email/route.ts`, `app/api/auth/resend-otp/route.ts`, `app/api/auth/otp/send/route.ts` | Added `internalOtp` on `createAndSendOtp()` return object and removed all `'123456'` fallbacks; `ActiveOtpSession` now always hashes the real CSPRNG OTP. |
| 2 | **CRITICAL** | Passwordless Admin OTP generation via `POST /api/auth/otp/send` | `app/api/auth/otp/send/route.ts` | Enforced `bcrypt.compareSync(password, user.passwordHash)` verification and sliding-window rate limiting before issuing an OTP. |
| 3 | **HIGH** | Unauthenticated `GET`/`DELETE /api/auth/otp/status` & unauthenticated `/api/auth/resend-otp` | `lib/auth/jwt.ts`, `app/api/auth/otp/status/route.ts`, `app/api/auth/resend-otp/route.ts`, `app/api/auth/login-email/route.ts` | Added signed HttpOnly `yantrashri_otp_pending` cookie on password verification; `otp/status` & `resend-otp` now require valid user session or matching `yantrashri_otp_pending` cookie (`401` otherwise). |
| 4 | **HIGH** | `/api/auth/otp/verify` lacked single-use `clearActiveOtpSession()` & rate limiting | `app/api/auth/otp/verify/route.ts`, `app/api/auth/verify-otp/route.ts` | Added `checkRateLimit` on login/OTP verification and `clearActiveOtpSession()` + cookie cleanup on verification success. |
| 5 | **HIGH** | Hardcoded fallback `UPI_WEBHOOK_SECRET` allowed forged payment settlement HMACs | `app/api/payments/upi/webhook/route.ts` | Removed hardcoded secret fallback; returns `503` unless `process.env.UPI_WEBHOOK_SECRET` is configured. |
| 6 | **HIGH** | Negative quantity / unitPrice tampering accepted by Returns & Purchases endpoints | `app/api/returns/route.ts`, `app/api/purchases/route.ts`, `app/api/purchases/[id]/route.ts`, `app/api/products/route.ts`, `app/api/products/[id]/route.ts` | Added strict validation (`quantity > 0`, `price >= 0`, `0 <= gstRate <= 100`) and recalculated customer ledger balance cleanly on returns via `recalculateCustomerBalance()`. |
| 7 | **HIGH** | Semgrep `gcm-no-tag-length`: `createDecipheriv('aes-256-gcm')` missing `{ authTagLength: 16 }` | `lib/auth/encryption.ts` | Enforced 12-byte IV, 16-byte tag validation, and `{ authTagLength: 16 }` on `createDecipheriv`. |
| 8 | **HIGH** | Electron `shell.openExternal` lacked protocol allowlist & `sandbox: false` | `electron/main.js` | Enforced `https:` / `http:` / `mailto:` / `whatsapp:` protocol allowlist in `open-external`, `setWindowOpenHandler`, and `will-navigate`; enabled `sandbox: true`. |
| 9 | **MEDIUM** | POS Checkout Zod `.max(100)` rejected valid flat ₹ discounts > ₹100 | `app/api/pos/checkout/route.ts` | Replaced `.max(100)` with `.refine(item.discount <= item.quantity * item.unitPrice)` matching `POSView.tsx` & `lib/gst/engine.ts`; moved `nextInvoiceNumber` increment & profile read inside `$transaction`. |
| 10 | **MEDIUM** | Missing `Content-Security-Policy` response header | `next.config.ts` | Added `Content-Security-Policy` header (`frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`). |
| 11 | **MEDIUM** | Semgrep `bypass-tls-verification`: `rejectUnauthorized: false` in custom SMTP | `lib/email/mailer.ts` | Removed `rejectUnauthorized: false` so TLS certificates are strictly validated. |
| 12 | **MEDIUM** | AI Copilot local guardrail gap on bank/IFSC probes | `lib/ai/localGuardrails.ts` | Wired `SENSITIVE_PATTERNS` into `isPrivacyViolation()` so bank/IFSC/secret/prompt-injection probes block locally at 0 AI credits. |
| 13 | **MEDIUM** | Print window `<title>` HTML escaping & `window.open` `noopener,noreferrer` | `components/inventory/BarcodeStickerModal.tsx`, `components/pos/ThermalReceiptModal.tsx`, `components/expenses/ExpensesView.tsx`, `components/invoices/InvoicesView.tsx`, `components/khata/KhataView.tsx` | Escaped `<>&"'` in print titles and added `'noopener,noreferrer'` to `window.open` calls. |
| 14 | **MEDIUM** | Dependency vulnerability (`dompurify <3.5.0`) | `package-lock.json` | Ran non-breaking `npm audit fix` (resolved `dompurify` high advisory). |
| 15 | **LOW** | Inconsistent `getSession()` vs `getSession(request)` & non-transactional Khata reads | `app/api/khata/payment/route.ts`, `customers/`, `products/`, `expenses/`, `inventory/`, `returns/` | Standardized `getSession(request)` and moved Khata balance reads inside `prisma.$transaction`. |

---

## 3. Re-Verification Results (Post-Patch)
- **Automated Security & Functional Suite (`127.0.0.1:3059`):** **48 / 48 Passed, 0 Failed** (including active Admin 2FA check confirming `'123456'` returns `HTTP 400`).
- **Semgrep Static Scan (`p/typescript`, `p/nextjs`, `p/security-audit`):** **0 Findings**.
- **TypeScript (`npx tsc --noEmit`):** **0 Errors**.
- **Next.js Production Standalone Build (`npm run build`):** **Passed (Exit Code 0)**.
