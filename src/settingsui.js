// Settings page: category tabs, plus segmented buttons that drive the (hidden) <select> elements.
export function initSettingsUI(id = '#settings') {
  const root = document.querySelector(id), selects = [...root.querySelectorAll('select[data-seg]')];
  const sync = () => {
    for (const s of selects) for (const b of s.nextElementSibling.children) b.setAttribute('aria-pressed', b.dataset.value === s.value);
    for (const r of root.querySelectorAll('input[type=range]')) r.style.setProperty('--p', (r.value - r.min) / (r.max - r.min) * 100 + '%');
  };
  for (const s of selects) {
    const group = document.createElement('div');
    group.className = 'seg'; group.setAttribute('role', 'group'); group.setAttribute('aria-label', s.labels[0].textContent);
    for (const o of s.options) {
      const b = document.createElement('button');
      b.textContent = o.text; b.dataset.value = o.value;
      b.onclick = () => { s.value = o.value; s.dispatchEvent(new Event('change')); sync(); };
      group.append(b);
    }
    s.hidden = true; s.after(group);
  }
  root.addEventListener('input', sync);
  for (const tab of root.querySelectorAll('[data-tab]')) tab.onclick = () => {
    for (const t of root.querySelectorAll('[data-tab]')) t.setAttribute('aria-selected', t === tab);
    for (const p of root.querySelectorAll('[data-page]')) p.hidden = p.dataset.page !== tab.dataset.tab;
  };
  return { sync };
}
