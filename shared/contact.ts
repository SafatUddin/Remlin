// Single source of truth for how people reach Remlin. Imported by both the React app
// and the server-rendered legal pages so the address can never drift between them.
export const CONTACT_EMAIL = 'contact@remlin.app';

export const contactMailto = (subject?: string) =>
  `mailto:${CONTACT_EMAIL}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`;
