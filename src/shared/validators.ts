export interface PasswordStrengthResult {
  valid: boolean;
  checks: {
    minLength: boolean;
    hasLowercase: boolean;
    hasUppercase: boolean;
    hasDigit: boolean;
  };
  errors: string[];
}

export function validatePasswordStrength(password: string): PasswordStrengthResult {
  const value = typeof password === 'string' ? password : '';
  const checks = {
    minLength: value.length >= 8,
    hasLowercase: /[a-z]/.test(value),
    hasUppercase: /[A-Z]/.test(value),
    hasDigit: /[0-9]/.test(value),
  };

  const errors: string[] = [];
  if (!checks.minLength) {
    errors.push('رمز عبور باید حداقل ۸ کاراکتر باشد');
  }
  if (!checks.hasLowercase) {
    errors.push('رمز عبور باید حداقل شامل یک حرف کوچک انگلیسی (a-z) باشد');
  }
  if (!checks.hasUppercase) {
    errors.push('رمز عبور باید حداقل شامل یک حرف بزرگ انگلیسی (A-Z) باشد');
  }
  if (!checks.hasDigit) {
    errors.push('رمز عبور باید حداقل شامل یک عدد (0-9) باشد');
  }

  return {
    valid: errors.length === 0,
    checks,
    errors,
  };
}

export function validateUsername(username: string): { valid: boolean; error?: string } {
  const clean = (username || '').trim();
  if (clean.length < 3 || clean.length > 32) {
    return { valid: false, error: 'نام کاربری باید بین ۳ تا ۳۲ کاراکتر باشد' };
  }
  if (!/^[a-zA-Z0-9_.-]+$/.test(clean)) {
    return {
      valid: false,
      error: 'نام کاربری فقط می‌تواند شامل حروف انگلیسی، اعداد و _ . - باشد',
    };
  }
  return { valid: true };
}

export function validateEmail(email: string): { valid: boolean; error?: string } {
  const clean = (email || '').trim().toLowerCase();
  if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    return { valid: false, error: 'لطفاً یک ایمیل معتبر وارد کنید' };
  }
  return { valid: true };
}

export function toAsciiDigits(input: string): string {
  return (input || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

export function normalizePhone(phone: string): string {
  const ascii = toAsciiDigits(phone).replace(/[\s\-().]+/g, '');
  if (ascii.startsWith('+98') && ascii.length === 13) {
    return `0${ascii.slice(3)}`;
  }
  if (ascii.startsWith('0098') && ascii.length === 14) {
    return `0${ascii.slice(4)}`;
  }
  if (ascii.startsWith('98') && ascii.length === 12) {
    return `0${ascii.slice(2)}`;
  }
  if (/^9\d{9}$/.test(ascii)) {
    return `0${ascii}`;
  }
  return ascii;
}

export function validatePhone(phone: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = normalizePhone(phone);
  if (!/^09\d{9}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'شماره موبایل معتبر وارد کنید (مثلاً 09123456789)',
    };
  }
  return { valid: true, normalized };
}

export function normalizeNationalCode(nationalCode: string): string {
  return toAsciiDigits(nationalCode || '').replace(/[\s-]+/g, '');
}

export function validateNationalCode(
  nationalCode: string,
  options: { required?: boolean } = {}
): { valid: boolean; normalized: string; error?: string } {
  const normalized = normalizeNationalCode(nationalCode);
  if (!normalized) {
    if (options.required) {
      return {
        valid: false,
        normalized: '',
        error: 'لطفاً کد ملی ۱۰ رقمی خود را وارد کنید',
      };
    }
    return { valid: true, normalized: '' };
  }

  if (!/^\d{10}$/.test(normalized) || /^(\d)\1{9}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'کد ملی معتبر نیست (کد ملی ۱۰ رقمی صحیح وارد کنید)',
    };
  }

  let sum = 0;
  for (let i = 0; i < 9; i += 1) {
    sum += Number(normalized[i]) * (10 - i);
  }
  const rem = sum % 11;
  const checkDigit = Number(normalized[9]);
  const isValidChecksum = (rem < 2 && checkDigit === rem) || (rem >= 2 && checkDigit === 11 - rem);

  if (!isValidChecksum) {
    return {
      valid: false,
      normalized,
      error: 'کد ملی معتبر نیست (کد ملی ۱۰ رقمی صحیح وارد کنید)',
    };
  }

  return { valid: true, normalized };
}

export function sanitizeProsConsList(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 120);
    if (!trimmed) continue;
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
    if (result.length >= 8) break;
  }
  return result;
}

export interface ReviewInputPayload {
  rating: number;
  title?: string;
  comment: string;
  pros?: string[];
  cons?: string[];
}

export function validateReviewInput(input: ReviewInputPayload): {
  valid: boolean;
  error?: string;
  normalized: {
    rating: number;
    title: string;
    comment: string;
    pros: string[];
    cons: string[];
  };
} {
  const rating = Number(input.rating);
  if (!Number.isFinite(rating) || rating < 0 || rating > 5) {
    return {
      valid: false,
      error: 'امتیاز محصول باید عددی بین ۰ تا ۵ باشد',
      normalized: { rating: 0, title: '', comment: '', pros: [], cons: [] },
    };
  }

  const roundedRating = Math.round(rating * 10) / 10;
  const comment = typeof input.comment === 'string' ? input.comment.trim() : '';
  if (comment.length < 5) {
    return {
      valid: false,
      error: 'متن نظر باید حداقل ۵ کاراکتر باشد',
      normalized: { rating: roundedRating, title: '', comment: '', pros: [], cons: [] },
    };
  }

  const title = typeof input.title === 'string' ? input.title.trim().slice(0, 120) : '';
  const pros = sanitizeProsConsList(input.pros);
  const cons = sanitizeProsConsList(input.cons);

  return {
    valid: true,
    normalized: {
      rating: roundedRating,
      title,
      comment: comment.slice(0, 1500),
      pros,
      cons,
    },
  };
}

export function isSafeAssetUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
