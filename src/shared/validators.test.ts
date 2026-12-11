import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validatePasswordStrength,
  validateUsername,
  validateEmail,
  validatePhone,
  validateNationalCode,
  validateReviewInput,
  isSafeAssetUrl,
} from './validators';

test('validatePasswordStrength enforces >=8 chars, lowercase, uppercase, and digit', () => {
  assert.equal(validatePasswordStrength('Short1A').valid, false);
  assert.equal(validatePasswordStrength('lowercase123').valid, false);
  assert.equal(validatePasswordStrength('UPPERCASE123').valid, false);
  assert.equal(validatePasswordStrength('NoDigitsHere').valid, false);

  const valid = validatePasswordStrength('SecurePass9');
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, []);
});

test('validateUsername accepts valid handles and rejects invalid characters', () => {
  assert.equal(validateUsername('ab').valid, false);
  assert.equal(validateUsername('ali user').valid, false);
  assert.equal(validateUsername('ali_tech.99').valid, true);
});

test('validateEmail validates standard emails', () => {
  assert.equal(validateEmail('not-an-email').valid, false);
  assert.equal(validateEmail('buyer@avatech.ir').valid, true);
});

test('validatePhone normalizes Iranian mobile numbers and rejects invalid formats', () => {
  assert.equal(validatePhone('12345').valid, false);
  assert.equal(validatePhone('02188904510').valid, false);
  assert.deepEqual(validatePhone('۰۹۱۲۳۴۵۶۷۸۹'), { valid: true, normalized: '09123456789' });
  assert.deepEqual(validatePhone('+989151112233'), { valid: true, normalized: '09151112233' });
});

test('validateNationalCode normalizes digits and verifies 10-digit mod-11 checksum', () => {
  assert.deepEqual(validateNationalCode(''), { valid: true, normalized: '' });
  assert.equal(validateNationalCode('', { required: true }).valid, false);
  assert.equal(validateNationalCode('1111111111').valid, false);
  assert.equal(validateNationalCode('1234567890').valid, false);
  assert.equal(validateNationalCode('12345').valid, false);
  assert.deepEqual(validateNationalCode('۰۴۹-۹۳۷۰۸۹۹'), { valid: true, normalized: '0499370899' });
});

test('validateReviewInput validates 0-5 range and sanitizes pros/cons', () => {
  assert.equal(validateReviewInput({ rating: -1, comment: 'خیلی بد بود' }).valid, false);
  assert.equal(validateReviewInput({ rating: 5.5, comment: 'خیلی عالی' }).valid, false);
  assert.equal(validateReviewInput({ rating: 4, comment: 'کم' }).valid, false);

  const okZero = validateReviewInput({
    rating: 0,
    title: 'تجربه ضعیف',
    comment: 'متاسفانه با انتظار من همخوانی نداشت.',
    pros: ['  بسته‌بندی مناسب ', 'بسته‌بندی مناسب', ''],
    cons: ['کیفیت ساخت ضعیف'],
  });
  assert.equal(okZero.valid, true);
  assert.equal(okZero.normalized.rating, 0);
  assert.deepEqual(okZero.normalized.pros, ['بسته‌بندی مناسب']);
  assert.deepEqual(okZero.normalized.cons, ['کیفیت ساخت ضعیف']);
});

test('isSafeAssetUrl blocks javascript: and allows relative or https URLs', () => {
  assert.equal(isSafeAssetUrl('javascript:alert(1)'), false);
  assert.equal(isSafeAssetUrl('/src/assets/images/test.jpg'), true);
  assert.equal(isSafeAssetUrl('https://example.com/img.png'), true);
});
