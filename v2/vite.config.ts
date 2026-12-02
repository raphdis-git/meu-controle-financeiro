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

          let calendarYear = new Date().getFullYear();
          function rollover() {
            const now = new Date();
            if (now.getFullYear() <= calendarYear || busy || document.querySelector('dialog[open]')) return;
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
            moveYear: step => selectYear(Number($('#year').value) + step),
          };
        }
      `;
    },
  };
}

export default defineConfig({ plugins: [sharedBudget(), tailwindcss()], base: './' });
