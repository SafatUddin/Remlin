import express from 'express';
import { prisma } from '../db';
import { requireAuth, AuthedRequest } from '../auth';
import { requireProfileComplete } from '../profileCompletion';

// Saved replies ("quick-reply templates") a merchant inserts into the Inbox composer.
// Scoped to the authenticated merchant's store on every route.

const MAX_TEMPLATES_PER_STORE = 100;
const MAX_TITLE_LENGTH = 60;
const MAX_BODY_LENGTH = 1000;
const CONTROL_CHARS_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/;

function parseTemplateInput(body: unknown): { title: string; body: string } | { error: string } {
  const input = (body ?? {}) as { title?: unknown; body?: unknown };
  if (typeof input.title !== 'string' || typeof input.body !== 'string') {
    return { error: 'Title and message are required.' };
  }
  const title = input.title.trim();
  const text = input.body.trim();
  if (!title || !text) return { error: 'Title and message are required.' };
  if (title.length > MAX_TITLE_LENGTH) return { error: `Title must be ${MAX_TITLE_LENGTH} characters or fewer.` };
  if (text.length > MAX_BODY_LENGTH) return { error: `Message must be ${MAX_BODY_LENGTH} characters or fewer.` };
  // Newlines/tabs are fine in a message body; other control characters are not.
  if (CONTROL_CHARS_RE.test(title) || CONTROL_CHARS_RE.test(text.replace(/[\n\t\r]/g, ''))) {
    return { error: 'Template contains invalid characters.' };
  }
  return { title, body: text };
}

const toPublicTemplate = (t: { id: string; title: string; body: string; updatedAt: Date }) => ({
  id: t.id,
  title: t.title,
  body: t.body,
  updatedAt: t.updatedAt.toISOString(),
});

export function createReplyTemplatesRouter(): express.Router {
  const router = express.Router();
  const guard = [requireAuth, requireProfileComplete] as const;

  router.get('/api/reply-templates', ...guard, async (req: AuthedRequest, res) => {
    try {
      const templates = await prisma.replyTemplate.findMany({
        where: { storeId: req.auth!.storeId },
        orderBy: { title: 'asc' },
      });
      res.json(templates.map(toPublicTemplate));
    } catch (err: any) {
      console.error('List reply templates error:', err?.message);
      res.status(500).json({ error: 'Failed to load templates' });
    }
  });

  router.post('/api/reply-templates', ...guard, async (req: AuthedRequest, res) => {
    try {
      const parsed = parseTemplateInput(req.body);
      if ('error' in parsed) return res.status(400).json({ error: parsed.error });
      const storeId = req.auth!.storeId;
      const count = await prisma.replyTemplate.count({ where: { storeId } });
      if (count >= MAX_TEMPLATES_PER_STORE) {
        return res.status(400).json({ error: `You can save up to ${MAX_TEMPLATES_PER_STORE} templates.` });
      }
      const created = await prisma.replyTemplate.create({ data: { storeId, ...parsed } });
      res.status(201).json(toPublicTemplate(created));
    } catch (err: any) {
      console.error('Create reply template error:', err?.message);
      res.status(500).json({ error: 'Failed to save template' });
    }
  });

  router.put('/api/reply-templates/:id', ...guard, async (req: AuthedRequest, res) => {
    try {
      const parsed = parseTemplateInput(req.body);
      if ('error' in parsed) return res.status(400).json({ error: parsed.error });
      // updateMany scoped by storeId: another store's template id simply matches nothing.
      const { count } = await prisma.replyTemplate.updateMany({
        where: { id: req.params.id, storeId: req.auth!.storeId },
        data: parsed,
      });
      if (count === 0) return res.status(404).json({ error: 'Template not found' });
      const updated = await prisma.replyTemplate.findUnique({ where: { id: req.params.id } });
      res.json(toPublicTemplate(updated!));
    } catch (err: any) {
      console.error('Update reply template error:', err?.message);
      res.status(500).json({ error: 'Failed to save template' });
    }
  });

  router.delete('/api/reply-templates/:id', ...guard, async (req: AuthedRequest, res) => {
    try {
      const { count } = await prisma.replyTemplate.deleteMany({
        where: { id: req.params.id, storeId: req.auth!.storeId },
      });
      if (count === 0) return res.status(404).json({ error: 'Template not found' });
      res.json({ success: true });
    } catch (err: any) {
      console.error('Delete reply template error:', err?.message);
      res.status(500).json({ error: 'Failed to delete template' });
    }
  });

  return router;
}
