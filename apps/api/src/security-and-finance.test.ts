import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { calculateCommission } from '@syi/shared';
import { createApp } from './app.js';
import { decryptSensitive, encryptSensitive, hmacSha256 } from './lib/crypto.js';
import { scanFileBuffer } from './lib/storage.js';
import { buildAgreementSnapshotText } from './services/checkout.service.js';

describe('Sell Your Idea — Security & Financial Verification', () => {
  it('computes exact 5% commission and 95% seller proceeds without float drift', () => {
    const res = calculateCommission(149900, 500);
    expect(res.commissionPaise).toBe(7495);
    expect(res.sellerProceedsPaise).toBe(142405);
  });

  it('encrypts and decrypts sensitive bank account numbers with AES-256-GCM', () => {
    const plain = '50100239481234';
    const enc = encryptSensitive(plain);
    expect(enc).not.toContain(plain);
    expect(decryptSensitive(enc)).toBe(plain);
  });

  it('blocks executable payloads disguised as idea material files', () => {
    const mzExe = Buffer.from([0x4d, 0x5a, 0x90, 0x00]);
    const scan1 = scanFileBuffer(mzExe, 'application/zip');
    expect(scan1.clean).toBe(false);

    const phpScript = Buffer.from('<?php system($_GET["c"]); ?>');
    const scan2 = scanFileBuffer(phpScript, 'text/plain');
    expect(scan2.clean).toBe(false);

    const spoofedPdf = Buffer.from('NOT_A_REAL_PDF');
    const scan3 = scanFileBuffer(spoofedPdf, 'application/pdf');
    expect(scan3.clean).toBe(false);

    const validPdf = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj');
    const scan4 = scanFileBuffer(validPdf, 'application/pdf');
    expect(scan4.clean).toBe(true);
  });

  it('generates immutable purchase agreement snapshot text', () => {
    const text = buildAgreementSnapshotText({
      ideaTitle: 'Solar Duplex Concept',
      sellerName: 'Ananya Sharma',
      licenseType: 'EXCLUSIVE',
      commercialUse: true,
      resaleAllowed: false,
      redistributionAllowed: false,
      deliverablesSummary: 'Architectural PDF & BOQ',
      pricePaise: 149900,
      version: 2,
    });
    expect(text).toContain('PURCHASE & OWNERSHIP AGREEMENT (v2)');
    expect(text).toContain('₹1,499.00');
    expect(text).toContain('EXCLUSIVE');
  });

  it('rejects unauthenticated access to admin, seller, and delivery endpoints', async () => {
    const app = createApp();
    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);

    const adminRes = await request(app).get('/api/v1/admin/dashboard');
    expect(adminRes.status).toBe(401);

    const sellerRes = await request(app).get('/api/v1/seller/dashboard');
    expect(sellerRes.status).toBe(401);

    const deliveryRes = await request(app).post('/api/v1/delivery/files/nonexistent/signed-url');
    expect(deliveryRes.status).toBe(401);
  });

  it('rejects invalid Razorpay webhook signatures before processing', async () => {
    const app = createApp();
    const body = JSON.stringify({ event: 'payment.captured', payload: {} });
    const badSig = hmacSha256('wrong-secret', body);
    const res = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', badSig)
      .send(body);
    expect(res.status).toBe(401);
  });
});
