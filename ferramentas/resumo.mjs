// Página de resumo da apresentação (<sala>/resultados/resumo/index.html), gerada pelo resultados.mjs quando o
// sessao.json tem o bloco «resumo». Junta o que a sala votou ao que se disse e ao que fica para levar:
//   título-conclusão → destaques por pergunta → «para levar» → «sobre o que falámos» → fonte.
// Mesmas regras da página de resultados: texto sempre escapado, CSP fechada, sem style="" (CSSOM no resumo.js).
import {esc, num, dataPct, ordinal, analisar, contarPalavras, NUVEM_MINIMO} from './comum.mjs';
const nuvemCfg = cfg => !cfg?.nuvem ? null : cfg.nuvem === true ? {minimo: NUVEM_MINIMO, excluir: []} : {minimo: NUVEM_MINIMO, excluir: [], ...cfg.nuvem};

const MAX_PONTOS = 120;
const inteiro = x => Math.round(x);
const lista = xs => xs.length > 1 ? xs.slice(0, -1).join(', ') + ' e ' + xs.at(-1) : String(xs[0] ?? '');
const nomeOpcao = (q, i) => q.opcoes?.[i] ?? '';

export function validarResumo(exp, ses) {
  const R = ses.resumo, erros = [];
  if (!R) return erros;
  if (!R.titulo) erros.push('resumo: falta o «titulo» (a conclusão principal da sessão, numa frase)');
  for (const d of R.destaques || []) {
    const r = (exp.perguntas || []).find(p => p.pergunta.id === d.pergunta);
    if (!r) { erros.push(`resumo: a pergunta «${d.pergunta}» não está na exportação`); continue; }
    const q = r.pergunta;
    if (ses.perguntas?.[q.id]?.ocultar) erros.push(`resumo: a pergunta «${q.id}» está oculta nos resultados`);
    if (d.certa != null && (!['unica', 'multipla'].includes(q.tipo) || !Number.isInteger(d.certa) || d.certa < 0 || d.certa >= q.opcoes.length))
      erros.push(`resumo: «certa» da pergunta «${q.id}» tem de ser o índice (0, 1, …) de uma opção de escolha única ou múltipla`);
    if (d.forma === 'pontos' && q.tipo !== 'unica') erros.push(`resumo: «pontos» (um ponto por pessoa) só serve para escolha única (pergunta «${q.id}»)`);
  }
  for (const k of ['levar', 'falamos']) if (R[k] && !Array.isArray(R[k].itens)) erros.push(`resumo: «${k}» precisa de uma lista «itens»`);
  return erros;
}

// ------------------------------------------------------------------ peças
const contador = (valor, casas = 0, suf = '') =>
  `<span class="big" data-conta="${valor}" data-casas="${casas}" data-suf="${esc(suf)}">${esc(num(valor, casas) + suf)}</span>`;

function barras(linhas, {certa = null, valor}) {
  const topo = Math.max(0, ...linhas.map(l => l.c));
  return `<ul class="rbarras">${linhas.map(l => {
    const cls = certa != null ? (l.i === certa ? ' certa' : '') : (topo && l.c === topo ? ' topo' : '');
    return `<li class="rbar${cls}"><div class="rot"><span>${certa != null && l.i === certa ? '<b class="visto" aria-label="resposta certa">✓</b> ' : ''}${esc(l.rot)}</span><b>${valor(l)}</b></div>` +
      `<div class="trilha"><div class="enche" data-pct="${dataPct(l.p)}"></div></div></li>`;
  }).join('')}</ul>`;
}

// Um ponto por pessoa (escolha única): as opções por ordem de votos, a certa (se houver) a cheio
function pontos(a, certa) {
  const ordem = certa != null ? [...a.linhas].sort((x, y) => (y.i === certa) - (x.i === certa) || y.c - x.c) : a.linhas;
  const cor = (l, k) => certa != null ? (l.i === certa ? 'o0' : `o${Math.min(k, 3)}`) : `o${Math.min(k, 3)}`;
  const cls = new Map(ordem.map((l, k) => [l.i, cor(l, k)]));
  let n = 0;
  const dots = ordem.flatMap(l => Array.from({length: l.c}, () => `<i class="${cls.get(l.i)}" data-n="${n++}"></i>`)).join('');
  const legenda = ordem.filter(l => l.c).map(l =>
    `<li><span class="sw ${cls.get(l.i)}"></span><span>${esc(l.rot)}</span><b>${l.c} · ${inteiro(l.p)}&nbsp;%</b></li>`).join('');
  return `<div class="pontos" role="img" aria-label="${a.n} pontos, um por pessoa">${dots}</div><ul class="legenda">${legenda}</ul>`;
}

function destaque(r, d, cfg, nResultados) {
  const q = r.pergunta, a = analisar(r);
  let stat = '', vis = '', explica = '';
  if (a.tipo === 'unica' || a.tipo === 'multipla') {
    const alvo = d.certa != null ? a.linhas.find(l => l.i === d.certa) : a.linhas[0];
    const quem = a.tipo === 'multipla' ? 'pessoas' : 'votos';
    stat = `${contador(inteiro(alvo.p), 0, ' %')}<p><strong>${d.certa != null ? 'acertaram' : 'escolheram'}: «${esc(alvo.rot)}»</strong><br><span class="muted">${alvo.c} de ${a.n} ${quem}</span></p>`;
    vis = d.forma === 'pontos' && a.n <= MAX_PONTOS ? pontos(a, d.certa)
      : barras(a.linhas, {certa: d.certa, valor: l => l.c ? `${inteiro(l.p)}&nbsp;% (${l.c})` : '0'});
    if (a.tipo === 'multipla') vis += '<p class="muted nota">Podia escolher-se mais do que uma opção: as percentagens somam mais de 100&nbsp;%.</p>';
    if (d.certa != null || d.explicacao) explica = `<div class="explica"><p>${d.certa != null ? `<strong>A resposta certa: «${esc(nomeOpcao(q, d.certa))}».</strong> ` : ''}${esc(d.explicacao || '')}</p></div>`;
  } else if (a.tipo === 'ordenar') {
    const x = a.linhas[0];
    stat = `<span class="big">1.º</span><p><strong>${esc(x.rot)}</strong><br><span class="muted">em 1.º lugar para ${x.prim} de ${a.n} ${a.n === 1 ? 'pessoa' : 'pessoas'} · ${x.c} pontos</span></p>`;
    vis = barras(a.linhas.map((l, j) => ({...l, rot: `${ordinal(j + 1)} ${l.rot}`})), {valor: l => `${l.c} pontos`});
  } else if (a.tipo === 'escala') {
    stat = `${contador(a.media ?? 0, 1)}<p><strong>de média, numa escala de ${a.min} a ${a.max}</strong><br><span class="muted">mediana ${num(a.mediana ?? 0, Number.isInteger(a.mediana) ? 0 : 1)} · ${a.n} respostas</span></p>`;
    vis = (a.legendas ? `<p class="legendas"><span>${a.min} · ${esc(a.legendas[0])}</span><span>${a.max} · ${esc(a.legendas[1])}</span></p>` : '') +
      barras(a.linhas.map((l, j) => ({...l, i: j})), {valor: l => l.c ? `${inteiro(l.p)}&nbsp;% (${l.c})` : '0'});
  } else {
    const temas = [...(cfg.temas || [])].sort((x, y) => y.n - x.n);
    if (temas.length) {
      stat = `${contador(a.n)}<p><strong>ideias da sala</strong><br><span class="muted">agrupadas em ${temas.length} temas</span></p>`;
      vis = `<ul class="rtemas">${temas.map(t => `<li><span>${esc(t.nome)}</span><b>${t.n}</b></li>`).join('')}</ul>`;
    } else {   // só nuvem: as palavras mais repetidas, com o mesmo filtro da página de resultados
      const pal = contarPalavras(a.textos, nuvemCfg(cfg) || {}).slice(0, 8);
      stat = `${contador(a.n)}<p><strong>respostas abertas</strong><br><span class="muted">as palavras que mais se repetiram</span></p>`;
      vis = `<ul class="rtemas">${pal.map(x => `<li><span>${esc(x.w)}</span><b>${x.n}</b></li>`).join('')}</ul>`;
    }
  }
  const lado = [d.texto ? `<p class="texto">${esc(d.texto)}</p>` : '', explica].join('');
  return `<section class="dest revela"><div class="wrap">
  <p class="kick">${esc(d.kicker || `Pergunta ${nResultados}`)}</p>
  <h2>${esc(d.titulo || q.texto)}</h2>${d.titulo ? `\n  <p class="pq">«${esc(q.texto)}»</p>` : ''}
  <div class="dest-grid${lado ? '' : ' so'}"><div class="painel"><div class="stat">${stat}</div>${vis}</div>${lado ? `<div class="lado">${lado}</div>` : ''}</div>
</div></section>`;
}

// ------------------------------------------------------------------ página
export function gerarResumo(exp, ses, tema, {titulo, autor, url, MARCA}) {
  const R = ses.resumo, sala = exp.sala, conf = ses.perguntas || {};
  const rel = '../'.repeat(sala.split('/').length + 2);
  const porId = id => exp.perguntas.find(p => p.pergunta.id === id);
  // O rótulo «Pergunta N» segue a numeração da página de resultados (só perguntas visíveis)
  const visiveis = exp.perguntas.filter(r => !conf[r.pergunta.id]?.ocultar && (r.n || conf[r.pergunta.id]?.mostrar)).map(r => r.pergunta.id);
  const destaques = (R.destaques || []).map(d => destaque(porId(d.pergunta), d, conf[d.pergunta] || {}, visiveis.indexOf(d.pergunta) + 1));
  const usadas = (R.destaques || []).map(d => porId(d.pergunta));
  const maxN = Math.max(0, ...exp.perguntas.filter(r => !conf[r.pergunta.id]?.ocultar).map(r => r.n));
  const lv = R.levar, fl = R.falamos;
  const desc = R.lead || `Resumo da sessão «${titulo}»: o que a sala votou e o que fica para levar.`;

  return `<!doctype html>
${MARCA}
<html lang="pt-PT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src https://tlqnhpvdzgyqwmextemq.supabase.co; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<meta name="votar-visita" content="${esc(sala)} resumo">
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="article">
<meta property="og:locale" content="pt_PT">
<meta property="og:title" content="${esc(R.titulo)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}resumo/">
<title>Resumo · ${esc(titulo)}</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="${rel}modelo/resultados.css">
<link rel="stylesheet" href="${rel}modelo/resumo.css">
${tema?.css ? `<link rel="stylesheet" href="${rel}temas/${esc(sala.split('/')[0])}/${esc(tema.css)}">\n` : ''}<script src="${rel}modelo/resultados.js" defer></script>
<script src="${rel}modelo/resumo.js" defer></script>
</head>
<body class="rs">
<div class="progresso" aria-hidden="true"><i></i></div>
<a class="salto" href="#conteudo">Saltar para o conteúdo</a>
<header class="topo"><div class="wrap">
  <p class="meta">${esc(ses.evento || titulo)}</p>
  <p class="acoes"><a href="../">Todos os resultados</a>${tema?.css ? '' : '<button type="button" class="tema-bt" data-tema>☾ Modo escuro</button>'}</p>
</div></header>
<main id="conteudo">
<section class="heroi"><div class="wrap">
  <p class="kick">Resumo da apresentação · ${esc(titulo)}</p>
  <h1>${esc(R.titulo)}</h1>
  ${R.lead ? `<p class="lead">${esc(R.lead)}</p>` : ''}
  <ul class="numeros">
    <li>${contador(maxN)}<span>pessoas votaram</span></li>
    <li>${contador(usadas.length)}<span>${usadas.length === 1 ? 'pergunta em destaque' : 'perguntas em destaque'}</span></li>
    ${lv?.itens?.length ? `<li>${contador(lv.itens.length)}<span>${lv.itens.length === 1 ? 'ideia para levar' : 'ideias para levar'}</span></li>` : ''}
  </ul>
</div></section>
${destaques.join('\n')}
${lv?.itens?.length ? `<section class="levar revela"><div class="wrap">
  <h2>${esc(lv.titulo || 'Para levar para o trabalho')}</h2>
  <ol>${lv.itens.map(it => `<li><strong>${esc(it.titulo)}</strong>${it.texto ? `<p>${esc(it.texto)}</p>` : ''}</li>`).join('')}</ol>
</div></section>` : ''}
${fl?.itens?.length ? `<section class="falamos revela"><div class="wrap">
  <h2>${esc(fl.titulo || 'Sobre o que falámos')}</h2>
  ${fl.lead ? `<p class="lead">${esc(fl.lead)}</p>` : ''}
  <div class="cartoes">${fl.itens.map(it => `<article><h3>${esc(it.titulo)}</h3>${it.texto ? `<p>${esc(it.texto)}</p>` : ''}</article>`).join('')}</div>
</div></section>` : ''}
<section class="fecho"><div class="wrap">
  <a class="bt" href="../">Ver todos os resultados</a>
  ${(ses.links || []).map(l => `<a class="bt sec" href="${esc(new URL(l.url, url).href)}">${esc(l.rotulo)}</a>`).join('')}
</div></section>
</main>
<footer class="rodape"><div class="wrap">
  <p>Fonte: votação ao vivo durante a sessão, anónima, sem nomes nem contactos. ${usadas.length ? `Nas perguntas em destaque responderam ${lista(usadas.map(r => r.n))} pessoas, por esta ordem.` : ''} A sala não é uma amostra representativa.</p>
  <p>${esc(autor)} · sala ${esc(sala)}</p>
</div></footer>
</body>
</html>
`;
}
