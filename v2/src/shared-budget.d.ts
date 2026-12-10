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
      pendingEntries: { id: number; name: string; amount: number; hidden: boolean }[];
      categories: { name: string; amount: number }[];
    }[];
  }

  export interface ArchivePreview {
    stamp: string;
    payments: number;
    monthsToArchive: number;
    amount: number;
  }

  export function startBudget(
    supabase: { createClient: typeof createClient } | undefined,
  ): {
    moveYear(step: number): void;
    editCell(button: HTMLButtonElement): boolean;
    readOverview(): BudgetOverview;
    openEntry(id: number, month: number, year: number): void;
    previewArchive(start: string, end: string): ArchivePreview;
    archiveRange(start: string, end: string, stamp: string): Promise<void>;
    previewImport(lot: ImportLot): ImportPreview;
    saveImport(lot: ImportLot, stamp: string): Promise<void>;
    readNote(id: number): { name: string; description: string } | undefined;
    selectMonth(month: number): void;
  };
}
