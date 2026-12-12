import { Router } from '../next/mini-router';
import { SqliteContactRepository } from '../repositories/contact.repository';
import { SqliteTaxonomyRepository } from '../repositories/taxonomy.repository';
import { SqliteCampaignRepository } from '../repositories/campaign.repository';
import { SqliteBannerRepository } from '../repositories/banner.repository';
import { validateEmail } from '../../src/shared/validators';

export function createPublicRouter(
  taxonomyRepo: SqliteTaxonomyRepository,
  contactRepo: SqliteContactRepository,
  campaignRepo: SqliteCampaignRepository,
  bannerRepo?: SqliteBannerRepository
): Router {
  const router = Router();

  router.get('/taxonomy', (_req, res) => {
    res.json({
      categories: taxonomyRepo.listCategories(false),
      brands: taxonomyRepo.listBrands(false),
      specOptions: taxonomyRepo.listSpecOptions(),
    });
  });

  router.get('/campaigns', (_req, res) => {
    res.json({ campaigns: campaignRepo.listActive() });
  });

  router.get('/banners', (_req, res) => {
    res.json({ banners: bannerRepo ? bannerRepo.listActive() : [] });
  });

  router.post('/contact', (req, res) => {
    const { name, email, phone, subject, message } = req.body || {};
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanSubject = typeof subject === 'string' ? subject.trim() : '';
    const cleanMessage = typeof message === 'string' ? message.trim() : '';

    if (cleanName.length < 2) {
      res.status(400).json({ error: 'لطفاً نام خود را وارد کنید' });
      return;
    }
    const emailCheck = validateEmail(email);
    if (!emailCheck.valid) {
      res.status(400).json({ error: emailCheck.error });
      return;
    }
    if (cleanSubject.length < 3 || cleanMessage.length < 10) {
      res.status(400).json({ error: 'موضوع و متن پیام باید کامل نوشته شود' });
      return;
    }

    const saved = contactRepo.create({
      name: cleanName,
      email,
      phone: typeof phone === 'string' ? phone : '',
      subject: cleanSubject,
      message: cleanMessage,
    });

    res.status(201).json({ message: saved });
  });

  return router;
}
