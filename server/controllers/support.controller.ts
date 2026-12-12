import { Router } from '../next/mini-router';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import { SqliteSupportRepository } from '../repositories/support.repository';

export function createSupportRouter(supportRepo: SqliteSupportRepository): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/my', (req: AuthenticatedRequest, res) => {
    const tickets = supportRepo.listByUser(req.user!.id);
    res.json({ tickets });
  });

  router.post('/', (req: AuthenticatedRequest, res) => {
    const { subject, message } = req.body || {};
    const cleanSubject = typeof subject === 'string' ? subject.trim() : '';
    const cleanMessage = typeof message === 'string' ? message.trim() : '';

    if (cleanSubject.length < 3 || cleanSubject.length > 140) {
      res.status(400).json({ error: 'موضوع پیام باید بین ۳ تا ۱۴۰ کاراکتر باشد' });
      return;
    }
    if (cleanMessage.length < 5 || cleanMessage.length > 2500) {
      res.status(400).json({ error: 'متن پیام باید حداقل ۵ کاراکتر باشد' });
      return;
    }

    const ticket = supportRepo.create({
      userId: req.user!.id,
      subject: cleanSubject,
      message: cleanMessage,
    });

    res.status(201).json({ ticket });
  });

  router.post('/mark-read', (req: AuthenticatedRequest, res) => {
    supportRepo.markUserRepliesRead(req.user!.id);
    res.json({ ok: true });
  });

  return router;
}
