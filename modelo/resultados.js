// Modelo das páginas de resultados (ferramentas/resultados.mjs): tema claro/escuro e largura das barras.
// Nada é guardado no browser: o tema escolhido vale só para esta visita. Cada abertura soma 1 ao contador da sala.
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
  // Nuvem de palavras: sem JavaScript fica parada e completa. Com ele, as palavras aparecem uma a uma (só opacidade),
  // da menos para a mais repetida, quando a nuvem entra no ecrã. Sem animação se a pessoa pedir menos movimento.
  const calmo = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('.nuvem').forEach(ul => {
    if (calmo || !('IntersectionObserver' in window)) return;
    ul.querySelectorAll('li[data-ordem]').forEach(li => li.style.setProperty('--d', (Number(li.dataset.ordem) || 0) * 70 + 'ms'));
    ul.classList.add('espera');
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      ul.classList.replace('espera', 'anima'); io.disconnect();
    }), {threshold: 0.3});
    io.observe(ul);
    setTimeout(() => ul.classList.replace('espera', 'anima'), 4000);   // se o observador nunca disparar, as palavras aparecem na mesma
  });
  // Contador de visitas (votar_visita): soma 1 por abertura da página, sem IP, cookie nem identificador.
  // A sala e a página vêm de <meta name="votar-visita">; sem ele, ou sem rede, não faz nada.
  const mv = document.querySelector('meta[name="votar-visita"]');
  const [vSala, vPagina] = mv ? (mv.getAttribute('content') || '').split(' ') : [];
  if (vSala && vPagina && window.fetch) {
    fetch('https://tlqnhpvdzgyqwmextemq.supabase.co/rest/v1/rpc/votar_visita', {method: 'POST',
      headers: {apikey: 'sb_publishable_8DC96m7J2Oj_gCCdQt7kqg_otiM_QsE', 'Content-Type': 'application/json'},  // chave publicável
      body: JSON.stringify({p_sala: vSala, p_pagina: vPagina}), credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true})
      .catch(() => {});
  }
})();
