import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  ReplyTemplate,
  getCachedReplyTemplates,
  listReplyTemplates,
  createReplyTemplate,
  updateReplyTemplate,
  deleteReplyTemplate,
} from '../lib/api';

/** Live list of the store's saved replies, shared by every component that shows them. */
export function useReplyTemplates() {
  const [templates, setTemplates] = useState<ReplyTemplate[]>(() => getCachedReplyTemplates() ?? []);
  const [loaded, setLoaded] = useState(() => getCachedReplyTemplates() !== null);
  useEffect(() => {
    const onUpdate = (e: Event) => {
      setTemplates(((e as CustomEvent).detail as ReplyTemplate[] | null) ?? []);
      setLoaded(true);
    };
    window.addEventListener('remlin_templates_updated', onUpdate);
    if (getCachedReplyTemplates() === null) {
      listReplyTemplates().catch((err) => {
        console.error('Failed to load templates:', err);
        setLoaded(true);
      });
    }
    return () => window.removeEventListener('remlin_templates_updated', onUpdate);
  }, []);
  return { templates, loaded };
}

/** "{name}" in a template becomes the customer's first name. */
export function fillTemplate(body: string, customerName?: string) {
  const first = (customerName || '').trim().split(/\s+/)[0];
  const name = first && first !== 'New' ? first : '';
  return body
    .replace(/\{name\}/gi, name)
    // Tidy the gap left when there's no name ("Hi , thanks" → "Hi, thanks"); keep line breaks.
    .replace(/[ \t]+([,!.?])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

interface ReplyTemplatePickerProps {
  query: string;
  onQueryChange: (q: string) => void;
  customerName?: string;
  onInsert: (text: string) => void;
  onClose: () => void;
}

const inputClass =
  'w-full bg-[#161618] border border-white/[0.08] px-3 py-2 font-sans text-xs text-white placeholder-white/30 focus:border-white/25 transition-all outline-none rounded-lg';

export default function ReplyTemplatePicker({ query, onQueryChange, customerName, onInsert, onClose }: ReplyTemplatePickerProps) {
  const { templates, loaded } = useReplyTemplates();
  const [editing, setEditing] = useState<ReplyTemplate | 'new' | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter((t) => t.title.toLowerCase().includes(q) || t.body.toLowerCase().includes(q));
  }, [templates, query]);

  useEffect(() => setHighlight(0), [query]);

  // Close on outside click / Escape; arrow keys + Enter pick while the list is showing.
  useEffect(() => {
    const onPointer = (e: MouseEvent) => {
      const target = e.target as Element;
      // The composer's own toggle button handles open/close itself.
      if (target.closest?.('[data-template-toggle]')) return;
      if (rootRef.current && !rootRef.current.contains(target)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (editing) setEditing(null);
        else onClose();
        return;
      }
      if (editing || filtered.length === 0) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlight((h) => (h + 1) % filtered.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlight((h) => (h - 1 + filtered.length) % filtered.length);
      } else if (e.key === 'Enter' && query) {
        // Only when the merchant is searching via "/…" — a bare Enter should still send.
        e.preventDefault();
        e.stopPropagation();
        onInsert(fillTemplate(filtered[highlight].body, customerName));
      }
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [editing, filtered, highlight, query, customerName, onClose, onInsert]);

  const startEdit = (t: ReplyTemplate | 'new') => {
    setEditing(t);
    setTitle(t === 'new' ? '' : t.title);
    setBody(t === 'new' ? '' : t.body);
    setError('');
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      if (editing === 'new') await createReplyTemplate({ title, body });
      else if (editing) await updateReplyTemplate(editing.id, { title, body });
      setEditing(null);
    } catch (err: any) {
      setError(err.message || 'Could not save the template.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (t: ReplyTemplate) => {
    if (!window.confirm(`Delete the template "${t.title}"?`)) return;
    try {
      await deleteReplyTemplate(t.id);
    } catch (err: any) {
      setError(err.message || 'Could not delete the template.');
    }
  };

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label="Reply templates"
      className="absolute bottom-full left-2 right-2 sm:left-4 sm:right-auto sm:w-[420px] mb-2 bg-[#181a20] border border-white/15 rounded-2xl shadow-[0_10px_30px_rgba(0,0,0,0.6)] z-50 overflow-hidden font-sans text-xs flex flex-col max-h-[min(420px,60vh)]"
    >
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/10">
        <span className="font-bold text-[11px] uppercase tracking-wider text-white/70">
          {editing ? (editing === 'new' ? 'New template' : 'Edit template') : 'Quick replies'}
        </span>
        <button type="button" onClick={onClose} aria-label="Close templates" className="p-1 text-white/50 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer">
          <X className="h-4 w-4" />
        </button>
      </div>

      {editing ? (
        <form onSubmit={save} className="p-3.5 flex flex-col gap-2.5 overflow-y-auto">
          {error && (
            <div role="alert" className="bg-[#ea4335]/10 border border-[#ea4335]/20 text-[#ea4335] text-[11px] p-2 rounded text-center">{error}</div>
          )}
          <input
            autoFocus
            value={title}
            maxLength={60}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title, e.g. Delivery charge"
            className={inputClass}
          />
          <textarea
            value={body}
            maxLength={1000}
            rows={5}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Hi {name}! Delivery inside Dhaka is 60 tk, outside Dhaka 120 tk."
            className={`${inputClass} resize-none leading-relaxed`}
          />
          <p className="text-[10.5px] text-white/40">Tip: <code className="text-white/60">{'{name}'}</code> is replaced with the customer's first name.</p>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setEditing(null)} className="btn-glass px-3 py-1.5 text-xs cursor-pointer">Cancel</button>
            <button type="submit" disabled={saving || !title.trim() || !body.trim()} className="btn-accent px-3 py-1.5 text-xs cursor-pointer disabled:opacity-50">
              {saving ? 'Saving…' : 'Save template'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="px-3.5 pt-2.5 pb-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-white/35 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder="Search templates…"
                className={`${inputClass} pl-8`}
              />
            </div>
          </div>
          {error && (
            <div role="alert" className="mx-3.5 mb-2 bg-[#ea4335]/10 border border-[#ea4335]/20 text-[#ea4335] text-[11px] p-2 rounded text-center">{error}</div>
          )}
          <ul className="overflow-y-auto flex-1 min-h-0 py-1">
            {!loaded && <li className="px-4 py-3 text-white/40">Loading…</li>}
            {loaded && templates.length === 0 && (
              <li className="px-4 py-4 text-white/55 leading-relaxed">
                Save answers you type often — delivery charges, payment options, return policy — and insert them in one click.
              </li>
            )}
            {loaded && templates.length > 0 && filtered.length === 0 && (
              <li className="px-4 py-3 text-white/40">No templates match “{query}”.</li>
            )}
            {filtered.map((t, i) => (
              <li key={t.id} className={`group flex items-start gap-2 px-2 ${i === highlight ? 'bg-white/[0.07]' : ''}`}>
                <button
                  type="button"
                  onMouseEnter={() => setHighlight(i)}
                  onClick={() => onInsert(fillTemplate(t.body, customerName))}
                  className="flex-1 min-w-0 text-left px-2 py-2 cursor-pointer"
                >
                  <span className="block font-semibold text-white truncate">{t.title}</span>
                  <span className="block text-white/50 truncate mt-0.5">{t.body}</span>
                </button>
                <div className="flex items-center gap-0.5 py-2 opacity-60 group-hover:opacity-100 shrink-0">
                  <button type="button" onClick={() => startEdit(t)} aria-label={`Edit ${t.title}`} className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 cursor-pointer">
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => remove(t)} aria-label={`Delete ${t.title}`} className="p-1.5 rounded-lg text-white/60 hover:text-red-300 hover:bg-red-500/15 cursor-pointer">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <div className="border-t border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-[10.5px] text-white/35 hidden sm:inline">Type <code className="text-white/55">/</code> in the message box to search</span>
            <button type="button" onClick={() => startEdit('new')} className="btn-glass px-3 py-1.5 text-xs cursor-pointer flex items-center gap-1.5 ml-auto">
              <Plus className="h-3.5 w-3.5" /> New template
            </button>
          </div>
        </>
      )}
    </div>
  );
}
