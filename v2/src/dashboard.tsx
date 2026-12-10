import { useState } from 'react';
import { BarChart3, ChevronDown, ChevronRight, CircleDollarSign, Clock3, PieChart } from 'lucide-react';
import type { BudgetOverview } from 'virtual:shared-budget';

const monthLabels = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const fullMonthLabels = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const colors = ['#2078e8', '#153c78', '#e89936', '#41a5ac', '#7767dc', '#7a9ac8', '#e17280'];
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const percentage = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });

export function AnnualSummary({ overview }: { overview: BudgetOverview }) {
  const { income, expenses } = overview.months.reduce((sum, month) => ({
    income: sum.income + month.income,
    expenses: sum.expenses + month.expenses,
  }), { income: 0, expenses: 0 });
  const balance = income - expenses;

  return (
    <dl className="annual-summary" aria-label={`Totais previstos de ${overview.year}`}>
      <div><dt>Receitas previstas no ano</dt><dd>{money.format(income)}</dd></div>
      <div><dt>Despesas previstas no ano</dt><dd>{money.format(expenses)}</dd></div>
      <div><dt>Saldo anual previsto</dt><dd className={balance < 0 ? 'late' : undefined}>{money.format(balance)}</dd></div>
    </dl>
  );
}

export function Dashboard({
  overview,
  onMonthChange,
  onOpenEntry,
}: {
  overview: BudgetOverview;
  onMonthChange: (month: number) => void;
  onOpenEntry: (id: number) => void;
}) {
  const [showPending, setShowPending] = useState(false);
  const { months, selectedMonth, year } = overview;
  const month = months[selectedMonth];
  const monthName = fullMonthLabels[selectedMonth];
  const monthTitle = monthName[0].toLocaleUpperCase('pt-BR') + monthName.slice(1);
  const pending = month.pendingEntries.reduce((sum, entry) => sum + entry.amount, 0);
  const maxExpense = Math.max(1, ...months.map(item => item.expenses));
  const categories = month.categories.map((item, index) => ({
    ...item, color: colors[index], share: month.expenses > 0 ? item.amount / month.expenses : 0,
  })).filter(item => item.share > 0);
  let offset = 0;
  const stops = categories.map(({ color, share }) => {
    const start = offset;
    offset += share;
    return `${color} ${start * 100}% ${offset * 100}%`;
  });

  return (
    <section className="dashboard" aria-label="Resumo financeiro">
      <div className="monthly-overview">
        <article className="balance-panel">
          <div className="balance-heading"><CircleDollarSign size={20} aria-hidden="true" /><h2>Saldo previsto do mês</h2></div>
          <strong>{money.format(month.income - month.expenses)}</strong>
          <p>{monthTitle} de {year}</p>
          <dl className="balance-breakdown">
            <div><dt>Receitas previstas</dt><dd>{money.format(month.income)}</dd></div>
            <div><dt>Despesas previstas</dt><dd>{money.format(month.expenses)}</dd></div>
          </dl>
        </article>
        <button type="button" className="pending-summary" aria-controls="pending-accounts"
          aria-expanded={showPending} onClick={() => setShowPending(!showPending)}>
          <span className="pending-icon"><Clock3 size={17} aria-hidden="true" /></span>
          <span className="pending-amount">Falta pagar no mês<strong>{money.format(pending)}</strong></span>
          <span className="pending-action">{showPending ? 'Ocultar contas' : 'Ver contas'} <ChevronDown size={16} aria-hidden="true" /></span>
        </button>
      </div>
      <article id="pending-accounts" className="chart-panel pending-accounts" hidden={!showPending}
        aria-labelledby="pending-accounts-title">
        <div className="chart-heading">
          <h2 id="pending-accounts-title">Contas pendentes em {monthName} de {year}</h2>
          <strong>{money.format(pending)}</strong>
        </div>
        {month.pendingEntries.length ? (
          <ul>
            {month.pendingEntries.map(entry => (
              <li key={entry.id}>
                <button type="button" onClick={() => onOpenEntry(entry.id)}>
                  <span>{entry.name}{entry.hidden && <small>Conta oculta</small>}</span>
                  <strong>{money.format(entry.amount)}</strong>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : <p>Nenhum valor pendente neste mês.</p>}
      </article>
      <article className="chart-panel yearly-expenses">
        <div className="chart-heading">
          <div><h2>Despesas ao longo do ano</h2><p>{money.format(month.expenses)} em {monthName}</p></div>
          <BarChart3 size={20} aria-hidden="true" />
        </div>
        <div className="bar-chart">
          {months.map((item, index) => (
            <button key={index} type="button" onClick={() => onMonthChange(index)}
              aria-pressed={index === selectedMonth}
              aria-label={`${fullMonthLabels[index]}, ${money.format(item.expenses)} em despesas`}
              title={money.format(item.expenses)}>
              <span className="bar-track"><span style={{ height: `${Math.max(3, item.expenses / maxExpense * 100)}%` }} /></span>
              <span>{monthLabels[index]}</span>
            </button>
          ))}
        </div>
      </article>
      <article className="chart-panel category-panel">
        <div className="chart-heading"><h2>Despesas por categoria</h2><PieChart size={20} aria-hidden="true" /></div>
        <div className="category-body">
          <div className="donut" aria-hidden="true" style={stops.length ? { background: `conic-gradient(${stops.join(', ')})` } : undefined} />
          {categories.length ? (
            <ul className="category-legend">
              {categories.map(({ name, color, share }) => (
                <li key={name}><span className="category-dot" style={{ background: color }} /><span>{name}</span><strong>{percentage.format(share)}</strong></li>
              ))}
            </ul>
          ) : <p>Sem despesas no mês</p>}
        </div>
      </article>
    </section>
  );
}
