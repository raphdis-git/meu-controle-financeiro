type AccountNote = { name: string; description: string };

export function attachAccountNotes(table: HTMLTableElement, readNote: (id: number) => AccountNote | undefined) {
  const panel = document.createElement('div');
  panel.className = 'account-note';
  panel.id = 'account-note';
  panel.popover = 'auto';
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'Descrição da conta');

  const heading = document.createElement('strong');
  const description = document.createElement('textarea');
  description.readOnly = true;
  description.setAttribute('aria-label', 'Texto da descrição');
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.textContent = 'Copiar descrição';
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  const actions = document.createElement('div');
  actions.className = 'account-note-actions';
  actions.append(copy, status);
  panel.append(heading, description, actions);
  document.body.append(panel);

  let trigger: HTMLButtonElement | undefined;
  let pinned = false;
  let closeTimer: number | undefined;

  function clearCloseTimer() {
    window.clearTimeout(closeTimer);
  }

  function close() {
    clearCloseTimer();
    if (panel.matches(':popover-open')) panel.hidePopover();
    trigger?.setAttribute('aria-expanded', 'false');
    trigger = undefined;
    pinned = false;
    heading.textContent = '';
    description.value = '';
    status.textContent = '';
  }

  function scheduleClose() {
    clearCloseTimer();
    closeTimer = window.setTimeout(() => {
      if (!pinned && !panel.matches(':focus-within')) close();
    }, 220);
  }

  function position(button: HTMLButtonElement) {
    const anchor = button.getBoundingClientRect();
    const { offsetWidth, offsetHeight } = panel;
    panel.style.left = Math.max(10, Math.min(anchor.left, window.innerWidth - offsetWidth - 10)) + 'px';
    const below = anchor.bottom + 4;
    panel.style.top = Math.max(10, below + offsetHeight <= window.innerHeight - 10 ? below : anchor.top - offsetHeight - 4) + 'px';
  }

  function open(button: HTMLButtonElement, id: number, pin: boolean, nameOnly = false) {
    clearCloseTimer();
    if (pinned && trigger !== button && !pin) return;
    if (trigger === button && panel.matches(':popover-open')) {
      pinned ||= pin;
      return;
    }
    const note = nameOnly ? { name: button.textContent ?? '', description: '' } : readNote(id);
    if (!note) return;

    close();
    trigger = button;
    pinned = pin;
    panel.setAttribute('aria-label', nameOnly ? 'Nome da conta' : 'Descrição da conta');
    heading.textContent = note.name;
    description.hidden = nameOnly;
    actions.hidden = nameOnly;
    description.value = note.description;
    description.rows = Math.min(7, Math.max(3, note.description.split('\n').length));
    button.setAttribute('aria-expanded', 'true');
    panel.showPopover();
    position(button);
  }

  function addTriggers() {
    close();
    for (const edit of table.querySelectorAll<HTMLButtonElement>('[data-edit-row]')) {
      const id = Number(edit.dataset.editRow);
      const nameButton = edit.closest('.row-heading')?.querySelector<HTMLButtonElement>('.mobile-account-name');
      if (nameButton) {
        nameButton.popoverTargetElement = panel;
        nameButton.setAttribute('aria-controls', panel.id);
        nameButton.setAttribute('aria-expanded', 'false');
        nameButton.onclick = event => {
          event.preventDefault();
          if (trigger === nameButton && pinned) close();
          else open(nameButton, id, true, true);
        };
      }
      const note = readNote(id);
      if (!note) continue;

      const indicator = document.createElement('button');
      indicator.type = 'button';
      indicator.className = 'account-note-trigger';
      indicator.textContent = 'i';
      indicator.setAttribute('aria-label', 'Descrição de ' + note.name);
      indicator.popoverTargetElement = panel;
      indicator.setAttribute('aria-controls', panel.id);
      indicator.setAttribute('aria-expanded', 'false');
      indicator.onpointerenter = event => {
        if (event.pointerType === 'mouse') open(indicator, id, false);
      };
      indicator.onpointerleave = scheduleClose;
      indicator.onfocus = () => open(indicator, id, false);
      indicator.onblur = scheduleClose;
      indicator.onclick = event => {
        event.preventDefault();
        if (trigger === indicator && pinned) close();
        else {
          open(indicator, id, true);
          if (event.detail === 0) copy.focus();
        }
      };
      edit.before(indicator);
    }
  }

  panel.onpointerenter = clearCloseTimer;
  panel.onpointerleave = scheduleClose;
  panel.addEventListener('focusout', scheduleClose);
  panel.addEventListener('toggle', () => {
    if (!panel.matches(':popover-open')) close();
  });
  copy.onclick = async () => {
    const value = description.value;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      if (description.value === value) status.textContent = 'Copiado';
    } catch {
      if (description.value !== value) return;
      description.focus();
      description.select();
      status.textContent = 'Texto selecionado. Use Ctrl+C ou ⌘C.';
    }
  };

  new MutationObserver(addTriggers).observe(table, { childList: true });
  window.addEventListener('resize', () => { if (trigger) position(trigger); });
  addTriggers();
}
