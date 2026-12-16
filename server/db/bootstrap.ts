import { ENV } from '../config/env';
import { getDatabase } from './sqlite';
import { seedInitialData } from './seed';
import { SqliteAddressRepository } from '../repositories/address.repository';
import { SqliteAlertRepository } from '../repositories/alert.repository';
import { SqliteAuditRepository } from '../repositories/audit.repository';
import { SqliteBannerRepository } from '../repositories/banner.repository';
import { SqliteBookmarkRepository } from '../repositories/bookmark.repository';
import { SqliteCampaignRepository } from '../repositories/campaign.repository';
import { SqliteContactRepository } from '../repositories/contact.repository';
import { SqliteCouponRepository } from '../repositories/coupon.repository';
import { SqliteInventoryRepository } from '../repositories/inventory.repository';
import { SqliteOrderRepository } from '../repositories/order.repository';
import { SqliteProductRepository } from '../repositories/product.repository';
import { SqliteReturnRepository } from '../repositories/return.repository';
import { SqliteReviewRepository } from '../repositories/review.repository';
import { SqliteSettingsRepository } from '../repositories/settings.repository';
import { SqliteSupportRepository } from '../repositories/support.repository';
import { SqliteTaxonomyRepository } from '../repositories/taxonomy.repository';
import { SqliteUserRepository } from '../repositories/user.repository';

export interface ServerRepositories {
  db: ReturnType<typeof getDatabase>;
  userRepo: SqliteUserRepository;
  productRepo: SqliteProductRepository;
  reviewRepo: SqliteReviewRepository;
  bookmarkRepo: SqliteBookmarkRepository;
  orderRepo: SqliteOrderRepository;
  inventoryRepo: SqliteInventoryRepository;
  settingsRepo: SqliteSettingsRepository;
  taxonomyRepo: SqliteTaxonomyRepository;
  couponRepo: SqliteCouponRepository;
  contactRepo: SqliteContactRepository;
  addressRepo: SqliteAddressRepository;
  alertRepo: SqliteAlertRepository;
  campaignRepo: SqliteCampaignRepository;
  supportRepo: SqliteSupportRepository;
  bannerRepo: SqliteBannerRepository;
  auditRepo: SqliteAuditRepository;
  returnRepo: SqliteReturnRepository;
}

const globalForSeed = globalThis as typeof globalThis & {
  __avatechSeededPath?: string;
  __avatechRepos?: ServerRepositories;
  __avatechTelegramSynced?: boolean;
};

export function getServerContext(): ServerRepositories {
  const db = getDatabase();
  if (globalForSeed.__avatechSeededPath !== ENV.SQLITE_DB_PATH) {
    seedInitialData(db, { includeDemoData: ENV.NODE_ENV !== 'production' });
    globalForSeed.__avatechSeededPath = ENV.SQLITE_DB_PATH;
    globalForSeed.__avatechRepos = undefined;
  }

  if (!globalForSeed.__avatechRepos) {
    globalForSeed.__avatechRepos = {
      db,
      userRepo: new SqliteUserRepository(db),
      productRepo: new SqliteProductRepository(db),
      reviewRepo: new SqliteReviewRepository(db),
      bookmarkRepo: new SqliteBookmarkRepository(db),
      orderRepo: new SqliteOrderRepository(db),
      inventoryRepo: new SqliteInventoryRepository(db),
      settingsRepo: new SqliteSettingsRepository(db),
      taxonomyRepo: new SqliteTaxonomyRepository(db),
      couponRepo: new SqliteCouponRepository(db),
      contactRepo: new SqliteContactRepository(db),
      addressRepo: new SqliteAddressRepository(db),
      alertRepo: new SqliteAlertRepository(db),
      campaignRepo: new SqliteCampaignRepository(db),
      supportRepo: new SqliteSupportRepository(db),
      bannerRepo: new SqliteBannerRepository(db),
      auditRepo: new SqliteAuditRepository(db),
      returnRepo: new SqliteReturnRepository(db),
    };
  }

  if (
    !globalForSeed.__avatechTelegramSynced &&
    process.env.NODE_ENV !== 'test' &&
    process.env.DISABLE_TELEGRAM_POLLER !== '1' &&
    process.env.TELEGRAM_POLLER_MODE !== 'external' &&
    process.env.NEXT_PHASE !== 'phase-production-build'
  ) {
    globalForSeed.__avatechTelegramSynced = true;
    const tgRow = db
      .prepare('SELECT enabled, receive_mode FROM telegram_config WHERE id = 1')
      .get() as { enabled?: number; receive_mode?: string } | undefined;
    if (tgRow?.enabled === 1 && tgRow.receive_mode !== 'webhook') {
      queueMicrotask(() => {
        void import('../services/telegram-poller')
          .then(({ syncTelegramBackgroundWorker }) => {
            syncTelegramBackgroundWorker();
          })
          .catch(() => {});
      });
    }
  }

  return globalForSeed.__avatechRepos;
}
