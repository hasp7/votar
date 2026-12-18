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
t(gerar(exp, oculta).erros.some(e => e.includes('«q4» está oculta')), 'resumo com destaque de pergunta oculta: recusa');
oculta.resumo.destaques = oculta.resumo.destaques.filter(d => d.pergunta !== 'q4');
const ro = gerar(exp, oculta); t(!ro.erros.length && !ro.html.includes('resposta aberta'), 'texto com ocultar: fica de fora');
const temaGrande = copia(ses); temaGrande.perguntas.q4.temas[0].n = 99;
t(gerar(exp, temaGrande).erros.some(e => e.includes('entre 1 e 13')), 'tema com n maior do que as respostas: recusa');
const arroba = copia(exp); arroba.perguntas[3].textos = [['falar com x@y.pt']];
t(gerar(arroba, ses).avisos.some(a => a.includes('«@»')), 'aviso quando há «@» nas respostas abertas');

// ---- nuvem de palavras (respostas abertas, só palavras repetidas)
const nexp = copia(exp); nexp.perguntas[3].n = 10;
nexp.perguntas[3].textos = [['Tempo'], ['tempo para supervisionar'], ['Formação'], ['formação contínua'], ['literacia'], ['literacias'], ['Maria'], ['Maria'], ['autonomia'], ['tempo']];
const nses = copia(ses); nses.perguntas.q4 = {nuvem: {excluir: ['Maria']}};
const rn = gerar(nexp, nses);
t(!rn.erros.length, 'nuvem sem temas: gera');
const cn = rn.html.slice(rn.html.indexOf('Pergunta 4 ·'), rn.html.indexOf('Pergunta 5 ·'));
t(cn.includes('>tempo<span class="sr"> (3)</span>') && /class="w6 topo"/.test(cn), 'nuvem: contagem sem distinguir maiúsculas, a mais repetida no tamanho máximo e destacada');
t(cn.includes('>literacia<span class="sr"> (2)</span>'), 'nuvem: singular e plural juntos');
t(!cn.includes('autonomia') && !cn.includes('supervisionar') && !cn.includes('contínua'), 'nuvem: palavras ditas uma só vez ficam de fora');
t(!cn.toLowerCase().includes('maria'), 'nuvem: «excluir» tira a palavra');
t(!/style="/.test(rn.html) && !/<script>/.test(rn.html), 'nuvem: sem style="" nem script inline');
t(rn.avisos.some(a => a.includes('nuvem da pergunta «q4»: 3 palavras (tempo 3, formação 2, literacia 2)')), 'nuvem: aviso com as palavras para rever na prévia');
t(rn.email.includes('as palavras mais repetidas: tempo (3), formação (2), literacia (2)'), 'email: nuvem resumida quando não há temas');
t(rn.resumo.includes('as palavras que mais se repetiram') && rn.resumo.includes('<li><span>tempo</span><b>3</b></li>'), 'resumo: destaque de pergunta só com nuvem');
const n1 = copia(nses); n1.perguntas.q4.nuvem.minimo = 1;
t(gerar(nexp, n1).erros.some(e => e.includes('pelo menos 2')), 'nuvem com mínimo 1: recusa');
const nt = copia(nses); nt.perguntas.q4 = {nuvem: true, temas: ses.perguntas.q4.temas};
const rnt = gerar(nexp, nt); t(!rnt.erros.length && rnt.html.includes('class="nuvem"') && rnt.html.includes('Registos e documentação'), 'nuvem e temas juntos');

// ---- segurança da página
t(/connect-src https:\/\/tlqnhpvdzgyqwmextemq\.supabase\.co;/.test(r.html) && r.html.includes("form-action 'none'"), 'CSP fechada (rede só para o contador)');
t(r.html.includes('<meta name="votar-visita" content="teste/modelo resultados">'), 'contador de visitas: sala e página');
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


// ---- resumo da apresentação
const rs = r.resumo;
t(typeof rs === 'string' && rs.includes(ses.resumo.titulo), 'resumo gerado, com o título-conclusão');
t(r.html.includes('href="resumo/"') && r.html.includes('Resumo da apresentação'), 'resultados: cartão que abre o resumo');
t(!gerar(exp, (() => { const x = copia(ses); delete x.resumo; return x; })()).html.includes('resumo-cta') , 'sem «resumo», sem cartão nem página');
const c3r = rs.slice(rs.indexOf('Título do destaque'), rs.indexOf('Caça à referência'));
t((c3r.match(/<i class="o\d" data-n=/g) || []).length === 20, 'pontos: um por pessoa (20 na pergunta 3)');
t(c3r.indexOf('>Não<') < c3r.indexOf('>Não sei<') && c3r.includes('13 · 65&nbsp;%'), 'pontos: legenda por votos, com contagem e %');
const ref = rs.slice(rs.indexOf('Caça à referência'), rs.indexOf('<p class="kick">Pergunta 2</p>'));
t(ref.length > 100 && rs.indexOf('<p class="kick">Pergunta 3</p>') < rs.indexOf('Título do destaque'), 'resumo: «Pergunta N» com a numeração dos resultados');
t(rs.includes('Nas perguntas em destaque responderam 20, 24, 19, 21 e 13 pessoas, por esta ordem.'), 'resumo: fonte com as respostas por destaque');
t(ref.includes('acertaram: «C»') && ref.includes('data-conta="71"') && ref.includes('17 de 24 votos'), 'resposta certa: % de quem acertou (17/24 = 71 %)');
t(/rbar certa"><div class="rot"><span><b class="visto"/.test(ref) && ref.includes('A resposta certa: «C».'), 'resposta certa marcada e explicada');
t(rs.includes('em 1.º lugar para 14 de 19 pessoas · 47 pontos'), 'ordenar: 1.º lugar no destaque');
t(rs.includes('data-conta="3.62" data-casas="1"') && rs.includes('mediana 4'), 'escala: média a contar, com mediana');
t(rs.includes('ideias da sala') && rs.includes('<li><span>Registos e documentação</span><b>5</b></li>'), 'texto: só temas, com contagem');
t(rs.includes('Três ideias para levar para o trabalho') && (rs.match(/<li><strong>/g) || []).length === 3, 'faixa «para levar» com 3 itens');
t(rs.includes('Sobre o que falámos') && (rs.match(/<article><h3>/g) || []).length === 4, '«Sobre o que falámos» com 4 cartões');
t(rs.includes('href="../../../../modelo/resumo.css"') && rs.includes('href="../"'), 'resumo: caminhos relativos e regresso aos resultados');
t(!/style="/.test(rs) && !/<script>/.test(rs) && rs.includes('connect-src https://tlqnhpvdzgyqwmextemq.supabase.co;') && rs.includes('content="teste/modelo resumo"'), 'resumo: CSP fechada, contador, sem style="" nem script inline');
t(rs.includes('data-conta="24"') && rs.includes('pessoas votaram'), 'herói: maior n entre as perguntas visíveis');
const certaMa = copia(ses); certaMa.resumo.destaques[1].certa = 9;
t(gerar(exp, certaMa).erros.some(e => e.includes('«certa»')), 'certa fora das opções: recusa');
const pontosMul = copia(ses); pontosMul.resumo.destaques.push({pergunta: 'q6', forma: 'pontos'});
t(gerar(exp, pontosMul).erros.some(e => e.includes('só serve para escolha única')), 'pontos em escolha múltipla: recusa');
const semTit = copia(ses); delete semTit.resumo.titulo;
t(gerar(exp, semTit).erros.some(e => e.includes('falta o «titulo»')), 'resumo sem título-conclusão: recusa');
const xssR = copia(ses); xssR.resumo.titulo = '<script>alert(1)</script>';
t(!gerar(exp, xssR).resumo.includes('<script>alert'), 'resumo: texto escapado');

console.log(`\n${ok} OK, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
