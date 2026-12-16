// Modelo das páginas de resultados (ferramentas/resultados.mjs): tema claro/escuro e largura das barras.
// Nada é guardado no browser: o tema escolhido vale só para esta visita.
(() => {
  'use strict';
  const raiz = document.documentElement;
  const escuroSistema = () => window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches;
  const atual = () => raiz.dataset.theme || (escuroSistema() ? 'dark' : 'light');
  const rotular = bt => {
    const esc = atual() === 'dark';
    bt.textContent = esc ? '☀ Modo claro' : '☾ Modo escuro';
    bt.setAttribute('aria-pressed', String(esc));
  };
  document.querySelectorAll('[data-tema]').forEach(bt => {
    rotular(bt);
    bt.addEventListener('click', () => {
      raiz.dataset.theme = atual() === 'dark' ? 'light' : 'dark';
      document.querySelectorAll('[data-tema]').forEach(rotular);
    });
  });
  // A CSP não deixa usar style="" no HTML: a largura das barras entra por CSSOM
  document.querySelectorAll('[data-pct]').forEach(b =>
    b.style.setProperty('--pct', Math.max(0, Math.min(100, Number(b.dataset.pct) || 0)) + '%'));
})();
