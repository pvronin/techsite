import { Router } from 'express';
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
  validatePasswordStrength,
  validateUsername,
} from '../../src/shared/validators';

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
    const { fullName, phone, city, address, postalCode, currentPassword, newPassword } =
      req.body || {};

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

    const updated = userRepo.updateProfile(req.user!.id, {
      fullName: cleanFullName,
      phone: typeof phone === 'string' ? phone.slice(0, 24) : '',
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
    if (userRepo.countAdmins() > 0) {
      res.status(403).json({ error: 'حساب مدیر سایت قبلاً راه‌اندازی شده است' });
      return;
    }

    const { username, email, fullName, password } = req.body || {};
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

    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.errors[0], passwordErrors: pwCheck.errors });
      return;
    }

    if (userRepo.findByIdentifier(username) || userRepo.findByIdentifier(email)) {
      res.status(409).json({ error: 'نام کاربری یا ایمیل تکراری است' });
      return;
    }

    const passwordHash = hashPassword(password);
    const adminUser = userRepo.create({
      username,
      email,
      fullName: cleanFullName,
      passwordHash,
      role: 'admin',
    });

    const token = signSessionToken(adminUser.id, adminUser.role);
    setSessionCookie(res, token);
    res.status(201).json({ user: adminUser });
  });

  router.post('/register', (req, res) => {
    const settings = settingsRepo.getSettings();
    if (!settings.allowRegistration) {
      res.status(403).json({ error: 'ثبت‌نام کاربر جدید موقتاً غیرفعال شده است' });
      return;
    }

    const { username, email, fullName, password } = req.body || {};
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

    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.errors[0], passwordErrors: pwCheck.errors });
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

    const passwordHash = hashPassword(password);
    const user = userRepo.create({
      username,
      email,
      fullName: cleanFullName,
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
      res.status(400).json({ error: 'نام کاربری/ایمیل و رمز عبور الزامی است' });
      return;
    }

    const userRecord = userRepo.findByIdentifier(identifier);
    if (!userRecord || !verifyPassword(password, userRecord.passwordHash)) {
      res.status(401).json({ error: 'نام کاربری/ایمیل یا رمز عبور اشتباه است' });
      return;
    }

    if (!userRecord.isActive) {
      res.status(403).json({ error: 'حساب کاربری شما غیرفعال شده است. با پشتیبانی تماس بگیرید' });
      return;
    }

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
