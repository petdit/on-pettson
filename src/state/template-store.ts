import { create, type StoreApi, type UseBoundStore } from 'zustand';

import { STORAGE_KEYS } from '@/config/storageKeys';
import type { Template } from '@/data/templates';
import { buildUserTemplate, parseUserTemplates, validateDraft, type TemplateDraft, type TemplateError } from '@/domain/userTemplates';
import type { Repository } from '@/storage/repository';

export interface TemplateStoreDeps {
  readonly repo: Repository;
  /** New template ids are `user-<makeId()>`, so they never collide with a built-in id. */
  readonly makeId: () => string;
}

/** `save_failed`: the repository write failed; nothing was kept (memory matches storage). */
export type TemplateSaveError = TemplateError | 'unknown_template' | 'save_failed';

export type TemplateSaveResult =
  | { readonly ok: true; readonly template: Template }
  | { readonly ok: false; readonly errors: readonly TemplateSaveError[] };

export interface TemplateStoreState {
  /** User-created templates, in creation order. Built-ins live in src/data/templates.ts. */
  readonly templates: readonly Template[];
  /** True once the saved templates have been read (hydrate). */
  readonly hydrated: boolean;
  /** Read the saved templates (once; later calls return the same promise). */
  hydrate(): Promise<void>;
  /**
   * Create a template from a draft, or replace the one with `id` (same id, same position), and
   * save the list. Waits for hydrate first, so a save never drops saved templates.
   */
  save(draft: TemplateDraft, id?: string): Promise<TemplateSaveResult>;
}

export type TemplateStore = UseBoundStore<StoreApi<TemplateStoreState>>;

/** User templates, persisted through the repository as one JSON array. */
export function createTemplateStore(deps: TemplateStoreDeps): TemplateStore {
  let hydrating: Promise<void> | null = null;
  let writes: Promise<void> = Promise.resolve();

  return create<TemplateStoreState>()((set, get) => ({
    templates: [],
    hydrated: false,
    hydrate: () => {
      hydrating ??= (async () => {
        const raw = await deps.repo.getItem(STORAGE_KEYS.userTemplates);
        set({ templates: parseUserTemplates(raw), hydrated: true });
      })();
      return hydrating;
    },
    save: async (draft, id) => {
      await get().hydrate();
      const errors = validateDraft(draft);
      if (errors.length > 0) return { ok: false, errors };
      const list = get().templates;
      if (id !== undefined && !list.some((t) => t.id === id)) return { ok: false, errors: ['unknown_template'] };
      const template = buildUserTemplate(draft, id ?? `user-${deps.makeId()}`);
      const next = id === undefined ? [...list, template] : list.map((t) => (t.id === id ? template : t));
      set({ templates: next });
      const write = writes.then(() => deps.repo.setItem(STORAGE_KEYS.userTemplates, JSON.stringify(next)));
      writes = write.catch(() => undefined); // the queue survives a failed write
      try {
        await write;
      } catch (err: unknown) {
        console.error('saving templates failed', err);
        // Undo in memory unless a later save already replaced the list.
        if (get().templates === next) set({ templates: list });
        return { ok: false, errors: ['save_failed'] };
      }
      return { ok: true, template };
    },
  }));
}
