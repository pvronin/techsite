import { getServerContext } from '../db/bootstrap';
import { hashPassword, signSessionToken, verifyPassword } from '../utils/crypto';
import { toPublicUser } from '../repositories/user.repository';
import {
  ProgressiveAccountLimiter,
  SlidingWindowRateLimiter,
} from '../middleware/rate-limit.middleware';
import {
  validateEmail,
  validateNationalCode,
  validatePasswordStrength,
  validatePhone,
  validateUsername,
} from '../../src/shared/validators';
import type { UserAddress, UserProfile } from '../../src/shared/types';
import {
  notifyTelegramSensitiveLogin,
  notifyTelegramSuspiciousLogin,
} from './telegram-notifications';

export const loginIpLimiter = new SlidingWindowRateLimiter(10 * 60 * 1000, 25);
export const loginAccountLimiter = new ProgressiveAccountLimiter(15 * 60 * 1000, 5);
export const registerIpLimiter = new SlidingWindowRateLimiter(15 * 60 * 1000, 12);

export interface ServiceJsonResult<T = Record<string, unknown>> {
  status: number;
  body: T;
  headers?: Record<string, string>;
  sessionToken?: string;
}

export function getAuthBootstrapStatus(): { hasAdmin: boolean; allowRegistration: boolean } {
  const { userRepo, settingsRepo } = getServerContext();
  return {
    hasAdmin: userRepo.countAdmins() > 0,
    allowRegistration: settingsRepo.getSettings().allowRegistration,
  };
}

export async function loginWithCredentials(options: {
  body: unknown;
  clientIp: string;
  userAgent?: string;
}): Promise<ServiceJsonResult<{ user?: UserProfile; error?: string }>> {
  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const { identifier, password } = raw;

  if (
    typeof identifier !== 'string' ||
    !identifier.trim() ||
    typeof password !== 'string' ||
    !password
  ) {
    return {
      status: 400,
      body: { error: 'نام کاربری، ایمیل یا شماره موبایل و رمز عبور الزامی است' },
    };
  }

  const normalizedId = identifier.trim().toLowerCase();
  const ipKey = `login-ip:${options.clientIp}`;
  // Independent of clientIp so distributed brute force across rotating IPs shares the same progressive cooldown
  const accountKey = `login-acct:${normalizedId}`;

  const { db, userRepo } = getServerContext();
  const ipStatus = loginIpLimiter.check(ipKey);
  const acctStatus = loginAccountLimiter.check(accountKey);
  if (!ipStatus.allowed || !acctStatus.allowed) {
    const retryAfter = Math.max(ipStatus.retryAfterSeconds, acctStatus.retryAfterSeconds, 2);
    notifyTelegramSuspiciousLogin(db, {
      identifier: normalizedId,
      clientIp: options.clientIp,
      userAgent: options.userAgent,
      reason: 'تلاش متوالی هنگام قفل موقت محدودیت نرخ ورود',
    });
    return {
      status: 429,
      headers: { 'Retry-After': String(retryAfter) },
      body: {
        error:
          'تعداد تلاش‌های ناموفق ورود بیش از حد مجاز است. لطفاً چند لحظه دیگر دوباره تلاش کنید.',
      },
    };
  }

  const userRecord = userRepo.findByIdentifier(identifier);
  const passwordValid = userRecord
    ? await verifyPassword(password, userRecord.passwordHash)
    : false;
  if (!userRecord || !passwordValid) {
    const nextIp = loginIpLimiter.record(ipKey);
    const nextAcct = loginAccountLimiter.recordFailure(accountKey);
    if (!nextIp.allowed || !nextAcct.allowed) {
      const retryAfter = Math.max(nextIp.retryAfterSeconds, nextAcct.retryAfterSeconds, 2);
      notifyTelegramSuspiciousLogin(db, {
        identifier: normalizedId,
        clientIp: options.clientIp,
        userAgent: options.userAgent,
        targetRole: userRecord?.role,
        reason: 'عبور از حد مجاز تلاش‌های ناموفق ورود (قفل موقت فعال شد)',
      });
      return {
        status: 429,
        headers: { 'Retry-After': String(retryAfter) },
        body: {
          error:
            'تعداد تلاش‌های ناموفق ورود بیش از حد مجاز است. لطفاً چند لحظه دیگر دوباره تلاش کنید.',
        },
      };
    }
    if (userRecord && userRecord.role !== 'customer') {
      notifyTelegramSuspiciousLogin(db, {
        identifier: normalizedId,
        clientIp: options.clientIp,
        userAgent: options.userAgent,
        targetRole: userRecord.role,
        reason: 'رمز عبور اشتباه برای حساب مدیریتی یا انبارداری',
      });
    }
    return {
      status: 401,
      body: { error: 'نام کاربری/ایمیل/شماره موبایل یا رمز عبور اشتباه است' },
    };
  }

  if (!userRecord.isActive) {
    return {
      status: 403,
      body: { error: 'حساب کاربری شما غیرفعال شده است. با پشتیبانی تماس بگیرید' },
    };
  }

  loginAccountLimiter.reset(accountKey);
  const publicUser = toPublicUser(userRecord);
  const token = signSessionToken(publicUser.id, publicUser.role);
  if (publicUser.role !== 'customer') {
    notifyTelegramSensitiveLogin(db, {
      user: publicUser,
      clientIp: options.clientIp,
      userAgent: options.userAgent,
    });
  }
  return {
    status: 200,
    body: { user: publicUser },
    sessionToken: token,
  };
}

export async function registerNewCustomer(options: {
  body: unknown;
  clientIp: string;
}): Promise<ServiceJsonResult<{ user?: UserProfile; error?: string; passwordErrors?: string[] }>> {
  const regLimit = registerIpLimiter.record(`register:${options.clientIp}`);
  if (!regLimit.allowed) {
    return {
      status: 429,
      headers: { 'Retry-After': String(regLimit.retryAfterSeconds) },
      body: {
        error:
          'تعداد درخواست‌های ثبت‌نام بیش از حد مجاز است. لطفاً چند دقیقه دیگر دوباره تلاش کنید.',
      },
    };
  }

  const { userRepo, settingsRepo } = getServerContext();
  const settings = settingsRepo.getSettings();
  if (!settings.allowRegistration) {
    return {
      status: 403,
      body: { error: 'ثبت‌نام کاربر جدید موقتاً غیرفعال شده است' },
    };
  }

  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const { username, email, fullName, phone, nationalCode, password, confirmPassword } = raw;

  const usernameCheck = validateUsername(typeof username === 'string' ? username : '');
  if (!usernameCheck.valid) {
    return { status: 400, body: { error: usernameCheck.error } };
  }

  const emailCheck = validateEmail(typeof email === 'string' ? email : '');
  if (!emailCheck.valid) {
    return { status: 400, body: { error: emailCheck.error } };
  }

  const cleanFullName = typeof fullName === 'string' ? fullName.trim() : '';
  if (cleanFullName.length < 2) {
    return { status: 400, body: { error: 'لطفاً نام و نام خانوادگی خود را وارد کنید' } };
  }

  const phoneCheck = validatePhone(typeof phone === 'string' ? phone : '');
  if (!phoneCheck.valid) {
    return { status: 400, body: { error: phoneCheck.error } };
  }

  const ncCheck = validateNationalCode(typeof nationalCode === 'string' ? nationalCode : '');
  if (!ncCheck.valid) {
    return { status: 400, body: { error: ncCheck.error } };
  }

  const pwCheck = validatePasswordStrength(typeof password === 'string' ? password : '');
  if (!pwCheck.valid) {
    return {
      status: 400,
      body: { error: pwCheck.errors[0], passwordErrors: pwCheck.errors },
    };
  }

  if (typeof confirmPassword === 'string' && password !== confirmPassword) {
    return { status: 400, body: { error: 'رمز عبور و تکرار آن یکسان نیستند' } };
  }

  if (userRepo.findByIdentifier(username as string)) {
    return { status: 409, body: { error: 'این نام کاربری قبلاً ثبت شده است' } };
  }
  if (userRepo.findByIdentifier(email as string)) {
    return { status: 409, body: { error: 'این ایمیل قبلاً ثبت شده است' } };
  }
  if (userRepo.findByPhone(phoneCheck.normalized)) {
    return { status: 409, body: { error: 'این شماره موبایل قبلاً ثبت شده است' } };
  }
  if (ncCheck.normalized && userRepo.findByNationalCode(ncCheck.normalized)) {
    return { status: 409, body: { error: 'این کد ملی قبلاً ثبت شده است' } };
  }

  const passwordHash = await hashPassword(password as string);
  const user = userRepo.create({
    username: username as string,
    email: email as string,
    fullName: cleanFullName,
    phone: phoneCheck.normalized,
    nationalCode: ncCheck.normalized,
    passwordHash,
    role: 'customer',
  });

  const token = signSessionToken(user.id, user.role);
  return {
    status: 201,
    body: { user },
    sessionToken: token,
  };
}

export async function bootstrapFirstAdmin(options: {
  body: unknown;
  clientIp: string;
  isLocalRequest?: boolean;
}): Promise<ServiceJsonResult<{ user?: UserProfile; error?: string; passwordErrors?: string[] }>> {
  const bootstrapLimit = registerIpLimiter.record(`bootstrap:${options.clientIp}`);
  if (!bootstrapLimit.allowed) {
    return {
      status: 429,
      headers: { 'Retry-After': String(bootstrapLimit.retryAfterSeconds) },
      body: {
        error: 'تعداد درخواست‌های راه‌اندازی بیش از حد مجاز است. کمی بعد دوباره تلاش کنید.',
      },
    };
  }

  const { userRepo } = getServerContext();
  if (userRepo.countAdmins() > 0) {
    return {
      status: 403,
      body: { error: 'حساب مدیر سایت قبلاً راه‌اندازی شده است' },
    };
  }

  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const { username, email, fullName, phone, nationalCode, password, confirmPassword } = raw;

  const usernameCheck = validateUsername(typeof username === 'string' ? username : '');
  if (!usernameCheck.valid) {
    return { status: 400, body: { error: usernameCheck.error } };
  }

  const emailCheck = validateEmail(typeof email === 'string' ? email : '');
  if (!emailCheck.valid) {
    return { status: 400, body: { error: emailCheck.error } };
  }

  const cleanFullName = typeof fullName === 'string' ? fullName.trim() : '';
  if (cleanFullName.length < 2) {
    return { status: 400, body: { error: 'نام و نام خانوادگی مدیر را وارد کنید' } };
  }

  let cleanPhone = '';
  if (typeof phone === 'string' && phone.trim()) {
    const phoneCheck = validatePhone(phone);
    if (!phoneCheck.valid) {
      return { status: 400, body: { error: phoneCheck.error } };
    }
    cleanPhone = phoneCheck.normalized;
  }

  const ncCheck = validateNationalCode(typeof nationalCode === 'string' ? nationalCode : '');
  if (!ncCheck.valid) {
    return { status: 400, body: { error: ncCheck.error } };
  }

  const pwCheck = validatePasswordStrength(typeof password === 'string' ? password : '');
  if (!pwCheck.valid) {
    return {
      status: 400,
      body: { error: pwCheck.errors[0], passwordErrors: pwCheck.errors },
    };
  }

  if (confirmPassword !== undefined && password !== confirmPassword) {
    return { status: 400, body: { error: 'رمز عبور و تکرار آن یکسان نیستند' } };
  }

  if (userRepo.findByIdentifier(username as string) || userRepo.findByIdentifier(email as string)) {
    return { status: 409, body: { error: 'نام کاربری یا ایمیل تکراری است' } };
  }
  if (cleanPhone && userRepo.findByPhone(cleanPhone)) {
    return { status: 409, body: { error: 'این شماره موبایل قبلاً ثبت شده است' } };
  }
  if (ncCheck.normalized && userRepo.findByNationalCode(ncCheck.normalized)) {
    return { status: 409, body: { error: 'این کد ملی قبلاً ثبت شده است' } };
  }

  const passwordHash = await hashPassword(password as string);
  const adminUser = userRepo.createFirstAdmin({
    username: username as string,
    email: email as string,
    fullName: cleanFullName,
    phone: cleanPhone,
    nationalCode: ncCheck.normalized,
    passwordHash,
  });

  if (!adminUser) {
    return { status: 403, body: { error: 'حساب مدیر سایت قبلاً راه‌اندازی شده است' } };
  }

  const token = signSessionToken(adminUser.id, adminUser.role);
  return {
    status: 201,
    body: { user: adminUser },
    sessionToken: token,
  };
}

export async function updateUserProfile(options: {
  userId: number;
  body: unknown;
}): Promise<ServiceJsonResult<{ user?: UserProfile | null; error?: string }>> {
  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const { fullName, phone, nationalCode, city, address, postalCode, currentPassword, newPassword } =
    raw;

  const cleanFullName = typeof fullName === 'string' ? fullName.trim() : '';
  if (cleanFullName.length < 2) {
    return { status: 400, body: { error: 'نام و نام خانوادگی باید حداقل ۲ کاراکتر باشد' } };
  }

  const { userRepo } = getServerContext();
  let nextPasswordHash: string | undefined;
  if (typeof newPassword === 'string' && newPassword.length > 0) {
    const existingRecord = userRepo.findById(options.userId);
    const matchesCurrent =
      existingRecord && typeof currentPassword === 'string'
        ? await verifyPassword(currentPassword, existingRecord.passwordHash)
        : false;
    if (!matchesCurrent) {
      return { status: 400, body: { error: 'رمز عبور فعلی صحیح نیست' } };
    }
    const pwCheck = validatePasswordStrength(newPassword);
    if (!pwCheck.valid) {
      return { status: 400, body: { error: pwCheck.errors[0] } };
    }
    nextPasswordHash = await hashPassword(newPassword);
  }

  let nextPhone = '';
  if (typeof phone === 'string' && phone.trim()) {
    const phoneCheck = validatePhone(phone);
    if (!phoneCheck.valid) {
      return { status: 400, body: { error: phoneCheck.error } };
    }
    const phoneOwner = userRepo.findByPhone(phoneCheck.normalized);
    if (phoneOwner && phoneOwner.id !== options.userId) {
      return { status: 409, body: { error: 'این شماره موبایل قبلاً در حساب دیگری ثبت شده است' } };
    }
    nextPhone = phoneCheck.normalized;
  }

  const ncCheck = validateNationalCode(typeof nationalCode === 'string' ? nationalCode : '');
  if (!ncCheck.valid) {
    return { status: 400, body: { error: ncCheck.error } };
  }
  if (ncCheck.normalized) {
    const ncOwner = userRepo.findByNationalCode(ncCheck.normalized);
    if (ncOwner && ncOwner.id !== options.userId) {
      return { status: 409, body: { error: 'این کد ملی قبلاً در حساب دیگری ثبت شده است' } };
    }
  }

  const updated = userRepo.updateProfile(options.userId, {
    fullName: cleanFullName,
    phone: nextPhone,
    nationalCode: ncCheck.normalized,
    city: typeof city === 'string' ? city.slice(0, 60) : '',
    address: typeof address === 'string' ? address.slice(0, 300) : '',
    postalCode: typeof postalCode === 'string' ? postalCode.slice(0, 20) : '',
    passwordHash: nextPasswordHash,
  });

  return { status: 200, body: { user: updated } };
}

export function listUserAddresses(userId: number): ServiceJsonResult<{ addresses: UserAddress[] }> {
  const { addressRepo } = getServerContext();
  return { status: 200, body: { addresses: addressRepo.listByUser(userId) } };
}

export function createUserAddress(options: {
  userId: number;
  body: unknown;
}): ServiceJsonResult<{ address?: UserAddress; addresses?: UserAddress[]; error?: string }> {
  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const { label, recipientName, phone, city, address, postalCode, isDefault } = raw;
  const cleanLabel = typeof label === 'string' ? label.trim() : '';
  const cleanRecipient = typeof recipientName === 'string' ? recipientName.trim() : '';
  const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
  const cleanCity = typeof city === 'string' ? city.trim() : '';
  const cleanAddress = typeof address === 'string' ? address.trim() : '';
  const cleanPostal = typeof postalCode === 'string' ? postalCode.trim() : '';

  if (
    cleanLabel.length < 2 ||
    cleanRecipient.length < 2 ||
    cleanPhone.length < 8 ||
    cleanCity.length < 2 ||
    cleanAddress.length < 6
  ) {
    return {
      status: 400,
      body: {
        error: 'لطفاً عنوان آدرس، نام تحویل‌گیرنده، شماره تماس، شهر و نشانی کامل را وارد کنید',
      },
    };
  }

  const { addressRepo } = getServerContext();
  const created = addressRepo.create({
    userId: options.userId,
    label: cleanLabel,
    recipientName: cleanRecipient,
    phone: cleanPhone,
    city: cleanCity,
    address: cleanAddress,
    postalCode: cleanPostal,
    isDefault: Boolean(isDefault),
  });

  return {
    status: 201,
    body: {
      address: created,
      addresses: addressRepo.listByUser(options.userId),
    },
  };
}

export function updateUserAddress(options: {
  userId: number;
  addressId: number;
  body: unknown;
}): ServiceJsonResult<{ address?: UserAddress; addresses?: UserAddress[]; error?: string }> {
  if (!Number.isInteger(options.addressId) || options.addressId <= 0) {
    return { status: 400, body: { error: 'شناسه آدرس نامعتبر است' } };
  }

  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const { label, recipientName, phone, city, address, postalCode, isDefault } = raw;
  const cleanLabel = typeof label === 'string' ? label.trim() : '';
  const cleanRecipient = typeof recipientName === 'string' ? recipientName.trim() : '';
  const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
  const cleanCity = typeof city === 'string' ? city.trim() : '';
  const cleanAddress = typeof address === 'string' ? address.trim() : '';
  const cleanPostal = typeof postalCode === 'string' ? postalCode.trim() : '';

  if (
    cleanLabel.length < 2 ||
    cleanRecipient.length < 2 ||
    cleanPhone.length < 8 ||
    cleanCity.length < 2 ||
    cleanAddress.length < 6
  ) {
    return { status: 400, body: { error: 'اطلاعات آدرس کامل نیست' } };
  }

  const { addressRepo } = getServerContext();
  const updated = addressRepo.update(options.userId, options.addressId, {
    label: cleanLabel,
    recipientName: cleanRecipient,
    phone: cleanPhone,
    city: cleanCity,
    address: cleanAddress,
    postalCode: cleanPostal,
    isDefault: isDefault !== undefined ? Boolean(isDefault) : undefined,
  });

  if (!updated) {
    return { status: 404, body: { error: 'آدرس مورد نظر یافت نشد' } };
  }

  return {
    status: 200,
    body: {
      address: updated,
      addresses: addressRepo.listByUser(options.userId),
    },
  };
}

export function setDefaultUserAddress(options: {
  userId: number;
  addressId: number;
}): ServiceJsonResult<{ address?: UserAddress; addresses?: UserAddress[]; error?: string }> {
  if (!Number.isInteger(options.addressId) || options.addressId <= 0) {
    return { status: 400, body: { error: 'شناسه آدرس نامعتبر است' } };
  }

  const { addressRepo } = getServerContext();
  const updated = addressRepo.setDefault(options.userId, options.addressId);
  if (!updated) {
    return { status: 404, body: { error: 'آدرس مورد نظر یافت نشد' } };
  }

  return {
    status: 200,
    body: {
      address: updated,
      addresses: addressRepo.listByUser(options.userId),
    },
  };
}

export function deleteUserAddress(options: {
  userId: number;
  addressId: number;
}): ServiceJsonResult<{ ok?: boolean; addresses?: UserAddress[]; error?: string }> {
  if (!Number.isInteger(options.addressId) || options.addressId <= 0) {
    return { status: 400, body: { error: 'شناسه آدرس نامعتبر است' } };
  }

  const { addressRepo } = getServerContext();
  const deleted = addressRepo.delete(options.userId, options.addressId);
  if (!deleted) {
    return { status: 404, body: { error: 'آدرس مورد نظر یافت نشد' } };
  }

  return {
    status: 200,
    body: {
      ok: true,
      addresses: addressRepo.listByUser(options.userId),
    },
  };
}
