/* Atelier Zero — fills the "Notes from the process" list on the home page. */
(function () {
  'use strict';
  const el = document.getElementById('home-entries');
  if (!el) return;
  AZ.entries.list().then(({ entries }) => {
    if (!entries.length) return;                 // keep the static fallback row
    el.innerHTML = entries.slice(0, 3).map(AZ.entries.rowHTML).join('');
    const all = document.getElementById('all-entries');
    if (all) all.textContent = String(entries.length).padStart(2, '0') + ' ' + (entries.length === 1 ? 'entry' : 'entries');
  });
})();
