// Teste do gerador de resultados (ferramentas/resultados.mjs). Sem rede, sem browser.
// Uso (na raiz do repositório): node tests/modelo-resultados.test.mjs
// As perguntas 1 a 4 da exportação de exemplo repetem os totais públicos da spp26: a página gerada tem de
// dar os mesmos números que spp26/resultados/index.html, que foi feita à mão.
import fs from 'node:fs';
import {gerar, analisar, notaBorda, MARCA} from '../ferramentas/resultados.mjs';

let ok = 0, falhas = 0; const t = (c, m) => { c ? ok++ : falhas++; console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); };
const ler = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const exp = ler('tests/fixtures/exportacao-exemplo.json'), ses = ler('modelo/sessao.exemplo.json');
const copia = o => JSON.parse(JSON.stringify(o));

// ---- números iguais aos da spp26
const r = gerar(exp, ses);
t(r.erros.length === 0, 'gera sem erros com o sessao.exemplo.json');
const spp = fs.readFileSync('spp26/resultados/index.html', 'utf8');
for (const s of ['14 · 77,8 %', '4 · 22,2 %', '13 · 65,0 %', '5 · 25,0 %', '2 · 10,0 %', '47 pontos', '30 pontos', '14 em 1.º lugar (73,7 %)', '3 em 1.º lugar (15,8 %)'])
  t(r.html.includes(s) && spp.includes(s.replace(/ /g, ' ')), `igual à spp26: ${s.replace(/ /g, ' ')}`);
t(notaBorda(4, 19) === 'Contagem de Borda: 3 pontos para o 1.º lugar, 2 para o 2.º, 1 para o 3.º e 0 para o 4.º. Máximo possível: 57 pontos.', 'nota de Borda igual à da spp26');
t(r.html.includes('data-pct="63.8"') && r.html.includes('data-pct="100"'), 'ordenar: barras relativas ao 1.º lugar (30/47 = 63,8)');
t(/1\.º Literacia em IA/.test(r.html) && /4\.º Avaliação e governação/.test(r.html), 'ordenar: opções por pontos, com ordinal');
const c3 = r.html.slice(r.html.indexOf('Pergunta 3 ·'), r.html.indexOf('Pergunta 4 ·'));
t(c3.indexOf('>Não<') < c3.indexOf('>Não sei<') && c3.indexOf('>Não sei<') < c3.indexOf('>Sim<'), 'única: opções por contagem decrescente');

// ---- escala e múltipla
const a5 = analisar(exp.perguntas[4]);
t(a5.mediana === 4 && a5.media === 3.62, 'escala: mediana 4 e média da base');
t(r.html.includes('Média <b>3,6</b> · mediana <b>4</b>') && r.html.includes('1 · Nada preparado'), 'escala: resumo e legendas');
t(analisar({...exp.perguntas[4], contagens: [0, 1, 1, 0, 0], n: 2}).mediana === 2.5, 'escala: mediana com n par');
t(r.html.includes('11 · 68,8 %') && r.html.includes('somam mais de 100 %'), 'múltipla: % sobre quem respondeu, com nota');

// ---- respostas abertas
t(r.html.includes('Registos e documentação') && !r.html.includes('respostas omitidas'), 'texto: só os temas, nunca as respostas em bruto');
const semTemas = copia(ses); delete semTemas.perguntas.q4;
t(gerar(exp, semTemas).erros.some(e => e.includes('«q4»')), 'texto sem temas: recusa');
const oculta = copia(ses); oculta.perguntas.q4 = {ocultar: true};
const ro = gerar(exp, oculta); t(!ro.erros.length && !ro.html.includes('resposta aberta'), 'texto com ocultar: fica de fora');
const temaGrande = copia(ses); temaGrande.perguntas.q4.temas[0].n = 99;
t(gerar(exp, temaGrande).erros.some(e => e.includes('entre 1 e 13')), 'tema com n maior do que as respostas: recusa');
const arroba = copia(exp); arroba.perguntas[3].textos = [['falar com x@y.pt']];
t(gerar(arroba, ses).avisos.some(a => a.includes('«@»')), 'aviso quando há «@» nas respostas abertas');

// ---- segurança da página
t(r.html.includes("connect-src 'none'") && r.html.includes("form-action 'none'"), 'CSP fechada');
t(!/style="/.test(r.html) && !/<script>/.test(r.html), 'sem style="" nem script inline');
const xss = copia(exp); xss.perguntas[0].pergunta.texto = '<img src=x onerror=alert(1)>';
t(!gerar(xss, ses).html.includes('<img src=x'), 'texto das perguntas escapado');
const mau = copia(ses); mau.links = [{rotulo: 'x', url: 'javascript:alert(1)'}];
t(gerar(exp, mau).erros.some(e => e.includes('link recusado')), 'link javascript: recusado');
const outra = copia(ses); outra.sala = 'spp26';
t(gerar(exp, outra).erros.some(e => e.includes('é da sala spp26')), 'sessao.json de outra sala: recusa');
t(r.html.includes(MARCA) && !spp.includes(MARCA), 'marca de geração (a spp26, feita à mão, não a tem e não é reescrita)');
t(r.html.includes('href="../../../modelo/resultados.css"'), 'caminhos relativos certos para sala de 2 níveis');
const comTema = gerar({...exp, sala: 'spp26'}, {...ses, sala: 'spp26'}, {titulo: 'T', css: 'tema.css'});
t(comTema.html.includes('href="../../temas/spp26/tema.css"') && comTema.pasta === 'spp26/resultados', 'tema do evento carregado depois do modelo');

// ---- email
t(!r.email.includes(' ') && r.email.includes('https://hasp7.github.io/votar/teste/modelo/resultados/'), 'email: texto simples com o link da página');
t(r.email.includes('(47 pontos; 1.º lugar para 14 pessoas)') && r.email.trim().endsWith('Hélder Palheira'), 'email: ordenar resumido e assinatura');
t(!/@/.test(r.email), 'email: sem endereços');

console.log(`\n${ok} OK, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
