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
  if (q.tipo === 'texto') return {tipo: q.tipo, n, textos: r.textos || []};
  throw new Error(`tipo desconhecido: ${q.tipo}`);
}


// ------------------------------------------------------------------ nuvem de palavras (respostas abertas)
// Motor derivado da nuvem do AI Doutor (RESTART, 2026), sem os efeitos: conta palavras, junta singular e plural,
// e só deixa passar as que se repetem (mínimo 2): uma palavra dita por uma só pessoa nunca sai na página.
export const VAZIAS = new Set(('a o e é à às ao aos as os um uma uns umas de do da dos das em no na nos nas num numa por pelo pela ' +
  'pelos pelas para pra com sem sob sobre ou mas nem que se como mais menos muito muita muitos muitas pouco pouca não sim já há ' +
  'isto isso este esta estes estas esse essa esses essas aquele aquela aquilo seu sua seus suas meu minha nosso nossa lhe lhes ' +
  'eu tu ele ela nós eles elas me te nos vos entre até também só qual quais quem onde quando porque pois cada todo toda todos ' +
  'todas outro outra outros outras ainda assim tem têm ter haver vai vão fazer feito ser são está estão estar foi seria poder ' +
  'pode podem melhor maior mesmo mesma etc através forma modo algo coisa coisas').split(' '));
export const NUVEM_MINIMO = 2;

export function contarPalavras(textos, {minimo = NUVEM_MINIMO, max = 40, excluir = []} = {}) {
  const fora = new Set(excluir.map(w => String(w).toLowerCase())), m = new Map();
  for (const r of textos || []) for (const parte of (Array.isArray(r) ? r : [r]))
    for (const bruto of String(parte ?? '').toLowerCase().normalize('NFC').split(/[^\p{L}\p{N}-]+/u)) {
      const w = bruto.replace(/^-+|-+$/g, '');
      if (w.length < 3 || VAZIAS.has(w) || /^\d+$/.test(w)) continue;
      m.set(w, (m.get(w) || 0) + 1);
    }
  for (const w of [...m.keys()]) {
    if (!w.endsWith('s') || !m.has(w)) continue;
    const sg = w.slice(0, -1); if (!m.has(sg)) continue;
    const [fica, sai] = m.get(w) > m.get(sg) ? [w, sg] : [sg, w];
    m.set(fica, m.get(fica) + m.get(sai)); m.delete(sai);
  }
  return [...m].map(([w, n]) => ({w, n})).filter(x => x.n >= minimo && !fora.has(x.w))
    .sort((a, b) => b.n - a.n || a.w.localeCompare(b.w, 'pt')).slice(0, max);
}

// HTML estático da nuvem: tamanho em 6 classes pela raiz da frequência, ordem fixa (hash) para espalhar os tamanhos,
// as 3 mais repetidas com «topo», e data-ordem para o resultados.js as fazer aparecer da menos para a mais repetida.
export function nuvemHTML(palavras, nRespostas, minimo = NUVEM_MINIMO) {
  if (!palavras.length) return `<p class="nota-fonte">Nenhuma palavra se repetiu ${minimo} ou mais vezes: a nuvem fica vazia.</p>`;
  const mx = palavras[0].n, mn = palavras.at(-1).n;
  const hash = w => [...w].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7);
  const ordem = new Map([...palavras].reverse().map((x, i) => [x.w, i]));
  const topo = new Set(palavras.slice(0, 3).map(x => x.w));
  const itens = [...palavras].sort((a, b) => hash(a.w) - hash(b.w)).map(x => {
    const t = mx === mn ? 0.5 : Math.sqrt((x.n - mn) / (mx - mn));
    return `<li class="w${1 + Math.round(t * 5)}${topo.has(x.w) ? ' topo' : ''}" data-ordem="${ordem.get(x.w)}">${esc(x.w)}<span class="sr"> (${x.n})</span></li>`;
  });
  return `<figure class="nuvem-bloco"><ul class="nuvem" aria-label="Palavras que mais se repetiram, com o número de vezes">${itens.join('')}</ul>` +
    `<figcaption class="nota-fonte">As ${palavras.length} palavras que aparecem pelo menos ${minimo} vezes em ${nRespostas} respostas abertas. ` +
    `O tamanho cresce com o número de vezes; as três mais repetidas estão destacadas. Palavras ditas uma só vez ficam de fora.</figcaption></figure>`;
}
