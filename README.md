# votar

Votação ao vivo para apresentações: a plateia lê o código QR do diapositivo, vota no telemóvel e
o orador vê os resultados no ecrã. Sem Google, sem contas e sem nomes.

**Página da plateia:** `https://hasp7.github.io/votar/<sala>/`

## Como funciona

```
 deck (deck-imersivo, a-poll)            telemóveis                      Supabase «votacoes» (UE)
 ─────────────────────────────           ──────────────────              ──────────────────────────
 entra no diapositivo  ── abrir ─────────────────────────────────────▶  guarda a pergunta, abre-a
                                          a cada 3 s: estado ─────────▶  devolve a pergunta aberta
                                          toque numa opção: votar ────▶  conta (1 voto por telemóvel)
 tecla R  ─────────────── resultados ────────────────────────────────▶  devolve só os totais
```

- **Sala** é o que vem no endereço (`spp26`, `egas/m0/t1`): letras minúsculas, algarismos e hífens,
  até três níveis. Quem abre uma sala nova com uma chave (mínimo 8 caracteres) fica dono dela.
- **Fonte única:** a pergunta é enviada pelo deck quando o diapositivo abre. Se o texto ou as opções
  mudarem, os votos antigos dessa pergunta são apagados.
- **Tipos:** escolha única, escolha múltipla (com máximo) e escala de 1 a N com legendas.
- **Votar outra vez** substitui o voto anterior, até a pergunta fechar.

## Tema por evento

Uma sala cujo primeiro nível tem pasta em `temas/` usa o tema dessa pasta (ex.: `spp26` e `spp26/…` usam
`temas/spp26/`). Sem pasta, a página fica com o aspeto neutro.

- `tema.json`: `titulo` e `subtitulo` (em cima), `autor` e `contactos` (rodapé, à esquerda), `agradecimento`
  (em baixo, discreto) e `css`. Tudo entra como texto, nunca como HTML.
- `tema.css`: cores, fontes e marca de água do template da apresentação. Fontes e imagens ficam na própria
  pasta (a CSP só deixa carregar do próprio site); fontes com a licença ao lado (`OFL.txt`).
- «Pergunta x de y» no rodapé, à direita, quando o deck envia `ordem` e `total` ao abrir a pergunta.

## Aviso da sala

Depois da sessão, o dono da sala pode deixar um aviso a quem ainda tem a página aberta: um texto curto
(até 280 caracteres) e, se quiser, um link `https` com rótulo. Aparece fora das perguntas, por cima do
cartão da lista de espera, e chega aos separadores abertos sem recarregar (a página lê-o a cada ciclo).
Separadores carregados antes desta versão só o veem depois de recarregar.

```js
// na consola do browser, com a chave da sala (nunca em ficheiros)
await fetch('https://tlqnhpvdzgyqwmextemq.supabase.co/rest/v1/rpc/votar_aviso', {method: 'POST',
  headers: {apikey: '<chave_publicavel>', 'Content-Type': 'application/json'},
  body: JSON.stringify({p_sala: 'spp26', p_chave: '<chave da sala>', p_texto: 'O protótipo está pronto.',
    p_link: 'https://…', p_rotulo: 'Ver o protótipo'})}).then(r => r.json());
// p_texto vazio retira o aviso
```

## Resultados de uma sala (modelo)

Depois da sessão, a página pública dos resultados e o email aos participantes saem do mesmo gerador, a partir
da exportação da sala e de um `sessao.json` escrito à mão (ver `modelo/sessao.exemplo.json`):

```bash
node ferramentas/resultados.mjs <exportacao.json> <sessao.json> --email <email.txt>
# → <sala>/resultados/index.html (publica-se com o merge) e o email em texto simples, para enviar em BCC
```

- **Exportação:** `votar_exportar` com a chave da sala, na consola do browser como o aviso acima; guardar o JSON
  fora do repositório (tem as respostas abertas em bruto).
- **Contas:** única e múltipla em % de quem respondeu, ordenar por contagem de Borda (com «n em 1.º lugar»),
  escala com distribuição, média e mediana. Opções por contagem decrescente.
- **Respostas abertas** nunca saem em bruto: a pergunta precisa de `temas` triados no `sessao.json` (nome,
  contagem, paráfrase opcional), de `nuvem` ou de `ocultar: true`. Um «@» nas respostas dá aviso.
- **Nuvem de palavras** (`"nuvem": true`, ou `{"minimo": 2, "excluir": ["nome"]}`): só entram palavras que se
  repetem pelo menos 2 vezes (o gerador recusa mínimo 1), sem palavras vazias e com singular e plural juntos.
  O gerador avisa com a lista; o que identifique alguém vai para `excluir` antes da prévia. Pode juntar-se aos
  `temas`. Aspeto sóbrio: tamanho pela raiz da frequência, as três primeiras na cor de ênfase, entrada só em fade
  (nenhuma com `prefers-reduced-motion`). O motor vem da nuvem do AI Doutor (RESTART 2026), sem os efeitos.
- **Tema:** a página usa `modelo/resultados.css` e, se houver, `temas/<evento>/tema.css`, que manda nas cores e
  na fonte. Sem tema, fica neutra e com botão claro/escuro.
- **Proteção:** não escreve por cima de um `index.html` que não tenha gerado (ex.: a
  `spp26/resultados`, que tem outro propósito: devolver à sala o protótipo construído a partir das ideias).
- **Resumo da apresentação (opcional):** com um bloco `resumo` no `sessao.json`, sai também
  `<sala>/resultados/resumo/index.html`, e a página de resultados ganha um cartão que o abre. A página leva
  a conclusão da sessão numa frase, os destaques por pergunta (número grande, um ponto por pessoa ou barras,
  resposta certa com explicação), «para levar» e «sobre o que falámos». Os números vêm sempre da exportação.
  O texto é escrito à mão e não inventa nada. Animações só ao fazer scroll, e nenhuma com «reduzir
  movimento». Estrutura em `modelo/sessao.exemplo.json`.
- **Teste:** `node tests/modelo-resultados.test.mjs` (sem rede; as perguntas 1 a 4 da exportação de exemplo
  repetem os totais públicos da spp26, só para verificar as contas, e têm de dar os mesmos números).

## Privacidade

- Cada telemóvel tem só um código aleatório guardado no próprio telemóvel. Não se pede nome,
  e-mail nem contacto, e as tabelas não guardam IPs.
- A página só fala com o Supabase (política de segurança no próprio HTML), não carrega fontes,
  bibliotecas nem estatísticas de terceiros.
- A chave do orador é guardada só em hash (bcrypt). Os votos individuais nunca saem da base de
  dados: a API só devolve totais.
- O Supabase e o GitHub registam IPs nos seus registos de acesso, como qualquer site.

## Ficheiros

| Ficheiro | O quê |
|---|---|
| `index.html`, `404.html` | A página (iguais: o GitHub Pages serve o `404.html` para qualquer `/votar/<sala>/`) |
| `app.js`, `app.css` | Lógica e estilo; sem dependências |
| `supabase/migrations/` | Esquema da base de dados (fonte de verdade) |
| `temas/<evento>/` | Tema de um evento (ver acima) |
| `tests/api.test.mjs` | 66 verificações da API: votos válidos e inválidos, chave, tabelas fechadas |
| `tests/pagina.test.mjs` | 58 verificações da página, com tema e sem tema, com 3 telemóveis simulados contra a base real |
| `ferramentas/resultados.mjs`, `resumo.mjs`, `comum.mjs`, `modelo/` | Gerador da página de resultados, do resumo da apresentação e do email de uma sala (ver acima) |
| `tests/modelo-resultados.test.mjs` | Verificações do gerador, sem rede |

```bash
node tests/api.test.mjs https://tlqnhpvdzgyqwmextemq.supabase.co <chave_publicavel>
node tests/pagina.test.mjs <chave_publicavel>     # precisa do chromium
```

Os testes usam salas `teste/…`; apagar no fim com `delete from votar.salas where sala like 'teste/%';`.

## Base de dados

Projeto Supabase `votacoes` (`tlqnhpvdzgyqwmextemq`, eu-central-1, plano gratuito). A chave
publicável em `app.js` é pública por desenho; não dá acesso às tabelas.

- Alterações ao esquema: nova migração em `supabase/migrations/`, aplicada depois ao projeto.
- O plano gratuito pausa o projeto ao fim de cerca de uma semana sem uso. Antes de uma sessão,
  abrir a página de uma sala qualquer (ou o painel do Supabase) para o acordar.

## Resultados da spp26 (páginas estáticas)

`spp26/resultados/` é a página da sessão do 42.º Congresso de Pneumologia (28/11/2026): votações agregadas, ideias
Wild card e os protótipos construídos a partir delas. Não fala com o Supabase: CSP com `connect-src 'none'`.

- `index.html`: landing (resultados q1–q3, temas da q4, protótipos). Dados copiados à mão do CSV agregado, sem emails.
- `dpoc/`: protótipo de monitorização DPOC (CAT, mMRC, SGRQ, LCADL). `escalas.js` é a fonte única das escalas
  (cotação, limiares só de fontes verificadas, descrição, modo de usar, bibliografia com PMID/DOI); `dpoc.js` trata do
  código pseudónimo, da evolução e do ficheiro FHIR R4 (etiqueta `HTEST`, recusa ficheiros sem ela; SNOMED CT
  internacional no CAT, SGRQ e graus do mMRC, confirmados no Ontoserver; LCADL só com código local). Nada é guardado.
  Interface revista pelas HIG da Apple e WCAG: utente sempre à vista, escalas que abrem, erros junto ao item, «pior»/«melhor»
  em palavras, sem mensagens com temporizador; bordas de controlo ≥ 3:1 e texto ≥ 4,5:1 (verificado no teste).
- `como-foi-construido/`: processo, prompts, ferramentas, o que foi verificado e por quem, riscos.
- `comum/`: identidade SPP (as fontes e as velas vêm de `temas/spp26/`).
- Teste: `node tests/resultados.test.mjs [pasta-capturas] [--og]` (Chromium sem janela, sem rede; `--og` refaz `og.png`).

