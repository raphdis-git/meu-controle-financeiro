import { useEffect, useState, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import {
  ChevronLeft, ChevronRight, CreditCard, LayoutDashboard, LogOut, Moon,
  PanelLeftClose, PanelLeftOpen, PencilLine, Plus, RefreshCw, Sun, Table2, Wallet,
} from 'lucide-react';
import legacyPage from '../../index.html?raw';
import { startBudget } from 'virtual:shared-budget';
import { Button } from './components/ui/button';
import './style.css';

const legacy = new DOMParser().parseFromString(legacyPage, 'text/html');
const dialogs = [...legacy.querySelectorAll('dialog')].map(dialog => dialog.outerHTML).join('');
const dialogMarkup = { __html: dialogs };
const navigation = [
  { key: 'summary', title: 'Visão geral', icon: LayoutDashboard },
  { key: 'budget', title: 'Orçamento anual', icon: Table2 },
  { key: 'cards', title: 'Cartões de crédito', icon: CreditCard },
] as const;

type View = typeof navigation[number]['key'];

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const publicKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
const configured = Boolean(url && publicKey?.startsWith('sb_publishable_'));
let budget: ReturnType<typeof startBudget>;

function moveCell(event: KeyboardEvent<HTMLTableElement>) {
  const button = event.target;
  if (!(button instanceof HTMLButtonElement) || !button.matches('.cell')) return;
  if (event.key === 'F2' && budget.editCell(button)) {
    event.preventDefault();
    return;
  }
  const cell = button.closest('td')!;
  const row = cell.parentElement as HTMLTableRowElement;
  let next: Element | null = null;

  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    const sibling = event.key === 'ArrowLeft' ? cell.previousElementSibling : cell.nextElementSibling;
    next = sibling?.querySelector('.cell') ?? null;
  } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    const visibleRows = Array.from(event.currentTarget.tBodies[0].rows).filter(candidate =>
      candidate.getClientRects().length > 0 && candidate.querySelector('.cell'),
    );
    const offset = event.key === 'ArrowUp' ? -1 : 1;
    next = visibleRows[visibleRows.indexOf(row) + offset]?.cells[cell.cellIndex]?.querySelector('.cell') ?? null;
  }

  if (next instanceof HTMLButtonElement) {
    event.preventDefault();
    next.focus();
  }
}

function App() {
  const [view, setView] = useState<View>('budget');
  const [inlineMode, setInlineMode] = useState(false);
  const [compact, setCompact] = useState(false);
  const [dark, setDark] = useState(() => {
    try {
      const saved = localStorage.getItem('financeiro-v2-theme');
      if (saved === 'dark' || saved === 'light') return saved === 'dark';
    } catch {
      // Keep the operating system preference if browser storage is unavailable.
    }
    return matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try {
      localStorage.setItem('financeiro-v2-theme', dark ? 'dark' : 'light');
    } catch {
      // Theme switching is also available for the current session.
    }
  }, [dark]);

  useEffect(() => {
    const workspace = document.getElementById('workspace')!;
    const observer = new MutationObserver(() => setSignedIn(!workspace.hidden));
    observer.observe(workspace, { attributes: true, attributeFilter: ['hidden'] });
    setSignedIn(!workspace.hidden);
    return () => observer.disconnect();
  }, []);

  return (
    <div className={`shell ${compact ? 'compact' : ''}`}>
      <aside className="sidebar">
        <div className="brand"><Wallet aria-hidden="true" /><span>Meu Financeiro</span></div>
        {signedIn && (
          <nav aria-label="Navegação principal">
            {navigation.map(({ key, title, icon: Icon }) => (
              <Button key={key} variant="sidebar" title={title} aria-label={title}
                aria-current={view === key ? 'page' : undefined} onClick={() => setView(key)}>
                <Icon aria-hidden="true" /><span>{title}</span>
              </Button>
            ))}
          </nav>
        )}
        <Button variant="sidebar" className="collapse" aria-label={compact ? 'Expandir menu' : 'Recolher menu'}
          title={compact ? 'Expandir menu' : 'Recolher menu'} onClick={() => setCompact(!compact)}>
          {compact ? <PanelLeftOpen /> : <PanelLeftClose />}<span>Recolher menu</span>
        </Button>
      </aside>
      <main className="content">
        <header className="topbar">
          <div>
            <p>Finanças pessoais</p>
            <h1>{signedIn ? navigation.find(item => item.key === view)?.title : 'Meu Controle Financeiro'}</h1>
          </div>
          <div className="flex items-center gap-2">
            <span id="user-label" className="account-email" />
            <Button variant="outline" size="icon" aria-label={dark ? 'Ativar modo claro' : 'Ativar modo escuro'}
              title={dark ? 'Ativar modo claro' : 'Ativar modo escuro'} onClick={() => setDark(!dark)}>
              {dark ? <Sun /> : <Moon />}
            </Button>
            <Button id="logout" variant="outline" size="icon" aria-label="Sair" title="Sair" hidden><LogOut /></Button>
          </div>
        </header>
        <section id="auth-panel" className="auth-panel" aria-labelledby="auth-title">
          <h2 id="auth-title">Entre na sua conta</h2>
          {!configured && <p>Configure a conexão com o Supabase para acessar o orçamento.</p>}
          <form id="login-form" hidden={!configured}>
            <label>E-mail<input type="email" id="email" autoComplete="username" required /></label>
            <label>Senha<input type="password" id="password" autoComplete="current-password" minLength={8} required /></label>
            <div className="actions">
              <Button type="submit">Entrar</Button>
              <Button id="signup" variant="outline">Criar minha conta</Button>
            </div>
          </form>
          <p id="auth-message" role="status" hidden={!configured} />
        </section>
        <section id="workspace" data-view={view} hidden>
          <div className="toolbar">
            <div className="toolbar-controls">
              <div className="year-control">
                <Button variant="outline" size="icon" aria-label="Ano anterior" onClick={() => budget.moveYear(-1)}><ChevronLeft /></Button>
                <label>Ano<select id="year" /></label>
                <Button variant="outline" size="icon" aria-label="Próximo ano" onClick={() => budget.moveYear(1)}><ChevronRight /></Button>
              </div>
              <label>Resumo do mês<select id="month" /></label>
            </div>
            <Button id="add"><Plus aria-hidden="true" /> Nova conta ou cartão</Button>
          </div>
          <div className="notice">
            <span id="sync-status" role="status">Carregando orçamento…</span>
            <Button id="reload-data" variant="outline"><RefreshCw aria-hidden="true" /> Atualizar dados</Button>
          </div>
          <section id="metrics" className="metrics" aria-label="Resumo financeiro do mês" />
          <div className="worksheet">
            <div className="tableheading">
              <h2>{view === 'cards' ? 'Faturas por mês' : 'Planejamento mensal'}</h2>
              <div className="actions">
                {view === 'budget' && <Button variant="outline" aria-pressed={inlineMode}
                  onClick={() => setInlineMode(!inlineMode)}><PencilLine /> Editar na célula</Button>}
                <label className="archive-toggle"><input type="checkbox" id="show-hidden" /> Mostrar contas ocultas</label>
              </div>
            </div>
            <div className="archivebar">
              <p id="archive-message" role="status" />
              <div className="actions">
                <Button id="archive-month" variant="outline">Arquivar mês</Button>
                <label className="archive-toggle"><input type="checkbox" id="show-archived" /> Mostrar meses arquivados</label>
              </div>
            </div>
            <p className="inline-help" id="inline-help" hidden={!inlineMode || view !== 'budget'}>
              Selecione uma conta e pressione Enter para salvar ou Esc para cancelar. Para editar uma fatura, abra a célula do cartão.
            </p>
            <div className="legend"><span className="paid">✓ Pago</span><span>Pendente</span><span className="late">! Atrasado</span><span>— Sem lançamento</span></div>
            <div className="tablewrap" tabIndex={0} role="region" aria-label="Planilha de planejamento mensal">
              <table id="budget" aria-label="Orçamento por conta e mês" onKeyDown={moveCell} onClickCapture={event => {
                const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button.cell') : null;
                if (view === 'budget' && inlineMode && button && budget.editCell(button)) {
                  event.preventDefault();
                  event.stopPropagation();
                }
              }} />
            </div>
          </div>
        </section>
        <div dangerouslySetInnerHTML={dialogMarkup} />
        <div id="toast" role="status" />
      </main>
    </div>
  );
}

const root = createRoot(document.getElementById('root')!);
flushSync(() => root.render(<App />));
budget = startBudget(configured ? { createClient: (_url, _key, options) => createClient(url!, publicKey!, options) } : undefined);
