/// <reference types="vite/client" />

declare module 'virtual:shared-budget' {
  import type { createClient } from '@supabase/supabase-js';
  import type { ImportLot, ImportPreview } from './import-lot';

  export interface BudgetOverview {
    year: number;
    selectedMonth: number;
    months: {
      income: number;
      expenses: number;
      categories: { name: string; amount: number }[];
    }[];
  }

  export function startBudget(
    supabase: { createClient: typeof createClient } | undefined,
  ): {
    moveYear(step: number): void;
    editCell(button: HTMLButtonElement): boolean;
    readOverview(): BudgetOverview;
    previewImport(lot: ImportLot): ImportPreview;
    saveImport(lot: ImportLot, stamp: string): Promise<void>;
    readNote(id: number): { name: string; description: string } | undefined;
    selectMonth(month: number): void;
  };
}
