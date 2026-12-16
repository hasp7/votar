// Resumo da apresentação: barra de progresso da leitura, entrada das secções ao fazer scroll e números a contar.
// Nada é guardado no browser. Com «reduzir movimento» no sistema, tudo aparece logo, sem animação.
(() => {
  'use strict';
  const calmo = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const raiz = document.documentElement;

  // Atraso de cada ponto (a CSP não deixa style="" no HTML)
  document.querySelectorAll('.pontos i[data-n]').forEach(i => i.style.setProperty('--n', i.dataset.n));

  // Barra de progresso
  const barra = document.querySelector('.progresso i');
  const progresso = () => {
    const max = raiz.scrollHeight - innerHeight;
    if (barra) barra.style.setProperty('--p', String(max > 0 ? Math.min(1, scrollY / max) : 1));
  };
  let raf = 0;
  addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(progresso); }, {passive: true});
  addEventListener('resize', progresso);
  progresso();

  // Números a contar até ao valor final (o HTML já traz o valor final, para quem não tem JS)
  const formata = (v, casas, suf) => v.toLocaleString('pt-PT', {minimumFractionDigits: casas, maximumFractionDigits: casas}) + suf;
  const contar = el => {
    if (el.dataset.feito) return; el.dataset.feito = '1';
    const fim = Number(el.dataset.conta), casas = Number(el.dataset.casas || 0), suf = el.dataset.suf || '';
    if (calmo || !fim) return;
    const t0 = performance.now(), dur = 900;
    const passo = t => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = formata(casas ? fim * e : Math.round(fim * e), casas, suf);
      if (k < 1) requestAnimationFrame(passo); else el.textContent = formata(fim, casas, suf);
    };
    requestAnimationFrame(passo);
  };

  const secoes = [...document.querySelectorAll('.revela, .heroi')];
  if (calmo || !('IntersectionObserver' in window)) { document.querySelectorAll('[data-conta]').forEach(el => { el.dataset.feito = '1'; }); return; }
  const mostrar = s => { s.classList.remove('escondido'); s.querySelectorAll('[data-conta]').forEach(contar); };
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { mostrar(e.target); io.unobserve(e.target); } }),
    {rootMargin: '0px 0px -12% 0px', threshold: 0.08});
  secoes.forEach(s => {
    const r = s.getBoundingClientRect();
    if (r.top < innerHeight * 0.9 && r.bottom > 0) mostrar(s);   // já no ecrã: conta, sem esconder
    else { if (s.classList.contains('revela')) s.classList.add('escondido'); io.observe(s); }
  });
})();
