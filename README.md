# آواتک (AvaTech)

فروشگاه تخصصی لپ‌تاپ، موبایل و تجهیزات جانبی با معماری **Next.js 16 (App Router)** و پایگاه‌داده **SQLite** (`node:sqlite`).

## ویژگی‌های کلیدی
- رندر سمت سرور (SSR) در صفحات عمومی (`/`, `/shop`, `/category/[slug]`, `/product/[slug]`, `/deals`, `/compare`) همراه با متادیتای کانونیکال، اسکیماهای JSON-LD و Revalidation خودکار (ISR)
- بهینه‌سازی تصاویر با `next/image` (فرمت‌های AVIF و WebP) برای دارایی‌های محلی و تصاویر آپلودشده (`/uploads/...`) همراه با تبدیل خودکار تصاویر آپلودی به WebP در سرور
- صفحه‌بندی، فیلتر امتیاز و مرتب‌سازی دیدگاه‌های محصول روی سرور و API
- سیستم مرجوعی، ثبت ایراد کالا، بررسی گارانتی و تاریخچه خدمات پس از فروش با گردش‌کار کامل مشتری و ادمین/انباردار
- کنترل دسترسی مبتنی بر نقش (`admin`, `warehouse_keeper`, `customer`)، محدودیت نرخ ورود بر اساس IP و شناسه حساب، محافظت CSRF و کوکی‌های `HttpOnly`

## پیش‌نیازها
- **Bun 1.2+** (به‌عنوان Package Manager اصلی پروژه همراه با `bun.lock`)
- **Node.js 22+** (برای اجرای `next` و `tsx --test`)

## راه‌اندازی محلی
1. نصب وابستگی‌ها:
   ```bash
   bun install
   ```
2. کپی نمونه متغیرهای محیطی:
   ```bash
   cp .env.example .env
   ```
3. اجرای محیط توسعه روی پورت ۳۰۰۰:
   ```bash
   bun run dev
   ```

## دستورات اصلی
- `bun run dev` — اجرای سرور توسعه
- `bun run build` — بیلد نسخه تولید Next.js
- `bun run analyze` — تولید گزارش تحلیل Bundle با `@next/bundle-analyzer`
- `bun run start` — اجرای نسخه بیلدشده روی پورت ۳۰۰۰
- `bun run lint` — بررسی کد با ESLint و قوانین Next.js
- `bun run typecheck` — بررسی TypeScript در حالت strict
- `bun run format:check` — بررسی قالب‌بندی کد با Prettier
- `bun run test` — اجرای تست‌های واحد

## متغیرهای محیطی
- `SESSION_SECRET` — کلید امضای توکن نشست (حداقل ۳۲ کاراکتر؛ در اجرای محیط Production اجباری است)
- `APP_URL` — نشانی دامنه اصلی اپلیکیشن (در اجرای محیط Production برای Metadata و لینک‌های کانونیکال اجباری است)
- `SQLITE_DB_PATH` — مسیر فایل پایگاه‌داده SQLite (پیش‌فرض: `data/store.sqlite`)
- `IMAGE_ALLOWED_HOSTS` — فهرست اختیاری دامنه‌های HTTPS مجاز برای بهینه‌سازی تصاویر خارجی (جداشده با کاما)
