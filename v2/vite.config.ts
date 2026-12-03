import { readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

// Both versions use the same finance rules and revision-checked persistence.
function sharedBudget(): Plugin {
  const id = '\0virtual:shared-budget';
  const sources = ['app.js', 'persistence.js'].map(file => new URL('../' + file, import.meta.url));

  return {
    name: 'shared-budget',
    resolveId(source) {
      if (source === 'virtual:shared-budget') return id;
    },
    load(source) {
      if (source !== id) return;

      for (const file of sources) this.addWatchFile(file.pathname);
      const scripts = sources.map(file => readFileSync(file, 'utf8')).join('\n');

      return `
        export function startBudget(supabase) {
          const window = { supabase, addEventListener: globalThis.addEventListener.bind(globalThis) };
          ${scripts}

          function selectYear(year) {
            const picker = $('#year');
            if (!Array.from(picker.options).some(option => Number(option.value) === year)) {
              picker.add(new Option(String(year), String(year)));
              Array.from(picker.options)
                .sort((a, b) => Number(a.value) - Number(b.value))
                .forEach(option => picker.append(option));
            }
            picker.value = String(year);
            render();
          }

          function editCell(button) {
            if (!loaded || busy) return false;
            const row = rows.find(row => row.id === Number(button.dataset.row));
            if (!row || row.group === 7) return false;
            const month = Number(button.dataset.month);
            const year = Number(button.dataset.year);
            const entry = rec(row, month, year);
            const uid = currentUser.id;
            const field = document.createElement('input');
            field.type = 'text';
            field.maxLength = 500;
            field.className = 'inline-value';
            field.value = entry.valueFormula ?? entry.value ?? '';
            field.setAttribute('aria-label', row.name + ', ' + periodLabel(year * 12 + month) + ', valor previsto');
            field.setAttribute('aria-describedby', 'inline-help sync-status');

            let saving = false;
            function findButton() {
              return document.querySelector('[data-row="' + row.id + '"][data-month="' + month + '"][data-year="' + year + '"]');
            }
            function showField(target) {
              target.hidden = true;
              target.after(field);
              field.focus();
              field.select();
            }
            function close(restoreFocus) {
              const target = findButton();
              field.remove();
              if (target) {
                target.hidden = false;
                if (restoreFocus) target.focus();
              }
            }

            field.addEventListener('blur', () => {
              if (saving) return;
              queueMicrotask(() => {
                if (field.isConnected && document.activeElement !== field) close(false);
              });
            });
            field.addEventListener('input', () => field.setCustomValidity(''));
            field.addEventListener('keydown', async event => {
              if (event.key === 'Escape') {
                event.preventDefault();
                close(true);
                return;
              }
              if (event.key !== 'Enter' || saving) return;
              event.preventDefault();
              let parsed;
              try {
                parsed = parseExpectedValue(field.value);
                if (parsed.value === null) throw Error('Informe um valor. Para remover o lançamento, abra os detalhes da célula.');
              } catch (error) {
                field.setCustomValidity(error.message);
                field.reportValidity();
                return;
              }
              if (entry.value === parsed.value && (entry.valueFormula ?? null) === parsed.formula) {
                close(true);
                return;
              }
              saving = true;
              const ok = await saveMutation(() => {
                records[key(row, month, year)] = {...entry, value: parsed.value, valueFormula: parsed.formula, excluded: false};
                if (row.group !== 0 && !entry.paid) archived.delete(year * 12 + month);
              });
              if (currentUser?.id !== uid) return;
              if (ok) {
                render();
                close(true);
              } else {
                const target = findButton();
                if (target) showField(target);
              }
              saving = false;
            });
            showField(button);
            return true;
          }

          let calendarYear = new Date().getFullYear();
          function rollover() {
            const now = new Date();
            if (now.getFullYear() <= calendarYear || busy || document.querySelector('dialog[open], .inline-value:focus')) return;
            const year = Number($('#year').value);
            const followCalendar = year === calendarYear;
            if (followCalendar) {
              selectedMonth = now.getMonth();
              $('#month').value = String(selectedMonth);
            }
            calendarYear = now.getFullYear();
            selectYear(calendarYear);
            if (!followCalendar) selectYear(year);
          }
          globalThis.addEventListener('focus', rollover);
          document.addEventListener('visibilitychange', rollover);
          setInterval(rollover, 30000);

          return {
            editCell,
            moveYear: step => selectYear(Number($('#year').value) + step),
          };
        }
      `;
    },
  };
}

export default defineConfig({ plugins: [sharedBudget(), tailwindcss()], base: './' });
