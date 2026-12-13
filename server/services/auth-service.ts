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
import type { UserProfile } from '../../src/shared/types';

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

export function loginWithCredentials(options: {
  body: unknown;
  clientIp: string;
}): ServiceJsonResult<{ user?: UserProfile; error?: string }> {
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

  const ipStatus = loginIpLimiter.check(ipKey);
  const acctStatus = loginAccountLimiter.check(accountKey);
  if (!ipStatus.allowed || !acctStatus.allowed) {
    const retryAfter = Math.max(ipStatus.retryAfterSeconds, acctStatus.retryAfterSeconds, 2);
    return {
      status: 429,
      headers: { 'Retry-After': String(retryAfter) },
      body: {
        error:
          'تعداد تلاش‌های ناموفق ورود بیش از حد مجاز است. لطفاً چند لحظه دیگر دوباره تلاش کنید.',
      },
    };
  }

  const { userRepo } = getServerContext();
  const userRecord = userRepo.findByIdentifier(identifier);
  if (!userRecord || !verifyPassword(password, userRecord.passwordHash)) {
    const nextIp = loginIpLimiter.record(ipKey);
    const nextAcct = loginAccountLimiter.recordFailure(accountKey);
    if (!nextIp.allowed || !nextAcct.allowed) {
      const retryAfter = Math.max(nextIp.retryAfterSeconds, nextAcct.retryAfterSeconds, 2);
      return {
        status: 429,
        headers: { 'Retry-After': String(retryAfter) },
        body: {
          error:
            'تعداد تلاش‌های ناموفق ورود بیش از حد مجاز است. لطفاً چند لحظه دیگر دوباره تلاش کنید.',
        },
      };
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
  return {
    status: 200,
    body: { user: publicUser },
    sessionToken: token,
  };
}

export function registerNewCustomer(options: {
  body: unknown;
  clientIp: string;
}): ServiceJsonResult<{ user?: UserProfile; error?: string; passwordErrors?: string[] }> {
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

  const passwordHash = hashPassword(password as string);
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
