import { useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import type { startBudget } from 'virtual:shared-budget';
import { Button } from './components/ui/button';
import { parseImportLot, type ImportLot, type ImportPreview } from './import-lot';

export function ImportDialog({ getBudget }: { getBudget: () => ReturnType<typeof startBudget> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [proposed, setProposed] = useState<{ lot: ImportLot; preview: ImportPreview; invalidInvoices?: number }>();
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  function show() {
    const panel = dialog.current!;
    panel.querySelector('form')?.reset();
    setProposed(undefined);
    setMessage('');
    panel.showModal();
  }

  async function review(input: HTMLInputElement) {
    setProposed(undefined);
    setMessage('');
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (file.size > 10_000_000) throw Error('O lote ultrapassa 10 MB.');
      const result = /\.xlsx$/i.test(file.name)
        ? (await import('./import-excel')).parseExcel(await file.arrayBuffer())
        : { lot: parseImportLot(JSON.parse(await file.text())), invalidInvoices: undefined };
      const { lot, invalidInvoices } = result;
      if (input.files?.[0] !== file || !dialog.current?.open) return;
      setProposed({ lot, invalidInvoices, preview: getBudget().previewImport(lot) });
    } catch (error) {
      setMessage(error instanceof SyntaxError ? 'Selecione um arquivo JSON válido.' : (error as Error).message);
    }
  }

  async function confirm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!proposed || saving) return;
    setSaving(true);
    setMessage('');
    try {
      await getBudget().saveImport(proposed.lot, proposed.preview.stamp);
      dialog.current?.close();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button variant="outline" onClick={show}><FileUp aria-hidden="true" /> Importar lote</Button>
      <dialog ref={dialog} aria-labelledby="import-title" onCancel={event => { if (saving) event.preventDefault(); }}>
        <form onSubmit={confirm}>
          <h2 id="import-title">Importar lote do Excel</h2>
          <label>Planilha Excel ou lote JSON<input type="file" accept=".xlsx,.json,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={saving}
            onChange={event => void review(event.currentTarget)} /></label>
          {proposed && <div className="mini">
            <p><strong>{proposed.preview.accounts}</strong> novas contas ou cartões</p>
            <p><strong>{proposed.preview.entries}</strong> novos lançamentos mensais</p>
            <p><strong>{proposed.preview.skipped}</strong> lançamentos já preenchidos ou com conta ambígua</p>
            {!!proposed.invalidInvoices && <p>{proposed.invalidInvoices} faturas com erro de referência ficaram fora.</p>}
            <p>Contas com nome e categoria correspondentes serão reaproveitadas. Lançamentos e previsões existentes serão preservados.</p>
          </div>}
          {message && <p role="alert">{message}</p>}
          <div className="actions">
            <Button variant="outline" className="secondary" disabled={saving} onClick={() => dialog.current?.close()}>Cancelar</Button>
            <Button type="submit" disabled={saving || !proposed || proposed.preview.accounts + proposed.preview.entries === 0}>Confirmar importação</Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
