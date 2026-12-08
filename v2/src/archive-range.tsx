import { useRef, useState, type FormEvent } from 'react';
import { Archive } from 'lucide-react';
import type { ArchivePreview, startBudget } from 'virtual:shared-budget';
import { Button } from './components/ui/button';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function ArchiveRange({ getBudget }: { getBudget: () => ReturnType<typeof startBudget> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<ArchivePreview>();
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  function resetReview() {
    setPreview(undefined);
    setMessage('');
  }

  function show() {
    const form = dialog.current?.querySelector('form');
    dialog.current?.showModal();
    if (!form) return;
    const { year, selectedMonth } = getBudget().readOverview();
    (form.elements.namedItem('start') as HTMLInputElement).value = `${year}-01`;
    (form.elements.namedItem('end') as HTMLInputElement).value =
      `${year}-${String(selectedMonth + 1).padStart(2, '0')}`;
    resetReview();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const data = new FormData(event.currentTarget);
    const start = String(data.get('start')), end = String(data.get('end'));
    setMessage('');
    try {
      const budget = getBudget();
      if (!preview) {
        setPreview(budget.previewArchive(start, end));
        return;
      }
      setSaving(true);
      await budget.archiveRange(start, end, preview.stamp);
      dialog.current?.close();
    } catch (error) {
      setPreview(undefined);
      setMessage((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button variant="outline" onClick={show}><Archive aria-hidden="true" /> Quitar e arquivar período</Button>
      <dialog ref={dialog} aria-labelledby="archive-range-title" onCancel={event => { if (saving) event.preventDefault(); }}>
        <form onSubmit={submit}>
          <h2 id="archive-range-title">Quitar e arquivar período</h2>
          <div className="twocol">
            <label>Mês inicial<input type="month" name="start" required disabled={saving} onChange={resetReview} /></label>
            <label>Mês final<input type="month" name="end" required disabled={saving} onChange={resetReview} /></label>
          </div>
          {preview && <div className="mini" role="status">
            <p><strong>{preview.payments}</strong> despesas e faturas pendentes a marcar como pagas</p>
            <p>Valor previsto dos lançamentos: {money.format(preview.amount)}</p>
            <p><strong>{preview.monthsToArchive}</strong> meses a arquivar</p>
            <p>Inclui contas ocultas. Receitas e pagamentos já registrados ficam como estão. Datas de pagamento em branco continuam em branco.</p>
          </div>}
          {message && <p role="alert">{message}</p>}
          <div className="actions">
            <Button variant="outline" className="secondary" disabled={saving} onClick={() => dialog.current?.close()}>Cancelar</Button>
            <Button type="submit" disabled={saving || (!!preview && !preview.payments && !preview.monthsToArchive)}>
              {preview ? 'Confirmar quitação e arquivamento' : 'Conferir período'}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
