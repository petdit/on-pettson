// The app's user-template store (AsyncStorage repository). Tests build their own with createTemplateStore.

import type { Template } from '@/data/templates';
import { createTemplateStore } from '@/state/template-store';
import { repository } from '@/storage/async-storage-repository';
import { generateInstallId } from '@/storage/install-id';

export const useTemplateStore = createTemplateStore({ repo: repository, makeId: () => generateInstallId() });

/** App start: reads the saved user templates once per JS runtime. */
export function startTemplates(): Promise<void> {
  return useTemplateStore.getState().hydrate();
}

/** User-created templates (empty until the saved ones are read). */
export function useUserTemplates(): readonly Template[] {
  return useTemplateStore((s) => s.templates);
}
