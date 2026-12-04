import { BarChart3, CircleDollarSign, PieChart } from 'lucide-react';
import type { BudgetOverview } from 'virtual:shared-budget';

const monthLabels = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const colors = ['#2078e8', '#153c78', '#e89936', '#41a5ac', '#7767dc', '#7a9ac8', '#e17280'];
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const percentage = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });

export function Dashboard({
  overview,
  onMonthChange,
}: {
  overview: BudgetOverview;
  onMonthChange: (month: number) => void;
}) {
  const { months, selectedMonth, year } = overview;
  const month = months[selectedMonth];
  const annualBalance = months.reduce((sum, item) => sum + item.income - item.expenses, 0);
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
    <section className="dashboard" aria-label="Painel do orçamento">
      <article className="balance-panel">
        <CircleDollarSign aria-hidden="true" />
        <h2>Saldo anual previsto</h2>
        <strong>{money.format(annualBalance)}</strong>
        <p>Janeiro a dezembro de {year}</p>
      </article>
      <article className="chart-panel">
        <div className="chart-heading">
          <div><h2>Despesas ao longo do ano</h2><p>{money.format(month.expenses)} em {monthLabels[selectedMonth]}</p></div>
          <BarChart3 size={20} aria-hidden="true" />
        </div>
        <div className="bar-chart">
          {months.map((item, index) => (
            <button key={index} type="button" onClick={() => onMonthChange(index)}
              aria-pressed={index === selectedMonth}
              aria-label={`${monthLabels[index]}, ${money.format(item.expenses)} em despesas`}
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
