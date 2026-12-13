import { Router, type Request } from '../next/mini-router';
import { ENV } from '../config/env';
import { hashPassword, signSessionToken, verifyPassword } from '../utils/crypto';
import { SqliteUserRepository, toPublicUser } from '../repositories/user.repository';
import { SqliteSettingsRepository } from '../repositories/settings.repository';
import { SqliteAddressRepository } from '../repositories/address.repository';
import {
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
  type AuthenticatedRequest,
} from '../middleware/auth.middleware';
import {
  validateEmail,
  validateNationalCode,
  validatePasswordStrength,
  validatePhone,
  validateUsername,
} from '../../src/shared/validators';
import { SlidingWindowRateLimiter, getClientIp } from '../middleware/rate-limit.middleware';

const loginAccountLimiter = new SlidingWindowRateLimiter(10 * 60 * 1000, 8);
const loginIpLimiter = new SlidingWindowRateLimiter(10 * 60 * 1000, 25);
const registerIpLimiter = new SlidingWindowRateLimiter(15 * 60 * 1000, 12);

function isLocalBootstrapRequest(req: Request): boolean {
  const remoteAddress = (req.socket.remoteAddress || '').toLowerCase();
  const remoteIsLoopback =
    remoteAddress === '127.0.0.1' ||
    remoteAddress === '::1' ||
    remoteAddress === '::ffff:127.0.0.1' ||
    remoteAddress.startsWith('::ffff:127.');

  if (!remoteIsLoopback) return false;

  try {
    const hostHeader = (req.get('host') || '').toLowerCase();
    const hostname = hostHeader.startsWith('[')
      ? hostHeader.slice(1, hostHeader.indexOf(']'))
      : hostHeader.split(':')[0];
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    return false;
  }
}

export function createAuthRouter(
  userRepo: SqliteUserRepository,
  settingsRepo: SqliteSettingsRepository,
  addressRepo: SqliteAddressRepository
): Router {
  const router = Router();

  router.get('/me', (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user || null });
  });

  router.put('/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const {
      fullName,
      phone,
      nationalCode,
      city,
      address,
      postalCode,
      currentPassword,
      newPassword,
    } = req.body || {};

    const cleanFullName = typeof fullName === 'string' ? fullName.trim() : '';
    if (cleanFullName.length < 2) {
      res.status(400).json({ error: 'نام و نام خانوادگی باید حداقل ۲ کاراکتر باشد' });
      return;
    }

    let nextPasswordHash: string | undefined;
    if (typeof newPassword === 'string' && newPassword.length > 0) {
      const existingRecord = userRepo.findById(req.user!.id);
      if (!existingRecord || typeof currentPassword !== 'string' || !verifyPassword(currentPassword, existingRecord.passwordHash)) {
        res.status(400).json({ error: 'رمز عبور فعلی صحیح نیست' });
        return;
      }
      const pwCheck = validatePasswordStrength(newPassword);
      if (!pwCheck.valid) {
        res.status(400).json({ error: pwCheck.errors[0] });
        return;
      }
      nextPasswordHash = hashPassword(newPassword);
    }

    let nextPhone = '';
    if (typeof phone === 'string' && phone.trim()) {
      const phoneCheck = validatePhone(phone);
      if (!phoneCheck.valid) {
        res.status(400).json({ error: phoneCheck.error });
        return;
      }
      const phoneOwner = userRepo.findByPhone(phoneCheck.normalized);
      if (phoneOwner && phoneOwner.id !== req.user!.id) {
        res.status(409).json({ error: 'این شماره موبایل قبلاً در حساب دیگری ثبت شده است' });
        return;
      }
      nextPhone = phoneCheck.normalized;
    }

    const ncCheck = validateNationalCode(typeof nationalCode === 'string' ? nationalCode : '');
    if (!ncCheck.valid) {
      res.status(400).json({ error: ncCheck.error });
      return;
    }
    if (ncCheck.normalized) {
      const ncOwner = userRepo.findByNationalCode(ncCheck.normalized);
      if (ncOwner && ncOwner.id !== req.user!.id) {
        res.status(409).json({ error: 'این کد ملی قبلاً در حساب دیگری ثبت شده است' });
        return;
      }
    }

    const updated = userRepo.updateProfile(req.user!.id, {
      fullName: cleanFullName,
      phone: nextPhone,
      nationalCode: ncCheck.normalized,
      city: typeof city === 'string' ? city.slice(0, 60) : '',
      address: typeof address === 'string' ? address.slice(0, 300) : '',
      postalCode: typeof postalCode === 'string' ? postalCode.slice(0, 20) : '',
      passwordHash: nextPasswordHash,
    });

    res.json({ user: updated });
  });

  // Multi-Address Book CRUD (strictly scoped to req.user.id)
  router.get('/addresses', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ addresses: addressRepo.listByUser(req.user!.id) });
  });

  router.post('/addresses', requireAuth, (req: AuthenticatedRequest, res) => {
    const { label, recipientName, phone, city, address, postalCode, isDefault } = req.body || {};
    const cleanLabel = typeof label === 'string' ? label.trim() : '';
    const cleanRecipient = typeof recipientName === 'string' ? recipientName.trim() : '';
    const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
    const cleanCity = typeof city === 'string' ? city.trim() : '';
    const cleanAddress = typeof address === 'string' ? address.trim() : '';
    const cleanPostal = typeof postalCode === 'string' ? postalCode.trim() : '';

    if (cleanLabel.length < 2 || cleanRecipient.length < 2 || cleanPhone.length < 8 || cleanCity.length < 2 || cleanAddress.length < 6) {
      res.status(400).json({ error: 'لطفاً عنوان آدرس، نام تحویل‌گیرنده، شماره تماس، شهر و نشانی کامل را وارد کنید' });
      return;
    }

    const created = addressRepo.create({
      userId: req.user!.id,
      label: cleanLabel,
      recipientName: cleanRecipient,
      phone: cleanPhone,
      city: cleanCity,
      address: cleanAddress,
      postalCode: cleanPostal,
      isDefault: Boolean(isDefault),
    });

    res.status(201).json({
      address: created,
      addresses: addressRepo.listByUser(req.user!.id),
    });
  });

  router.put('/addresses/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'شناسه آدرس نامعتبر است' });
      return;
    }

    const { label, recipientName, phone, city, address, postalCode, isDefault } = req.body || {};
    const cleanLabel = typeof label === 'string' ? label.trim() : '';
    const cleanRecipient = typeof recipientName === 'string' ? recipientName.trim() : '';
    const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
    const cleanCity = typeof city === 'string' ? city.trim() : '';
    const cleanAddress = typeof address === 'string' ? address.trim() : '';
    const cleanPostal = typeof postalCode === 'string' ? postalCode.trim() : '';

    if (cleanLabel.length < 2 || cleanRecipient.length < 2 || cleanPhone.length < 8 || cleanCity.length < 2 || cleanAddress.length < 6) {
      res.status(400).json({ error: 'اطلاعات آدرس کامل نیست' });
      return;
    }

    const updated = addressRepo.update(req.user!.id, id, {
      label: cleanLabel,
      recipientName: cleanRecipient,
      phone: cleanPhone,
      city: cleanCity,
      address: cleanAddress,
      postalCode: cleanPostal,
      isDefault: isDefault !== undefined ? Boolean(isDefault) : undefined,
    });

    if (!updated) {
      res.status(404).json({ error: 'آدرس مورد نظر یافت نشد' });
      return;
    }

    res.json({
      address: updated,
      addresses: addressRepo.listByUser(req.user!.id),
    });
  });

  router.patch('/addresses/:id/default', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'شناسه آدرس نامعتبر است' });
      return;
    }

    const updated = addressRepo.setDefault(req.user!.id, id);
    if (!updated) {
      res.status(404).json({ error: 'آدرس مورد نظر یافت نشد' });
      return;
    }

    res.json({
      address: updated,
      addresses: addressRepo.listByUser(req.user!.id),
    });
  });

  router.delete('/addresses/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'شناسه آدرس نامعتبر است' });
      return;
    }

    const deleted = addressRepo.delete(req.user!.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'آدرس مورد نظر یافت نشد' });
      return;
    }

    res.json({
      ok: true,
      addresses: addressRepo.listByUser(req.user!.id),
    });
  });

  router.get('/bootstrap-status', (_req, res) => {
    const hasAdmin = userRepo.countAdmins() > 0;
    const settings = settingsRepo.getSettings();
    res.json({
      hasAdmin,
      allowRegistration: settings.allowRegistration,
    });
  });

  router.post('/bootstrap-admin', (req, res) => {
    if (ENV.NODE_ENV === 'production' || !isLocalBootstrapRequest(req)) {
      res.status(403).json({ error: 'راه‌اندازی اولیه مدیر فقط از طریق اجرای محلی توسعه مجاز است' });
      return;
    }

    const bootstrapIp = getClientIp(req);
    const bootstrapLimit = registerIpLimiter.record(`bootstrap:${bootstrapIp}`);
    if (!bootstrapLimit.allowed) {
      res.setHeader('Retry-After', String(bootstrapLimit.retryAfterSeconds));
      res.status(429).json({
        error: 'تعداد درخواست‌های راه‌اندازی بیش از حد مجاز است. کمی بعد دوباره تلاش کنید.',
      });
      return;
    }

    if (userRepo.countAdmins() > 0) {
      res.status(403).json({ error: 'حساب مدیر سایت قبلاً راه‌اندازی شده است' });
      return;
    }

    const { username, email, fullName, phone, nationalCode, password, confirmPassword } = req.body || {};
    const usernameCheck = validateUsername(username);
    if (!usernameCheck.valid) {
      res.status(400).json({ error: usernameCheck.error });
      return;
    }

    const emailCheck = validateEmail(email);
    if (!emailCheck.valid) {
      res.status(400).json({ error: emailCheck.error });
      return;
    }

    const cleanFullName = typeof fullName === 'string' ? fullName.trim() : '';
    if (cleanFullName.length < 2) {
      res.status(400).json({ error: 'نام و نام خانوادگی مدیر را وارد کنید' });
      return;
    }

    let cleanPhone = '';
    if (typeof phone === 'string' && phone.trim()) {
      const phoneCheck = validatePhone(phone);
      if (!phoneCheck.valid) {
        res.status(400).json({ error: phoneCheck.error });
        return;
      }
      cleanPhone = phoneCheck.normalized;
    }

    const ncCheck = validateNationalCode(typeof nationalCode === 'string' ? nationalCode : '');
    if (!ncCheck.valid) {
      res.status(400).json({ error: ncCheck.error });
      return;
    }

    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.errors[0], passwordErrors: pwCheck.errors });
      return;
    }

    if (confirmPassword !== undefined && password !== confirmPassword) {
      res.status(400).json({ error: 'رمز عبور و تکرار آن یکسان نیستند' });
      return;
    }

    if (userRepo.findByIdentifier(username) || userRepo.findByIdentifier(email)) {
      res.status(409).json({ error: 'نام کاربری یا ایمیل تکراری است' });
      return;
    }
    if (cleanPhone && userRepo.findByPhone(cleanPhone)) {
      res.status(409).json({ error: 'این شماره موبایل قبلاً ثبت شده است' });
      return;
    }
    if (ncCheck.normalized && userRepo.findByNationalCode(ncCheck.normalized)) {
      res.status(409).json({ error: 'این کد ملی قبلاً ثبت شده است' });
      return;
    }

    const passwordHash = hashPassword(password);
    const adminUser = userRepo.createFirstAdmin({
      username,
      email,
      fullName: cleanFullName,
      phone: cleanPhone,
      nationalCode: ncCheck.normalized,
      passwordHash,
    });

    if (!adminUser) {
      res.status(403).json({ error: 'حساب مدیر سایت قبلاً راه‌اندازی شده است' });
      return;
    }

    const token = signSessionToken(adminUser.id, adminUser.role);
    setSessionCookie(res, token);
    res.status(201).json({ user: adminUser });
  });

  router.post('/register', (req, res) => {
    const regIp = getClientIp(req);
    const regLimit = registerIpLimiter.record(`register:${regIp}`);
    if (!regLimit.allowed) {
      res.setHeader('Retry-After', String(regLimit.retryAfterSeconds));
      res.status(429).json({
        error: 'تعداد درخواست‌های ثبت‌نام بیش از حد مجاز است. لطفاً چند دقیقه دیگر دوباره تلاش کنید.',
      });
      return;
    }

    const settings = settingsRepo.getSettings();
    if (!settings.allowRegistration) {
      res.status(403).json({ error: 'ثبت‌نام کاربر جدید موقتاً غیرفعال شده است' });
      return;
    }

    const { username, email, fullName, phone, nationalCode, password, confirmPassword } = req.body || {};
    const usernameCheck = validateUsername(username);
    if (!usernameCheck.valid) {
      res.status(400).json({ error: usernameCheck.error });
      return;
    }

    const emailCheck = validateEmail(email);
    if (!emailCheck.valid) {
      res.status(400).json({ error: emailCheck.error });
      return;
    }

    const cleanFullName = typeof fullName === 'string' ? fullName.trim() : '';
    if (cleanFullName.length < 2) {
      res.status(400).json({ error: 'لطفاً نام و نام خانوادگی خود را وارد کنید' });
      return;
    }

    const phoneCheck = validatePhone(typeof phone === 'string' ? phone : '');
    if (!phoneCheck.valid) {
      res.status(400).json({ error: phoneCheck.error });
      return;
    }

    const ncCheck = validateNationalCode(typeof nationalCode === 'string' ? nationalCode : '');
    if (!ncCheck.valid) {
      res.status(400).json({ error: ncCheck.error });
      return;
    }

    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.errors[0], passwordErrors: pwCheck.errors });
      return;
    }

    if (typeof confirmPassword === 'string' && password !== confirmPassword) {
      res.status(400).json({ error: 'رمز عبور و تکرار آن یکسان نیستند' });
      return;
    }

    if (userRepo.findByIdentifier(username)) {
      res.status(409).json({ error: 'این نام کاربری قبلاً ثبت شده است' });
      return;
    }
    if (userRepo.findByIdentifier(email)) {
      res.status(409).json({ error: 'این ایمیل قبلاً ثبت شده است' });
      return;
    }
    if (userRepo.findByPhone(phoneCheck.normalized)) {
      res.status(409).json({ error: 'این شماره موبایل قبلاً ثبت شده است' });
      return;
    }
    if (ncCheck.normalized && userRepo.findByNationalCode(ncCheck.normalized)) {
      res.status(409).json({ error: 'این کد ملی قبلاً ثبت شده است' });
      return;
    }

    const passwordHash = hashPassword(password);
    const user = userRepo.create({
      username,
      email,
      fullName: cleanFullName,
      phone: phoneCheck.normalized,
      nationalCode: ncCheck.normalized,
      passwordHash,
      role: 'customer',
    });

    const token = signSessionToken(user.id, user.role);
    setSessionCookie(res, token);
    res.status(201).json({ user });
  });

  router.post('/login', (req, res) => {
    const { identifier, password } = req.body || {};
    if (typeof identifier !== 'string' || !identifier.trim() || typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'نام کاربری، ایمیل یا شماره موبایل و رمز عبور الزامی است' });
      return;
    }

    const clientIp = getClientIp(req);
    const normalizedId = identifier.trim().toLowerCase();
    const ipKey = `login-ip:${clientIp}`;
    const accountKey = `login-acct:${clientIp}:${normalizedId}`;

    const ipStatus = loginIpLimiter.check(ipKey);
    const acctStatus = loginAccountLimiter.check(accountKey);
    if (!ipStatus.allowed || !acctStatus.allowed) {
      const retryAfter = Math.max(ipStatus.retryAfterSeconds, acctStatus.retryAfterSeconds, 60);
      res.setHeader('Retry-After', String(retryAfter));
      res.status(429).json({
        error: 'تعداد تلاش‌های ناموفق ورود بیش از حد مجاز است. لطفاً چند دقیقه دیگر دوباره تلاش کنید.',
      });
      return;
    }

    const userRecord = userRepo.findByIdentifier(identifier);
    if (!userRecord || !verifyPassword(password, userRecord.passwordHash)) {
      loginIpLimiter.record(ipKey);
      loginAccountLimiter.record(accountKey);
      res.status(401).json({ error: 'نام کاربری/ایمیل/شماره موبایل یا رمز عبور اشتباه است' });
      return;
    }

    if (!userRecord.isActive) {
      res.status(403).json({ error: 'حساب کاربری شما غیرفعال شده است. با پشتیبانی تماس بگیرید' });
      return;
    }

    loginAccountLimiter.reset(accountKey);
    const publicUser = toPublicUser(userRecord);
    const token = signSessionToken(publicUser.id, publicUser.role);
    setSessionCookie(res, token);
    res.json({ user: publicUser });
  });

  router.post('/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  return router;
}
