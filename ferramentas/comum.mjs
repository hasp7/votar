// Comum ao gerador de resultados (resultados.mjs) e ao do resumo (resumo.mjs): contas e formatação, sem HTML de página.
export const BASE = 'https://hasp7.github.io/votar/';
export const SALA_RE = /^[a-z0-9-]+(\/[a-z0-9-]+){0,2}$/;

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export const num = (x, casas = 1) => x.toLocaleString('pt-PT', {minimumFractionDigits: casas, maximumFractionDigits: casas});
export const pct = x => num(x) + ' %';
export const dataPct = x => String(Math.round(x * 10) / 10);
export const ordinal = i => `${i}.º`;

// Ordena por contagem decrescente, mantendo a ordem original nos empates
export const porContagem = linhas => linhas.map((l, i) => ({...l, i})).sort((a, b) => b.c - a.c || a.i - b.i);

export function mediana(contagens, min) {
  const n = contagens.reduce((a, b) => a + b, 0); if (!n) return null;
  const val = k => { let acc = 0; for (let j = 0; j < contagens.length; j++) { acc += contagens[j]; if (acc > k) return min + j; } };
  return n % 2 ? val((n - 1) / 2) : (val(n / 2 - 1) + val(n / 2)) / 2;
}

export function notaBorda(k, n) {
  const partes = [];
  for (let i = 1; i <= k; i++) {
    const p = k - i;
    partes.push(i === 1 ? `${p} ${p === 1 ? 'ponto' : 'pontos'} para o 1.º lugar` : `${p} para o ${ordinal(i)}`);
  }
  const lista = partes.length > 1 ? partes.slice(0, -1).join(', ') + ' e ' + partes.at(-1) : partes[0];
  return `Contagem de Borda: ${lista}. Máximo possível: ${n * (k - 1)} pontos.`;
}

// ------------------------------------------------------------------ contas por pergunta (sem HTML)
export function analisar(r) {
  const q = r.pergunta, n = r.n, c = r.contagens || [], op = q.opcoes || [];
  if (q.tipo === 'unica' || q.tipo === 'multipla') {
    const linhas = porContagem(op.map((o, i) => ({rot: o, c: c[i] || 0}))).map(l => ({...l, p: n ? 100 * l.c / n : 0}));
    return {tipo: q.tipo, n, linhas, max: q.maxEscolhas};
  }
  if (q.tipo === 'ordenar') {
    const prim = r.primeiros || [];
    const linhas = porContagem(op.map((o, i) => ({rot: o, c: c[i] || 0, prim: prim[i] || 0})));
    const topo = linhas[0]?.c || 0;
    return {tipo: q.tipo, n, linhas: linhas.map(l => ({...l, p: topo ? 100 * l.c / topo : 0, pPrim: n ? 100 * l.prim / n : 0})), k: op.length};
  }
  if (q.tipo === 'escala') {
    const linhas = c.map((x, j) => ({rot: String(q.min + j), c: x, p: n ? 100 * x / n : 0}));
    return {tipo: q.tipo, n, linhas, min: q.min, max: q.max, media: r.media == null ? null : Number(r.media),
      mediana: mediana(c, q.min), legendas: op.length === 2 ? op : null};
  }
  if (q.tipo === 'texto') return {tipo: q.tipo, n};
  throw new Error(`tipo desconhecido: ${q.tipo}`);
}

