/// <reference types="vite/client" />

declare module 'virtual:shared-budget' {
  import type { createClient } from '@supabase/supabase-js';

  export function startBudget(
    supabase: { createClient: typeof createClient } | undefined,
  ): { moveYear(step: number): void; editCell(button: HTMLButtonElement): boolean };
}
