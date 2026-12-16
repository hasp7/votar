#!/usr/bin/env node
// Gera a página de resultados de uma sala (<sala>/resultados/index.html) e o texto do email aos participantes,
// a partir da exportação da sala (votar_exportar) e de um sessao.json escrito à mão (ver modelo/sessao.exemplo.json).
//
//   node ferramentas/resultados.mjs <exportacao.json> <sessao.json> [--email <ficheiro.txt>] [--seco]
//
//   --email  escreve o email nesse ficheiro (por omissão sai no terminal)
//   --seco   não escreve a página; mostra só os avisos e o email
//
// Regras que o gerador impõe:
//   - respostas abertas (tipo «texto») nunca saem em bruto: a pergunta precisa de «temas» triados no sessao.json,
//     ou de «ocultar: true»;
//   - não escreve por cima de um index.html que não tenha sido gerado por ele (ex.: spp26/resultados, feito à mão);
//   - sem dependências, sem rede; a página sai com CSP fechada e sem style="" (as barras entram por CSSOM).
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const MARCA = '<!-- gerado por ferramentas/resultados.mjs; editar o sessao.json e gerar de novo -->';
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://hasp7.github.io/votar/';
const SALA_RE = /^[a-z0-9-]+(\/[a-z0-9-]+){0,2}$/;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const num = (x, casas = 1) => x.toLocaleString('pt-PT', {minimumFractionDigits: casas, maximumFractionDigits: casas});
export const pct = x => num(x) + ' %';
const dataPct = x => String(Math.round(x * 10) / 10);
const ordinal = i => `${i}.º`;

// Ordena por contagem decrescente, mantendo a ordem original nos empates
const porContagem = linhas => linhas.map((l, i) => ({...l, i})).sort((a, b) => b.c - a.c || a.i - b.i);

function mediana(contagens, min) {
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

// ------------------------------------------------------------------ validação
function validar(exp, ses) {
  const avisos = [], erros = [];
  if (!exp || exp.ok !== true || !Array.isArray(exp.perguntas)) erros.push('a exportação não tem o formato de votar_exportar (ok, sala, perguntas)');
  if (exp && !SALA_RE.test(exp.sala || '')) erros.push(`sala inválida: ${exp?.sala}`);
  if (ses.sala && exp && ses.sala !== exp.sala) erros.push(`o sessao.json é da sala ${ses.sala} e a exportação da sala ${exp.sala}`);
  for (const l of ses.links || []) if (!/^(https:\/\/|\.{0,2}\/|[a-z0-9-]+\/)/.test(l.url || '')) erros.push(`link recusado (só https ou relativo): ${l.url}`);
  const conf = ses.perguntas || {};
  for (const r of exp?.perguntas || []) {
    const q = r.pergunta, cfg = conf[q.id] || {};
    if (q.tipo === 'texto' && !cfg.ocultar) {
      if (!Array.isArray(cfg.temas) || !cfg.temas.length) erros.push(`a pergunta aberta «${q.id}» precisa de «temas» triados no sessao.json, ou de «ocultar: true»`);
      for (const t of cfg.temas || []) if (!Number.isInteger(t.n) || t.n < 1 || t.n > r.n) erros.push(`tema «${t.nome}» da pergunta «${q.id}»: n tem de ser inteiro entre 1 e ${r.n}`);
    }
    const arrobas = JSON.stringify(r.textos || []).split('@').length - 1;
    if (arrobas) avisos.push(`a pergunta «${q.id}» tem ${arrobas} «@» nas respostas abertas: triar antes de escrever os temas`);
    if (!r.n && !cfg.mostrar) avisos.push(`a pergunta «${q.id}» não teve votos e fica de fora (mostrar: true para a incluir)`);
  }
  for (const id of Object.keys(conf)) if (!(exp?.perguntas || []).some(r => r.pergunta.id === id)) avisos.push(`o sessao.json fala da pergunta «${id}», que não está na exportação`);
  return {avisos, erros};
}

// ------------------------------------------------------------------ HTML
function cartao(r, a, cfg, i) {
  const q = r.pergunta;
  const rotTipo = {multipla: ' · escolha múltipla', ordenar: ' · ordenar', escala: ` · escala ${q.min} a ${q.max}`, texto: ' · resposta aberta'}[q.tipo] || '';
  let corpo = '';
  const barra = (l, topo, valor, extra = '') =>
    `<li class="barra${topo ? ' topo' : ''}"><div class="rot"><span>${esc(l.rot)}</span><b>${valor}</b></div><div class="trilha"><div class="enche" data-pct="${dataPct(l.p)}"></div></div>${extra}</li>`;
  if (a.tipo === 'unica' || a.tipo === 'multipla') {
    const topo = a.linhas[0]?.c || 0;
    corpo = `<ul class="barras">${a.linhas.map(l => barra(l, topo && l.c === topo, l.c ? `${l.c} · ${pct(l.p)}` : '0')).join('')}</ul>`;
    if (a.tipo === 'multipla') corpo += `<p class="nota-fonte">Cada pessoa podia escolher até ${a.max} opções: as percentagens são sobre as ${a.n} pessoas que responderam e somam mais de 100 %.</p>`;
  } else if (a.tipo === 'ordenar') {
    corpo = `<ol class="barras">${a.linhas.map((l, j) => barra({...l, rot: `${ordinal(j + 1)} ${l.rot}`}, j === 0 && l.c > 0,
      `${l.c} ${l.c === 1 ? 'ponto' : 'pontos'}`, `<p class="primeiros">${l.prim} em 1.º lugar (${pct(l.pPrim)})</p>`)).join('')}</ol>` +
      `<p class="nota-fonte">${esc(notaBorda(a.k, a.n))}</p>`;
  } else if (a.tipo === 'escala') {
    const topo = Math.max(0, ...a.linhas.map(l => l.c));
    corpo = (a.legendas ? `<p class="legendas"><span>${a.min} · ${esc(a.legendas[0])}</span><span>${a.max} · ${esc(a.legendas[1])}</span></p>` : '') +
      `<ul class="barras">${a.linhas.map(l => barra(l, topo && l.c === topo, l.c ? `${l.c} · ${pct(l.p)}` : '0')).join('')}</ul>` +
      (a.media != null ? `<p class="resumo">Média <b>${num(a.media)}</b> · mediana <b>${num(a.mediana, Number.isInteger(a.mediana) ? 0 : 1)}</b></p>` : '');
  } else {
    const temas = [...cfg.temas].sort((x, y) => y.n - x.n);
    corpo = `<ul class="temas">${temas.map(t => `<li class="tema"><div class="tema-cab"><b>${esc(t.nome)}</b><span class="contagem" aria-label="${t.n} respostas">${t.n}</span></div>` +
      (t.exemplo ? `<p>«${esc(t.exemplo)}»</p>` : '') + '</li>').join('')}</ul>` +
      `<p class="nota-fonte">${a.n} respostas abertas, agrupadas em temas. Uma resposta pode caber em mais de um tema.</p>`;
  }
  const nota = cfg.nota ? `<p class="nota-fonte">${esc(cfg.nota)}</p>` : '';
  return `<article class="cartao"><p class="q">Pergunta ${i} · n = ${a.n}${rotTipo}</p><h3>${esc(q.texto)}</h3>${corpo}${nota}</article>`;
}

export function gerar(exp, ses, tema = null) {
  const {avisos, erros} = validar(exp, ses);
  if (erros.length) return {erros, avisos};
  const sala = exp.sala, conf = ses.perguntas || {};
  const rel = '../'.repeat(sala.split('/').length + 1);
  const titulo = ses.titulo || tema?.titulo || sala;
  const subtitulo = ses.subtitulo ?? tema?.subtitulo ?? '';
  const autor = ses.autor || tema?.autor || 'Hélder Palheira';
  const contactos = ses.contactos || tema?.contactos || [];
  const url = `${BASE}${sala}/resultados/`;
  const visiveis = exp.perguntas.filter(r => !conf[r.pergunta.id]?.ocultar && (r.n || conf[r.pergunta.id]?.mostrar));
  const analises = visiveis.map(r => [r, analisar(r), conf[r.pergunta.id] || {}]);
  const leitura = [].concat(ses.leitura || []);
  const desc = ses.descricao || `Resultados da sessão «${titulo}»: o que a sala votou.`;

  const html = `<!doctype html>
${MARCA}
<html lang="pt-PT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_PT">
<meta property="og:title" content="${esc(titulo)} · resultados da sessão">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<title>Resultados · ${esc(titulo)}</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="${rel}modelo/resultados.css">
${tema?.css ? `<link rel="stylesheet" href="${rel}temas/${esc(sala.split('/')[0])}/${esc(tema.css)}">\n` : ''}<script src="${rel}modelo/resultados.js" defer></script>
</head>
<body class="res">
<a class="salto" href="#conteudo">Saltar para o conteúdo</a>
<div class="pagina">
  <header class="cab">
    <div class="cab-txt">
      ${ses.evento ? `<p class="evento">${esc(ses.evento)}</p>` : ''}
      <h1>${esc(titulo)}</h1>
      ${subtitulo ? `<p class="sub">${esc(subtitulo)}</p>` : ''}
      <p class="bts">${(ses.links || []).map(l => `<a class="bt" href="${esc(l.url)}">${esc(l.rotulo)}</a>`).join('')}<a class="bt sec" href="#votacoes">O que a sala votou</a></p>
    </div>
${tema?.css ? '' : '    <button type="button" class="tema-bt" data-tema>☾ Modo escuro</button>\n'}  </header>
  <main id="conteudo">
${ses.sessao?.length ? `    <section class="sessao" aria-labelledby="h-sessao">
      <h2 id="h-sessao">A sessão</h2>
      ${[].concat(ses.sessao).map(p => `<p>${esc(p)}</p>`).join('\n      ')}
    </section>\n` : ''}    <section id="votacoes" aria-labelledby="h-votacoes">
      <h2 id="h-votacoes">O que a sala votou</h2>
      <p class="muted">Votação anónima no telemóvel. Cada pergunta teve um número diferente de respostas, e a sala não é uma amostra representativa.</p>
      <div class="grelha votos">
        ${analises.map(([r, a, cfg], i) => cartao(r, a, cfg, i + 1)).join('\n        ')}
      </div>
${leitura.length ? `      <div class="cartao leitura">
        <h3>Leitura <span class="etiqueta">inferência</span></h3>
        ${leitura.map(p => `<p>${esc(p)}</p>`).join('\n        ')}
      </div>\n` : ''}    </section>
  </main>
  <footer class="rodape">
    <p>${esc(autor)}${contactos.length ? ' · ' + contactos.map(esc).join(' · ') : ''}</p>
    <p>Votação ao vivo em hasp7.github.io/votar · sala ${esc(sala)}</p>
  </footer>
</div>
</body>
</html>
`;
  return {html, email: email(ses, analises, {titulo, autor, url}), avisos, erros: [], url, pasta: path.join(sala, 'resultados')};
}

// ------------------------------------------------------------------ email (texto simples, para enviar em BCC)
function linhaEmail(a, cfg) {
  const vivos = a.linhas?.filter(l => l.c > 0) || [];
  if (a.tipo === 'unica') {
    const [x, y] = vivos;
    return x ? `Mais escolhida: ${x.rot} (${x.c}, ${pct(x.p)})${y ? `; a seguir, ${y.rot} (${y.c}, ${pct(y.p)})` : ''}.` : 'Sem votos.';
  }
  if (a.tipo === 'multipla') return vivos.length ? `Mais escolhidas: ${vivos.slice(0, 2).map(l => `${l.rot} (${pct(l.p)} das pessoas)`).join(' e ')}.` : 'Sem votos.';
  if (a.tipo === 'ordenar') { const x = a.linhas[0]; return `Em 1.º lugar: ${x.rot} (${x.c} pontos; 1.º lugar para ${x.prim} ${x.prim === 1 ? 'pessoa' : 'pessoas'}).`; }
  if (a.tipo === 'escala') return a.media == null ? 'Sem votos.' : `Média ${num(a.media)} numa escala de ${a.min} a ${a.max} (mediana ${num(a.mediana, Number.isInteger(a.mediana) ? 0 : 1)}).`;
  const t = [...cfg.temas].sort((x, y) => y.n - x.n)[0];
  return `${a.n} respostas abertas, em ${cfg.temas.length} temas; o mais referido: ${t.nome} (${t.n}).`;
}

function email(ses, analises, {titulo, autor, url}) {
  const e = ses.email || {};
  const absoluto = u => new URL(u, url).href;
  const partes = [
    `Assunto: ${e.assunto || `Resultados da sessão «${titulo}»`}`, '',
    e.abertura || `Olá,\n\nObrigado por ter participado em «${titulo}»${ses.evento ? ` (${ses.evento})` : ''}. Deixo-lhe, em resumo, o que a sala votou.`, '',
    ...analises.flatMap(([r, a, cfg], i) => [`${i + 1}. ${r.pergunta.texto} (n = ${a.n})`, `   ${linhaEmail(a, cfg)}`, '']),
    `Os resultados completos, com todas as opções: ${url}`,
    ...(ses.links || []).map(l => `${l.rotulo}: ${absoluto(l.url)}`), '',
    e.fecho ?? 'Como indicado quando se inscreveu, o seu email é apagado depois deste envio.', '',
    'Cumprimentos,', autor,
  ];
  return partes.join('\n').replace(/ /g, ' ').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

// ------------------------------------------------------------------ linha de comandos
function lerJSON(f) { return JSON.parse(fs.readFileSync(f, 'utf8')); }

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = k => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
  const seco = args.includes('--seco'); if (seco) args.splice(args.indexOf('--seco'), 1);
  const fEmail = opt('--email');
  if (args.length !== 2) { console.error('uso: node ferramentas/resultados.mjs <exportacao.json> <sessao.json> [--email <ficheiro.txt>] [--seco]'); process.exit(2); }
  const exp = lerJSON(args[0]), ses = lerJSON(args[1]);
  const fTema = exp.sala && path.join(RAIZ, 'temas', exp.sala.split('/')[0], 'tema.json');
  const tema = fTema && fs.existsSync(fTema) ? lerJSON(fTema) : null;
  const out = gerar(exp, ses, tema);
  out.avisos.forEach(a => console.error('aviso: ' + a));
  if (out.erros.length) { out.erros.forEach(e => console.error('erro: ' + e)); process.exit(1); }
  if (!seco) {
    const dir = path.join(RAIZ, out.pasta), f = path.join(dir, 'index.html');
    if (fs.existsSync(f) && !fs.readFileSync(f, 'utf8').includes(MARCA)) { console.error(`erro: ${path.relative(RAIZ, f)} não foi gerado por esta ferramenta; não escrevo por cima`); process.exit(1); }
    fs.mkdirSync(dir, {recursive: true}); fs.writeFileSync(f, out.html);
    console.error(`página: ${path.relative(RAIZ, f)}  →  ${out.url}`);
  }
  if (fEmail) { fs.mkdirSync(path.dirname(path.resolve(fEmail)), {recursive: true}); fs.writeFileSync(fEmail, out.email); console.error(`email: ${fEmail}`); }
  else process.stdout.write('\n' + out.email);
}
