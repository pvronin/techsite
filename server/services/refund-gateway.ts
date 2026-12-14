import crypto from 'node:crypto';
import net from 'node:net';
import type { ReturnRefundStatus } from '../../src/shared/types';

export interface RefundPayoutInput {
  requestNumber: string;
  orderNumber: string;
  userId: number;
  amount: number;
  customerPhone?: string;
}

export interface RefundPayoutResult {
  refundStatus: ReturnRefundStatus;
  refundReference: string;
  refundedAt: string | null;
  error?: string;
}

function isDisallowedWebhookHost(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase();
  if (!clean) return true;
  if (clean === 'metadata.google.internal' || clean === '169.254.169.254') return true;
  if (net.isIP(clean)) {
    // Allow loopback only in non-production test environments
    const isLoopback = clean === '127.0.0.1' || clean === '::1';
    if (isLoopback && process.env.NODE_ENV !== 'production') return false;
    if (
      clean.startsWith('10.') ||
      clean.startsWith('192.168.') ||
      clean.startsWith('169.254.') ||
      clean === '0.0.0.0' ||
      clean.startsWith('fc') ||
      clean.startsWith('fd') ||
      clean.startsWith('fe80')
    ) {
      return true;
    }
    if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(clean)) return true;
  }
  return false;
}

export async function processReturnRefundPayout(
  input: RefundPayoutInput
): Promise<RefundPayoutResult> {
  const cleanAmount = Math.max(0, Math.round(Number(input.amount) || 0));
  const now = new Date().toISOString();

  if (cleanAmount === 0) {
    return {
      refundStatus: 'completed',
      refundReference: `RFD-ZERO-${input.requestNumber}`,
      refundedAt: now,
    };
  }

  const webhookUrl = process.env.REFUND_GATEWAY_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(webhookUrl);
    } catch {
      return {
        refundStatus: 'failed',
        refundReference: '',
        refundedAt: null,
        error: 'آدرس درگاه تسویه استرداد نامعتبر است',
      };
    }

    const allowHttpLocal =
      process.env.NODE_ENV !== 'production' &&
      parsedUrl.protocol === 'http:' &&
      (parsedUrl.hostname === '127.0.0.1' || parsedUrl.hostname === 'localhost');

    if (
      (parsedUrl.protocol !== 'https:' && !allowHttpLocal) ||
      isDisallowedWebhookHost(parsedUrl.hostname)
    ) {
      return {
        refundStatus: 'failed',
        refundReference: '',
        refundedAt: null,
        error: 'نشانی درگاه استرداد مجاز نیست',
      };
    }

    try {
      const response = await fetch(parsedUrl.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestNumber: input.requestNumber,
          orderNumber: input.orderNumber,
          userId: input.userId,
          amount: cleanAmount,
          currency: 'TOMAN',
        }),
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        return {
          refundStatus: 'failed',
          refundReference: '',
          refundedAt: null,
          error: `درگاه تسویه استرداد پاسخ خطا برگرداند (${response.status})`,
        };
      }

      const payload = (await response.json().catch(() => ({}))) as {
        referenceId?: string;
        status?: string;
      };
      const ref =
        typeof payload.referenceId === 'string' && payload.referenceId.trim()
          ? payload.referenceId.trim().slice(0, 64)
          : `RFD-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const refundStatus: ReturnRefundStatus =
        payload.status === 'pending_payout' ? 'pending_payout' : 'completed';

      return {
        refundStatus,
        refundReference: ref,
        refundedAt: refundStatus === 'completed' ? now : null,
      };
    } catch {
      return {
        refundStatus: 'failed',
        refundReference: '',
        refundedAt: null,
        error: 'ارتباط با سرویس تسویه استرداد وجه برقرار نشد',
      };
    }
  }

  // Built-in settlement ledger when no external payment gateway webhook is configured
  const trackingReference = `RFD-${Date.now().toString(36).toUpperCase()}-${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;

  return {
    refundStatus: 'completed',
    refundReference: trackingReference,
    refundedAt: now,
  };
}
