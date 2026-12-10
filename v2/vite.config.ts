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

          function readOverview() {
            const year = Number($('#year').value);
            const months = Array.from({length:12}, (_, month) => {
              let income = 0;
              const categories = groups.slice(1).map(name => ({name, amount:0}));
              const pendingEntries = [];
              for (const row of rows) {
                const entry = rec(row, month, year);
                const amount = total(row, entry);
                if (row.group === 0) {
                  income += amount;
                  continue;
                }
                if (categories[row.group - 1]) categories[row.group - 1].amount += amount;
                if (!entry.paid && amount !== 0) {
                  pendingEntries.push({id:row.id, name:row.name, amount, hidden:!!row.hidden});
                }
              }
              return {income, expenses:categories.reduce((sum, category) => sum + category.amount, 0), categories, pendingEntries};
            });
            return {year, selectedMonth, months};
          }


          function openEntry(id, month, year) {
            if (!loaded || busy || !currentUser || !rows.some(row => row.id === id)) return;
            selectedMonth = month;
            $('#month').value = String(month);
            selectYear(year);
            const cell = $('[data-row="' + id + '"][data-month="' + month + '"][data-year="' + year + '"]');
            (cell ?? $('#month')).focus();
            openEdit(id, month, year);
          }

          const importName = name => name.normalize('NFD').replace(/\\p{Diacritic}/gu, '').trim()
            .toLocaleLowerCase('pt-BR').replace(/\\s+/g, ' ');

          function importPlan(lot) {
            if (!loaded || busy || !currentUser) throw Error('Atualize os dados do orçamento antes de importar.');
            const document = snapshot();
            const importedRows = new Map();
            let nextId = Math.max(0, ...document.rows.map(row => row.id)) + 1;
            let accounts = 0, entries = 0, skipped = 0;
            for (const row of lot.rows) {
              const keyName = importName(row.name);
              const isDuplicate = lot.rows.some(other => other.id !== row.id && other.group === row.group && importName(other.name) === keyName);
              const name = isDuplicate ? row.name + ' · linha ' + row.id : row.name;
              const matchingName = importName(name);
              const matches = document.rows.filter(existing => importName(existing.name) === matchingName);
              if (matches.length) {
                if (matches.length === 1 && matches[0].group === row.group) importedRows.set(row.id, matches[0]);
                continue;
              }
              const added = {...row, name, id: nextId++};
              document.rows.push(added);
              importedRows.set(row.id, added);
              accounts++;
            }
            const archive = new Set(document.archived);
            for (const entry of lot.entries) {
              const row = importedRows.get(entry.id);
              if (!row) { skipped++; continue; }
              const recordKey = key(row, entry.month, entry.year);
              if (Object.hasOwn(document.records, recordKey) || exists(row, rec(row, entry.month, entry.year))) {
                skipped++;
                continue;
              }
              document.records[recordKey] = entry.record;
              if (row.group !== 0) {
                archive.delete(entry.year * 12 + entry.month);
              }
              entries++;
            }
            document.archived = [...archive];
            const stamp = budgetStamp();
            return { document, preview: { stamp, accounts, entries, skipped } };
          }


          function budgetStamp() {
            return JSON.stringify([currentUser.id, loadGeneration, revision]);
          }

          function parsePeriod(value) {
            const match = /^(\\d{4})-(0[1-9]|1[0-2])$/.exec(value);
            if (!match || Number(match[1]) < 1900 || Number(match[1]) > 2200) {
              throw Error('Informe um mês inicial e um mês final válidos.');
            }
            return Number(match[1]) * 12 + Number(match[2]) - 1;
          }

          function archivePlan(start, end) {
            if (!loaded || busy || !currentUser) throw Error('Atualize os dados do orçamento antes de continuar.');
            const first = parsePeriod(start), last = parsePeriod(end);
            if (last < first) throw Error('O mês final deve ser igual ou posterior ao inicial.');
            if (last - first >= 120) throw Error('Selecione até 120 meses de cada vez.');
            const document = snapshot();
            const archive = new Set(document.archived);
            let payments = 0, monthsToArchive = 0, cents = 0;
            for (let period = first; period <= last; period++) {
              const month = period % 12, year = Math.floor(period / 12);
              for (const row of rows) {
                if (row.group === 0) continue;
                const entry = rec(row, month, year);
                if (entry.paid || entry.excluded || !exists(row, entry)) continue;
                document.records[key(row, month, year)] = { ...entry, paid: true };
                payments++;
                cents += Math.round(total(row, entry) * 100);
              }
              if (!archive.has(period)) {
                archive.add(period);
                monthsToArchive++;
              }
            }
            document.archived = [...archive];
            return { document, preview: { stamp: budgetStamp(), payments, monthsToArchive, amount: cents / 100 } };
          }

          return {
            previewArchive: (start, end) => archivePlan(start, end).preview,
            async archiveRange(start, end, stamp) {
              const proposed = archivePlan(start, end);
              if (proposed.preview.stamp !== stamp) throw Error('O orçamento mudou. Confira o período novamente.');
              const ok = await saveMutation(() => restore(proposed.document));
              if (!ok) throw Error($('#sync-status').textContent || 'Não foi possível arquivar o período.');
            },
            previewImport: lot => importPlan(lot).preview,
            async saveImport(lot, stamp) {
              const proposed = importPlan(lot);
              if (proposed.preview.stamp !== stamp) throw Error('O orçamento mudou. Revise o lote novamente.');
              const ok = await saveMutation(() => restore(proposed.document));
              if (!ok) throw Error($('#sync-status').textContent || 'Não foi possível salvar a importação.');
            },
            editCell,
            readOverview,
            openEntry,
            readNote(id) {
              if (!currentUser) return;
              const row = rows.find(row => row.id === id);
              if (row?.description?.trim()) return {name: row.name, description: row.description};
            },
            selectMonth(month) {
              $('#month').value = String(month);
              $('#month').onchange();
            },
            moveYear: step => selectYear(Number($('#year').value) + step),
          };
        }
      `;
    },
  };
}

export default defineConfig({ plugins: [sharedBudget(), tailwindcss()], base: './' });
