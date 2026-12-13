# آواتک (AvaTech)

فروشگاه تخصصی لپ‌تاپ، موبایل و تجهیزات جانبی با معماری **Next.js 16 (App Router)** و پایگاه‌داده **SQLite** (`node:sqlite`).

## ویژگی‌های کلیدی
- رندر سمت سرور (SSR) در صفحات عمومی (`/`, `/shop`, `/category/[slug]`, `/product/[slug]`, `/deals`, `/compare`) همراه با متادیتا، اسکیماهای JSON-LD و Revalidation خودکار (ISR)
- بهینه‌سازی تصاویر با `next/image` (فرمت‌های مدرن AVIF و WebP) از مسیر یکپارچه `public/assets/images/`
- پنل مدیریت و پنل انبارداری اختصاصی با کنترل دسترسی مبتنی بر نقش (`admin`, `warehouse_keeper`, `customer`)
- امنیت لایه API شامل محدودسازی نرخ درخواست‌های ورود بر اساس IP، تأخیر افزایشی مستقل از IP روی شناسه حساب، محافظت CSRF مبتنی بر Origin، کوکی‌های `HttpOnly` و کنترل حجم ورودی

## پیش‌نیازها
- Node.js 22+
- npm 10+

## راه‌اندازی محلی
1. نصب وابستگی‌ها:
   ```bash
   npm install
   ```
2. کپی نمونه متغیرهای محیطی:
   ```bash
   cp .env.example .env
   ```
3. اجرای محیط توسعه روی پورت ۳۰۰۰:
   ```bash
   npm run dev
   ```

## دستورات اصلی
- `npm run dev` — اجرای سرور توسعه
- `npm run build` — بیلد نسخه تولید Next.js
- `npm run start` — اجرای نسخه بیلدشده روی پورت ۳۰۰۰
- `npm run lint` — بررسی کد با ESLint و قوانین Next.js
- `npm run typecheck` — بررسی TypeScript در حالت strict
- `npm run format:check` — بررسی قالب‌بندی کد با Prettier
- `npm test` — اجرای تست‌های واحد

## متغیرهای محیطی
- `SESSION_SECRET` — کلید امضای توکن نشست (در اجرای محیط Production اجباری است؛ در صورت نبود آن برنامه اجرا نمی‌شود)
- `APP_URL` — نشانی دامنه اصلی اپلیکیشن (در اجرای محیط Production برای Metadata و لینک‌های کانونیکال اجباری است)
- `SQLITE_DB_PATH` — مسیر فایل پایگاه‌داده SQLite (پیش‌فرض: `data/store.sqlite`)
