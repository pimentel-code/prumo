# Prumo — anotações do projeto

Última sessão: **9 de setembro de 2026**.

## O que é

Aplicativo pessoal para anotar gastos, compromissos, tarefas e recados
escrevendo ou ditando uma frase solta. Nasceu como resposta ao "Meu Assessor"
(assistente pago que funciona no WhatsApp), sem as partes que não interessavam.

## Decisões que já estão tomadas

| Assunto | Decisão | Por quê |
|---|---|---|
| WhatsApp | **Fora** | Não envolver a Meta, nem risco de bloqueio de número |
| Acesso ao banco | **Fora** | Não dar extrato bancário a empresa nenhuma |
| Sincronizar com o PC | **Fora, por enquanto** | Ele não precisa; simplifica muito |
| Formato | **PWA** (página instalável) | Único jeito de instalar no iPhone sem a App Store, e é o mesmo código no Android |
| Tecnologia | HTML/CSS/JS puro, sem framework | Dura anos sem manutenção; ele consegue ler o código |
| Onde ficam os dados | **Só no aparelho** (`localStorage`) | Privacidade; em troca, backup é peça central |
| Inteligência | **Regras**, sem IA | Funciona sem internet e sem depender de conta nem de chave paga |
| Alarme na hora certa | **Delegado ao calendário do celular** (`.ics`) | O iPhone não deixa PWA agendar aviso; o calendário nativo faz isso perfeito |
| Hospedagem | GitHub Pages | Grátis, permanente, o código fica dele |
| Conta | **pimentel-code** (pessoal), não a do cartório | O Prumo é pessoal |
| Estratégia | Fase 1 agora, fase 2 depois de usar | Ajustar com base no uso real, não no palpite |

## Os arquivos

```
~/Projetos/Sistemas/Prumo/
├── index.html            a página e a estrutura das telas
├── estilo.css            visual, claro e escuro, margens de iPhone e Android
├── interpretador.js      o coração: transforma frase solta em registro
├── dados.js              guarda, lê, exporta e importa (localStorage)
├── calendario.js         gera o arquivo .ics e o link do Google Agenda
├── app.js                as quatro telas, a confirmação, os painéis
├── sw.js                 faz o app funcionar sem internet
├── manifest.webmanifest  nome, cores e ícones do app instalado
├── icones/               fio de prumo branco em fundo verde-azulado
└── testes/rodar.sh       roda tudo com o gjs (não precisa de Node)
```

## Como o interpretador decide

1. Acha a **hora** (`14h`, `14:30`, `8 da noite`, `meio-dia`) e marca esse pedaço.
2. Acha a **data** (`hoje`, `quinta`, `dia 12`, `12/03`, `semana que vem`, `daqui a 15 dias`).
3. Acha o **valor** no que sobrou — por isso "dia 12" nunca vira R$ 12,00.
4. Decide o **tipo** pelo verbo: `paguei` (passado) é gasto lançado, `pagar`
   (infinitivo) é tarefa a fazer. Hora presente puxa para compromisso.
5. Escolhe a **categoria** por palavra-chave, consultando primeiro as palavras
   que você mesmo ensinou ao corrigir.
6. O que sobrou da frase vira o **título**, sem as preposições soltas.

Regra fina: data sem ano que já passou, em compromisso ou tarefa, vira do ano
que vem — `consulta 12/03` dita em setembro marca 2027.

## Testes

```
~/Projetos/Sistemas/Prumo/testes/rodar.sh            tudo (leva ~10 s)
~/Projetos/Sistemas/Prumo/testes/rodar.sh rapido     só as instantâneas, sem navegador
```

São três camadas:

1. **24 frases no interpretador** — `gjs`, instantâneo.
2. **14 provas no app inteiro** com navegador simulado — `gjs`, instantâneo.
3. **15 provas num navegador de verdade** (Playwright), em tela de iPhone e de
   Android ao mesmo tempo. É a camada que alcança o que as outras não alcançam:
   toque nos botões, troca de telas, dado que sobrevive a reabrir o app,
   tamanho dos alvos de toque, e **o app abrindo sem internet**.

O Node.js foi instalado em 09/09/2026 (`pkexec dnf install nodejs npm`) só para
isso. Se algum dia o Node sumir, o `rodar.sh` avisa e pula a camada 3 sozinho —
as duas primeiras continuam funcionando.

O Safari de verdade não dá para testar aqui: o WebKit do Playwright espera
bibliotecas do Ubuntu que não existem no Fedora. O teste no iPhone continua
sendo no aparelho.

## Consertado em 09/09/2026 (achados pelas provas de navegador)

| O que estava errado | Por quê |
|---|---|
| A barra de busca aparecia **sempre**, sem tocar na lupa | `.entrada { display: flex }` vencia o `hidden` do HTML |
| A tela Dinheiro **rolava de lado** com valores altos | `1fr` na grade tem largura mínima automática |
| Marcar tarefa feita: alvo de 24×24 px | O dedo erra; agora são 44×44 invisíveis em volta do desenho de 24 |
| Setas de mês ‹ ›: alvo de 20×31 px | Idem — agora 44×44 |

Os três primeiros têm prova que **falha** se alguém desfizer a correção.

## No ar desde 09/09/2026

**https://pimentel-code.github.io/prumo/**

Repositório público em `github.com/pimentel-code/prumo`, conta pessoal
(a `2RIcartorio` segue guardada no `gh`; `gh auth switch` alterna).
Os commits usam o e-mail-máscara do GitHub, não o Gmail dele.

As 15 provas de navegador rodam também contra o site publicado:

```
PRUMO_URL=https://pimentel-code.github.io/prumo/ npx playwright test
```

Caminhos nas provas são **relativos** (`index.html`, não `/index.html`) — com
barra inicial o GitHub Pages perde a subpasta `/prumo/` e nada carrega.

## Como o aviso funciona (leia antes de reclamar que não tocou)

**O Prumo não toca alarme sozinho, e isso é de propósito.** O iPhone não deixa
uma página instalada agendar aviso, e notificação de verdade exigiria um
servidor — o que contraria "dados só no aparelho". Quem avisa é o **calendário
do próprio celular**: o botão **Pôr no calendário** gera um arquivo `.ics` com
alarme dentro, e o iPhone assume dali para a frente.

- Item **com hora** → evento na hora certa, alarme **30 min antes**.
- Item **sem hora** (tarefa "amanhã") → evento de dia inteiro, alarme **às 9h**.

Corrigido em 09/09/2026, depois do primeiro uso real:

| O que estava errado | Agora |
|---|---|
| Só **compromisso** oferecia o botão. "Me lembrar de X amanhã" vira **tarefa**, e tarefa não tinha caminho nenhum para o alarme | Tarefa com prazo também oferece |
| Ele precisava descobrir o botão sozinho, na lista | Ao guardar algo com data, aparece na hora: *"Guardado. Quer ser avisado na hora?"* |
| "me lembrar de pagar o IPTU" virava o título torto **"Me de pagar o IPTU"** | Vira **"Pagar o IPTU"** |

O título torto era ordem de lista: `acharPalavra` devolve a **primeira** que
casa, e `'lembrar'` vinha antes de `'me lembrar de'`. As frases compridas agora
vêm primeiro.

## O que falta

1. **Instalar no iPhone**: abrir o endereço **no Safari** (não no Chrome),
   Compartilhar → Adicionar à Tela de Início.
2. **Decidir sobre o botão de microfone dentro do app.** Hoje o ditado é pelo
   microfone do teclado, que funciona sempre e até sem internet no iPhone novo.
   Um botão próprio economizaria um toque, mas no iPhone usaria os servidores da
   Apple, ou seja, exigiria internet. Ficou a pergunta na mesa.
4. **Testar com frases reais dele** — é assim que se descobre o que o
   interpretador ainda não pega do jeito dele falar.

## Fase 2 (só depois de uma ou duas semanas de uso)

- Categorias trocadas pelas que aparecerem de verdade na vida dele
- Recorrências ("todo dia 10 vence o condomínio")
- Relatório do mês e exportar para planilha
- Notificação própria, **se** o calendário nativo não tiver bastado
- Ler foto de comprovante — deixado para depois de propósito: soa ótimo e quase
  ninguém usa

## Lembretes práticos

- No iPhone, instalar **só funciona pelo Safari** (Compartilhar → Adicionar à
  Tela de Início). Pelo Chrome do iPhone não aparece a opção.
- Enquanto não estiver publicado, dá para espiar do celular no mesmo wi-fi, mas
  sem instalar nem funcionar offline — isso exige endereço seguro (https).
- Os dados existem **só no aparelho**. Backup não é enfeite.

## Versão Android (21/11/2026)

APK próprio com **avisos tocados pelo próprio Prumo**, sem calendário e sem servidor.
O site (iPhone) continua igual, com o "Pôr no calendário".

- Embalado com **Capacitor 8** (`capacitor.config.json`, pasta `android/`).
  O mesmo código serve os dois: `Avisos.nativo` diz se está no app Android.
- `avisos.js`: a cada salvamento cancela e reagenda tudo (até 60 avisos mais próximos)
  pelo despertador do sistema (`@capacitor/local-notifications`, `allowWhileIdle`).
  Compromisso com hora: X min antes (Ajustes: na hora/10/30/60/120, padrão 30).
  Sem hora: 9h do dia. Notificação com botões **Adiar 10 min** e **Feito**.
- Permissão `USE_EXACT_ALARM` no manifesto: alarme exato liberado sem ir em Ajustes.
- Backup no Android: grava no app e abre o compartilhar (`@capacitor/filesystem` + `share`).
- Botão voltar do Android fecha painel/rascunho/busca antes de sair (`@capacitor/app`).
- **Gerar o APK:** `prumo apk` (ou `./montar-apk.sh`) → `Prumo.apk` nesta pasta.
  Precisa Java 21 (`jdk21-openjdk`) e o kit Android em `~/Android/Sdk`.
- **Chave de assinatura:** `~/.android/debug.keystore` (cópia em
  `~/Documentos/Prumo-chave-android`). Sem ela, a versão nova não instala por cima
  da antiga — teria que desinstalar e perder os dados.
- Provas: `testes/avisos-prova.js` (17, com Android simulado em `testes/stubs-android.js`).
  As provas rápidas agora rodam com Node quando não há `gjs` (CachyOS).
- Não testado em Android simulado: a virtualização (SVM) está desligada na BIOS.

### Alarme de verdade + microfone (21/11/2026, mesma noite)

- **Alarme:** frase com "alarme", "despertar" ou "acord…" (e hora) vira `alarme: true`;
  hora já passada hoje vai para amanhã. Também há a caixinha "⏰ Tocar como alarme"
  na confirmação/Editar. Alarme toca na hora exata (sem antecedência).
- Código nativo próprio em `android/app/src/main/java/io/github/pimentelcode/prumo/`:
  `Alarmes` (setAlarmClock + lista salva p/ reiniciar), `AlarmeReceiver`,
  `AlarmeService` (som de alarme do celular em volta + vibração, para sozinho em 10 min),
  `AlarmeActivity` (tela acesa por cima do bloqueio: Parar / Adiar 10 min),
  `PrumoPlugin` (ponte JS: definirAlarmes, testarAlarme, estadoAlarme, ouvir).
- **Microfone 🎤:** botão ao lado do Anotar (só no APK) abre o reconhecimento de
  voz do Android em pt-BR; o texto cai na mesma confirmação de quando se digita.
- Android 14+ pode negar "notificação em tela cheia": aí o alarme toca mas só
  aparece na barra. Ajustes → Alarme mostra o botão para liberar.

## 22/11/2026 — tutorial da primeira vez + visual novo

- Testado no celular dele (21–22/11): avisos, alarme e lançamento de gastos funcionando.
- **Tutorial** (`tutorial.js`): 6 telas que passam com o dedo (scroll-snap), na primeira
  abertura; fica marcado em `localStorage['prumo.tutorial.visto']`. Rever: Ajustes →
  "Ver o tutorial de novo". A tela de avisos muda entre app Android e site/iPhone.
  Botão "voltar" do Android anda para trás no tutorial.
- **Visual**: cada tipo tem cor própria (Saiu vermelho, Entrou verde, Compromisso azul,
  Tarefa âmbar, Anotação roxo) via `data-tipo` no CSS; selo à esquerda do item (emoji da
  categoria nos gastos, hora nos compromissos); "Entendi assim" na confirmação; exemplos
  tocáveis ao focar a caixa vazia; resumo do dia na aba Hoje; cartão de saldo e barras
  coloridas com % no Dinheiro; abas com marcador; topo em degradê com a data.
- **Ícone novo**: `python3 gerar-icones.py` refaz site, iPhone, mipmaps do Android (fundo
  adaptativo em `drawable/fundo_icone.xml`) e a splash. Antigos em
  `backups/antes-tutorial-visual-2026-11-22/`.
- Provas: 24 navegador × 2 telas = 48, incluindo 4 novas do tutorial/exemplos.

## 22/11/2026 (tarde) — widget, atalhos, parcelas, contas fixas e revisão

- **Widget 4×1** (`PrumoWidget.java`, `layout/widget_prumo.xml`): gasto de hoje + próximo
  compromisso/tarefa, botões 🎤 Falar e ✍️ Anotar. O JS manda o resumo a cada salvamento
  (`Avisos.atualizarWidget` → `Prumo.atualizarWidget`); o Java escolhe o que mostrar agora
  e o Android o redesenha a cada 30 min (virada do dia).
- **Atalhos do ícone** (`xml/shortcuts.xml`): Falar / Anotar. Widget e atalhos abrem a
  MainActivity com ação `…FALAR`/`…ANOTAR`; o JS busca com `acaoPendente()` na abertura e no
  `resume`. "Anotar" usa `mostrarTeclado()` (o foco sozinho não abre o teclado no Android).
- **Parcelas**: "TV 1.200 em 10x", "10x de 120", "parcelado em 12" → N lançamentos (`grupo`,
  `parcela: '3/10'`), centavos na última. Parcela de data futura não conta em "Saiu": entra em
  "Ainda vai sair". Editar → "Excluir todas as parcelas".
- **Contas fixas** (`Dados.fixas()`, entram no backup): "aluguel 900 todo dia 5", "por mês",
  "salário 4200 todo dia 5" (entrada). São virtuais: cada mês mostra a pagar até tocar em
  "Paguei", que cria um lançamento com `fixaId`. Se o dia já passou no mês da criação, começa
  no mês que vem. Aviso às 9h do vencimento com botões "Paguei" / "Lembrar amanhã".
- **Revisão do que ficou para trás**: faixa em Hoje → uma de cada vez (Já fiz / Amanhã /
  Semana que vem / Apagar). Aviso no domingo 19h (id 2) se houver atrasados; liga/desliga
  em Ajustes → Avisos. Notificação comum ganhou o botão "Amanhã".
- Corrigido: com a confirmação aberta o topo deixa de ser fixo (`body.confirmando`) —
  em celular pequeno o "Guardar" ficava escondido atrás das abas.
- Provas: 28 × 2 no navegador + 22 novas nas rápidas. Widget/atalhos só testáveis no aparelho.
- Tutorial atualizado (22/11, noite): + "Parcelas e contas fixas", "Nada fica acumulado" e, só no
  app Android, "Anote sem abrir o app" (widget/atalhos) → 9 telas no Android, 8 no site.
  Botão **?** fixo no topo (`#btAjuda`) reabre a apresentação a qualquer hora (além de Ajustes).

## 22/11/2026 (noite) — alarme por cima de tudo e "daqui a 40 minutos"
- Tela do alarme com o celular DESBLOQUEADO: o AlarmeService chama startActivity(AlarmeActivity)
  além da notificação de tela cheia. O Android só aceita se o Prumo tiver "aparecer sobre outros
  apps" (SYSTEM_ALERT_WINDOW, no manifest); sem ela vira só a faixa no alto, como antes.
  Ajustes e o recado de "Guardado" oferecem o botão de liberar (abrirAjustesSobrepor).
- interpretador.js: acharDaqui() — "daqui a 40 minutos", "daqui 2 horas", "em meia hora",
  "daqui a uma hora e meia", "em 1h30", números por extenso. Roda antes de acharHora.
  Item ganha naHora: o aviso toca na hora exata (sem os 30 min de antecedência), também no .ics.
- Alarme reconhece "alarma", "alarmar", "me chama/chame"; título só de palavras de alarme vira "Alarme".
- Spotify/Deezer no alarme: descartado (exige conta de desenvolvedor, internet e Premium; fere
  "dados só no aparelho"). Alternativa oferecida: escolher uma música salva no celular.

## 22/11/2026 — atualização automática pelo Obtainium
- Versão em android/versao.properties (codigo=N → versionCode N, versionName "1.N").
- `./publicar-apk.sh "o que mudou"` (ou `prumo atualizar "..."`): provas rápidas → soma 1 na
  versão → monta APK → commit + push (atualiza o site também) → release vN no GitHub com Prumo.apk.
- No celular, o Obtainium acompanha https://github.com/pimentel-code/prumo e instala sozinho.
- Primeira release: v1.2 (22/11/2026). gh no CachyOS logado em pimentel-code (2RIcartorio expirado).

## 22/11/2026 — compartilhar com amigos: teste × estável, aviso no app, convite
- Dois canais no GitHub:
  - `prumo atualizar "o que mudou"` → pré-release (TESTE). Só o Obtainium do dono, com
    "incluir pré-lançamentos", recebe. Vai para o ramo main.
  - `prumo aprovar` → vira release "latest" (ESTÁVEL) e empurra o código dela para o ramo
    `estavel`, de onde sai o site (GitHub Pages trocado de main para estavel em 22/11).
- atualizacao.js: o app Android pergunta à API do GitHub (releases/latest, nunca pré-release)
  no máximo a cada 6 h; versão maior que o versionCode instalado → faixa "Versão nova" em
  qualquer aba. "Atualizar": PrumoPlugin.instalarAtualizacao baixa o APK (só de
  github.com/pimentel-code/prumo/releases/download/) para o cache e abre o instalador.
  Primeira vez pede "Permitir desta fonte" (REQUEST_INSTALL_PACKAGES). Ajustes → Procurar atualização.
- instalar.html: página de convite (Android: baixa releases/latest/download/Prumo.apk com passo
  a passo; iPhone: Safari → Tela de Início; PC: QR code). QR em icones/convite-qr.{svg,png}
  (gerado com o pacote npm qrcode). `prumo convite` mostra link e QR.
- Só existe no ar depois do primeiro `prumo aprovar` (a página mora no ramo estavel).

## 22/11/2026 — parcelas ditas de vários jeitos (v1.4)
- Ele falou "comprei sapato de 200 reais em 4 vezes" e só entrou o valor cheio: o microfone do
  Android escreve número pequeno por extenso ("em quatro vezes"), e acharParcelas só aceitava
  algarismo. Agora aceita: por extenso (PARCELAS_FALADAS), "dividido/parcelado/parcelei/dividi",
  "no cartão em", "parcelas/prestações", "parcelei o sapato de 200 em 4" (verbo antes, "em N" depois).
- limparTitulo ignora pedaço só de pontuação ("Sapato de ," virava título).

## 22/11/2026 — compra parcelada: valor cheio no mês da compra, parcelas a partir do seguinte (v1.5)
- Pedido dele: "sapato 300 em 3x" → novembro mostra a compra de 300; dezembro a 1ª parcela de 100.
- criarParcelas cria um item `compra: n` (valor cheio, data da compra, mesmo grupo) que NÃO
  entra em soma nenhuma (somaNoTotal: Saiu, Ainda vai sair, Onde foi o dinheiro, gasto de hoje,
  widget) — senão o dinheiro contaria duas vezes. Parcelas: somarMeses(inicio, k + 1).
- Visual: valor cinza "300,00 em 3x" + "🛍️ compra em 3x · 1ª parcela em dezembro".
- Excluir pelo Editar apaga a compra e as parcelas. Compras antigas (antes da 1.5) ficam como estavam.

## 23/11/2026 — esfera ao abrir + visual escuro em degradê (v1.7, TESTE)
- Pedido dele a partir de um print do Dribbble: ao abrir, um cartão com esfera de partículas
  "como uma IA esperando". Decisões dele: aparece toda vez (chave em Ajustes → "Esfera ao abrir"),
  microfone espera o toque, e o app inteiro + a esfera nas cores da imagem.
- esfera.js: canvas com 3200 pontos (espiral de Fibonacci), degradê azul→roxo→rosa→laranja, pulsa com
  o volume da voz. Abre: ao iniciar, ao voltar após 10 min fora, no 🎤 da caixa e no "Falar" do widget.
  Mostra "o que entendeu" → Guardar (salvarRascunho) / Corrigir (fecha e deixa a confirmação completa);
  ✕ descarta. Por dentro é o interpretador de sempre (sem IA).
- Voz: método nativo novo `escutar` (SpeechRecognizer + RECORD_AUDIO, eventos vozVolume/vozParcial,
  `pararEscuta`); se falhar, cai na janelinha antiga (`ouvir`). Site: webkitSpeechRecognition se houver.
- Visual: sempre escuro (sem tema claro), --degrade/--degrade-botao no estilo.css; widget escuro com botão
  em degradê. Ícone e splash continuam verde-azulados (não mexi).
- NÃO testado no celular: permissão do microfone, esfera pulsando com a voz, widget novo.
- Backup do anterior em backups/antes-esfera-2026-11-23/.
- A prova "revisão do que ficou para trás" falha à noite (data em UTC no teste) — já falhava antes.
- 1.8 (TESTE, 23/11): ícone, ícone adaptativo (drawable/fundo_icone.xml) e splash refeitos no degradê pelo gerar-icones.py; splash agora escura com brilho e o ícone no meio. Backup dos antigos em backups/antes-esfera-2026-11-23/ (icones/ e res/).

## 23/11/2026 — miolo silencioso (v1.9, TESTE)
- Pedido dele: atualizar sem ninguém ver, no celular dele e no dos amigos.
- @capgo/capacitor-updater 8.54.2 em modo MANUAL, sem a nuvem da Capgo (statsUrl/updateUrl/channelUrl
  vazios no capacitor.config.json). miolo.js: notifyAppReady ao abrir (senão volta ao anterior em 10 s);
  4 s depois (e ao voltar ao app, no máx. a cada 30 min) lê /releases do GitHub, escolhe a mais nova com
  miolo.zip, liberada (ou de teste se Ajustes → "Versões de teste" ligado) e cujo [nativo:N] ≤ versionCode;
  baixa e chama next() → troca quando o app vai para o fundo. Versão que deu erro não é rebaixada.
- versao-miolo.js (PRUMO_MIOLO) e android/nativo-minimo.txt são gerados pelo publicar-apk.sh. Ele compara
  com a última tag: mudou android/, capacitor.config.json ou package*.json → nativo = versão nova
  (faixa "Versão nova" pede o APK); senão mantém → só o miolo, silencioso.
- atualizacao.js: a faixa só aparece se o [nativo:N] da última estável > instalado.
- 1.9 é nativa (traz a peça): amigos precisam instalar UMA vez pela faixa. Da 1.10 em diante, silencioso.
- Provas: testes/miolo-prova.js (11). Corrigida a prova da revisão (data em UTC à noite).
- NÃO testado em aparelho: a troca real do miolo e se os dados ficam (devem: mesma origem). Teste planejado:
  ele instala a 1.9, liga "Versões de teste", eu publico uma 1.10 só de miolo e ele confere.
- 1.11 (TESTE, 23/11): Ajustes refeitos no padrão Android/iPhone (tela cheia, grupos em cartão, ícones coloridos SVG, chaves, valor à direita, subpáginas avisar-antes/palavras/alarme/privacidade; App.subAjustes + voltar). Defeito pego no print: o clique passava o Event como 'sub' → painelAjustes ignora não-string.
- 1.12 (TESTE, 23/11, NATIVA): verde antigo que sobrou: windowSplashScreenBackground (abertura do Android 12+), AlarmeActivity (tela do alarme → degradê), AlarmeService/atalhos/lightColor, QR do convite (svg+png escuros). Aviso de backup saiu da tela principal (só nos Ajustes). Busca que achou: grep -i das cores antigas, incluindo 0xFF… do Java.
- 1.13 (TESTE, 23/11, só miolo): esfera FIXA na tela Hoje (EsferaHoje em esfera.js; <section id=esferaHoje> antes do #conteudo; atualizar() a cada render). Toque nela ou no 🎤 → escuta ali mesmo (pulsa com a voz, mostra o texto) → confirmação de sempre. Janela ao abrir REMOVIDA; janela só se a esfera estiver desligada. Desenho economiza: pausa fora da tela/aba e 30 fps parada. Ajustes: "Esfera na tela Hoje".
- 1.14 (TESTE, 23/11, NATIVA forçada com FORCAR_NATIVO=1): no celular dele o silencioso NÃO funcionou (ficou em 1.12, 'Procurar' não achou a 1.13; causa desconhecida, sem log). Mudanças: diário de etapas (prumo.miolo.diario) + Ajustes → Diagnóstico; notifyAppReady no início do iniciar(); versão do pacote '1.N'; falha não bloqueia para sempre (1 tentativa/dia, Procurar força); faixa a cada 30 min. Próximo: ele instala a 1.14, eu publico uma 1.15 só miolo e ele manda print do Diagnóstico.
- 1.15 (TESTE, 23/11, só miolo): dia vazio com esfera ligada = só a esfera centralizada (telaHoje devolve '' e body.hoje-vazio). Com itens no dia, a lista continua abaixo da esfera. Serve de teste do silencioso pós-1.14.
- 1.16 (TESTE, 23/11, só miolo): CAUSA do silencioso falhar = API do GitHub com limite de 60 consultas/h por IP (erro 403 visto no Obtainium; rate_limit 0 restantes). App agora lê canais.json (raw.githubusercontent.com, sem limite) com {estavel, teste}: {codigo, nativo, apk, miolo, notas}; API só de reserva. publicar-apk.sh grava o canal teste (canais.py), aprovar-apk.sh o estável (commit+push no main). Só a última de cada canal conta (versão que exige APK não cai para miolo antigo).
- 1.18 (TESTE, 23/11, NATIVA forçada): 2ª causa do silencioso = @capgo exige checksum (SHA-256 hex do zip) no download ('Checksum required' → 'Failed to download'); canais.py grava sha256, miolo.js manda checksum; sem sha (reserva pela API) não baixa miolo. Faixa avisa versão de teste a quem testa. Instalar por QR (~/Imagens/prumo-1.18-qr.png); depois 1.19 só miolo = prova.
- 23/11/2026: SILENCIOSO PROVADO no celular dele (1.18 → 1.19 sozinho, sem instalar). Causas que foram consertadas: limite 60/h da API (canais.json) e checksum SHA-256 obrigatório.

## Lembrete repetido (1.20, teste em 24/11/2026)
- Frases: "a cada 20 minutos", "a cada meia hora/hora/1h30", "de 20 em 20 min", "de meia em meia hora", "de hora em hora".
  Fim: "até as 18h", "até meia-noite", "por/durante 2 horas", "o dia todo" (até 22h). Sem fim dito: 3 horas. Mínimo 5 min, máximo 12 h.
- Vira compromisso com `repetir: { cada, ate }`; data/hora = 1º aviso (sem hora dita: agora + intervalo). `naHora` = sem antecedência.
- Android: notificação comum (canal avisos), ids "id#k", até 48 por série, MAX_AVISOS 150. Botões Parar (encerra a série agora, item fica) e Feito.
  Alarme só se a frase pedir ("alarme a cada 30 min").
- iPhone (.ics): um evento cobrindo a série, um VALARM por passo (o iPhone pode guardar só 2 avisos — NÃO conferido).
- Confirmação: campos "Lembrar a cada" e "Até"; compromisso com hora ganha o botão "🔁 Lembrar várias vezes".

## 25/11/2026 — fale do seu jeito + aviso 1 h e 30 min antes (1.27, TESTE, só miolo)
- Pedido dele: entender frase dita como se fala com outra pessoa ("preciso estar às 14h no médico"),
  e compromisso com hora avisar sozinho 1 h antes E 30 min antes.
- avisos.js: `antecedencias(item)` (lista) no lugar de um número só. Padrão PADRAO_ANTES = [60, 30];
  quem tinha avisoMinutos ≠ 30 continua com ele; o novo é `avisosAntes` (Ajustes → Avisar compromissos
  virou caixinhas, pode marcar vários: na hora, 10, 30 min, 1 h, 2 h, 1 dia; sempre fica um).
  `horarios(item)` devolve todos; `quando()` = o primeiro. plano(): 2º aviso com chave "id@1".
  Adiar 10 min: o adiado entra no lugar do que tocou, os seguintes continuam. Recado: "Avisos hoje às 13:00 e às 13:30".
- calendario.js (iPhone): o .ics leva até 2 VALARM (o iPhone guarda 2), padrão 60 e 30.
- interpretador.js:
  - hora por extenso e falada: "às duas da tarde", "às 10 e meia", "sete e quinze", "meio-dia e meia",
    "quinze para as três". "às duas" só vira hora se não vier um nome depois ("as duas camisas" não).
  - hora de 1 a 5 sem período = da tarde ("reunião às 3" = 15h), MENOS com alarme/acordar/madrugada/cedo.
  - períodos (só se não houver hora): cedo 8h, de manhã 9h, começo da tarde 13h, à tarde 15h, fim da tarde 17h,
    fim do dia 18h, à noite 19h, hora do almoço 12h, depois do almoço 13h → item.periodo + naHora (avisa NA hora).
  - "me avisa meia hora antes", "2 horas antes", "com 15 minutos de antecedência", "um dia antes" → item.avisoAntes
    (só esse aviso). Vem antes da hora (senão "2 horas" vira 02:00).
  - título sem muletas da fala: tenho/tô com/vou/fui no/marquei/estar… ("tenho médico" → "Médico");
    em TAREFA o "ir" fica ("Ir no correio"). Gírias de gasto: deu, deixei, ficou (em), gastamos; posto/abasteci = Transporte;
    categoria aceita plural ("pizzas"). Tarefa com dinheiro ("pagar os 50 reais") mantém o valor no título.
- testes/naturais.js: 62 frases faladas com o resultado esperado (roda no rodar.sh e TRAVA a publicação se falhar).
- Tutorial: tela nova "Fale do seu jeito" (nova: 27). Exemplo da caixa vazia: "preciso estar às duas da tarde no médico".
- Fica de fora (não tem como): "comprar pão quando voltar" não vira horário.

## 25/11/2026 — alarme/compromisso que repete nos dias da semana (1.28, TESTE, só miolo)
- Pedido dele: "alarme às 4h45 de segunda a sexta", falando ou digitando.
- interpretador.js: acharSemana (antes da data) → item.semana = [0..6] (0 = domingo). Entende: "de segunda a sexta",
  "seg a sex", "dias úteis", "durante a semana", "todo dia/todos os dias/diariamente" (sem número depois — "todo dia 5" é
  conta fixa), "fim de semana", "toda segunda e quarta", "às terças e quintas", "segundas, quartas e sextas", "toda sexta".
  Um dia só sem "toda"/plural ("na sexta", "pagar a luz segunda") continua data comum. data = a PRÓXIMA vez.
  proximaDaSemana() e rotuloSemana() ficam no interpretador (usados por avisos/app). Constante DIAS_ABREVIADOS
  (DIA_CURTO já existe no app.js — nome repetido quebra tudo).
- avisos.js: semanais() agenda as próximas 6 semanas (DIAS_A_FRENTE 42, até 31 por item) — alarme na hora, compromisso
  com as antecedências (1 h e 30 min). Sem mexer no Java: a lista é renovada a cada abertura do app/salvamento.
  LIMITE: se o app ficar 6 semanas sem abrir, os alarmes acabam (para resolver de vez: o Java reagendar sozinho = APK).
  rolarSemanais() (no render e no reagendarTudo): passou a vez → data vai para a próxima; não conta como "ficou para trás".
  "Feito" (lista ou notificação) num semanal = pularSemanal (vai para a próxima vez); para acabar, Apagar no Editar.
- Confirmação/Editar: campo "Repete" com D S T Q Q S S (camposSemana, liga/desliga sem re-render); botão
  "📆 Repetir nos dias" em compromisso com hora. Lista: "🔁 de segunda a sexta". Recado: "Alarme de segunda a sexta às 04:45. O próximo: amanhã às 4:45."
- iPhone (.ics): RRULE:FREQ=WEEKLY;BYDAY=… — o Calendário repete sozinho.
- Provas: +15 frases em naturais.js (77), +8 em avisos-prova, +2 no navegador.

## 25/11/2026 — apresentação atualizada (1.29, TESTE, só miolo)
- Pedido dele: incluir as mudanças da 1.27/1.28 na apresentação, em tom profissional, objetivo e claro.
- Telas (nova: 29, aparecem em "Novidades" para quem já viu): "Fale como falaria com alguém" (logo após "Ele entende
  sozinho"; exemplos médico/João/mercado + horários dos períodos), "Avisos automáticos" (Android: 2 avisos, Ajustes,
  "me avise 15 minutos antes", "me acorda às 6h") / "Avisos no calendário" (site), "Repetir nos dias da semana"
  (letras dos dias, Feito = próxima vez, 6 semanas renovadas ao abrir). Removida a tela "Fale do seu jeito" (nova 27).
- Android: 14 telas; site: 13. Novidades para quem viu antes da 1.19: capa + 6.

## 25/11/2026 — vários horários na mesma frase, até 5 (1.30, TESTE, só miolo)
- Pedido dele: "alarme para 4h45 e 4h55 de segunda a sexta"; depois: até 3 ou 5 horários → ficou MAX_HORAS = 5.
- interpretador.js: acharMaisHoras junta horários VIZINHOS (só vírgula, "e" ou "também" entre eles), em ordem de posição;
  "reunião às 14h e dentista às 16h" não junta (palavra no meio). item.hora = o mais cedo, item.maisHoras = os outros,
  naHora = true (cada um toca na hora). Passou de 5: os excedentes são ignorados. "às 5, 5h10": o "às N" agora aceita vírgula
  depois (só barra vírgula/ponto COLADOS em número: "às 5,50"). rotuloHoras(item) → "04:45, 04:55 e 05:05".
- avisos.js: horasDe(item), ultimaHoraDe(item) (o dia só "acaba" depois do último horário — rolarSemanais e pularSemanal).
  Um alarme por horário por dia; texto "Alarme das H:MM" sempre da própria hora. MAX_AVISOS 150 → 300 (5 × 6 semanas = 150 de um item só).
- Confirmação/Editar: campos "e às" (data-hora-extra) + "➕ Outro horário" (some ao chegar a 5) + ✕ para tirar, sem re-render.
  Lista: "⏰ 04:45, 04:55 e 05:05". Recado: "Alarmes amanhã às 04:45, 04:55 e 05:05." ou "… de segunda a sexta às …".
- iPhone (.ics): um VEVENT por horário.
- Apresentação: telas 'avisos' e 'semana' agora nova: 30 (exemplo "alarme às 4h45 e 4h55").
- Provas: 87 frases naturais, +5 em avisos-prova, +1 no navegador (94 no total).

## 25/11/2026 — lembrete repetido não acumula mais na barra (1.31, TESTE, NATIVA)
- Queixa dele: "a cada 20 minutos" → as notificações se acumulavam na barra. Ideia dele: cada uma some na metade do
  intervalo (a cada 10 min → some em 5). Fiz isso E mais: todas da série usam o MESMO número de notificação, então a nova
  SUBSTITUI a anterior (nunca há mais de uma, mesmo se o Android atrasar).
- O plugin @capacitor/local-notifications não tem setTimeoutAfter nem "substituir" → peça nativa nova:
  Lembretes.java + LembreteReceiver.java (mesmo molde do Alarmes.java). setExactAndAllowWhileIdle, notificação no canal
  "avisos", id = serie (numero(item.id + '#serie')), setTimeoutAfter(sumir = cada/2), botões Parar/Feito por broadcast
  (NÃO abrem o app): cancelam o resto da série ali mesmo e guardam {item, acao, quando} em SharedPreferences.
  Boot: AlarmeReceiver também chama Lembretes.reagendarSalvos.
- PrumoPlugin: definirLembretes({lembretes:[{id, at, titulo, item, serie, sumir}]}) e acoesLembrete() (pega e zera).
- avisos.js: reagendarTudo começa por aplicarAcoesLembrete() (parar → repetir.ate = hora do toque; feito → feito/pularSemanal);
  série (repetir, não alarme) vai para definirLembretes se existir — senão o caminho antigo (APK velho). Ao voltar ao app
  (App resume) refaz tudo. definir() do Java ignora séries com ação pendente (o app ainda não viu o "Parar").
- Provas: +7 em avisos-prova (stub com definirLembretes/acoesLembrete adicionado só nessa seção; as antigas seguem testando o caminho velho).
- NÃO testado em aparelho: substituição, sumir sozinho, Parar/Feito com o app fechado.

## 25/11/2026 — telas mais limpas (1.32, TESTE, só miolo)
- Pedido dele (prints): retirar o cabeçalho "Entendi assim" + os botões de tipo da confirmação → ESCONDIDOS (hidden),
  a troca de tipo continua no código (regra: retirar = esconder). Tutorial "Ele entende sozinho" agora diz "corrija nos campos".
- Recado comum depois de guardar ("Guardado. Alarme … O próximo: amanhã") escondido: recadoHTML devolve '' quando não há o que
  fazer; continua aparecendo quando pede atenção (hora já passou, avisos bloqueados, tela do alarme bloqueada). textoRecado()
  guarda a lógica. No site/iPhone o recado com "Pôr no calendário" continua (é o caminho do aviso lá).
- Agenda: hoje, o que já passou (último horário vencido ou feito; menos os semanais, que rolam sozinhos) sai de "Hoje" e vai
  para "Já passou". Os dois "Alarme" de hoje no print dele eram itens antigos de teste (04:45 e 04:55 de hoje, já tocados),
  não cópias do alarme novo.

## 20/12/2026 — "Onde" do gasto + Relatório e planilha em Excel/PDF (1.33, TESTE, só miolo)
- Pedido dele: planilha de TODOS os gastos no formato que a pessoa quiser (Excel ou PDF), com os totais do que se repete;
  filtro dentro do app ("quanto foi com Uber, iFood, remédios"). E: "nem sempre comida é iFood" → no registro a pessoa
  informa o lugar. Daí o campo **Onde**, separado da categoria (item.onde, só em gasto).
- interpretador.js: LUGARES (apps/lojas: iFood, 99Food, Rappi, Keeta, Zé Delivery, Uber, 99, inDrive, Mercado Livre,
  Shopee, Amazon, Shein, AliExpress, Temu, Magalu) valem em qualquer lugar da frase; LUGARES_GENERICOS (farmácia, padaria,
  mercado, posto, restaurante…) só depois de no/na/em/pelo/do… (senão "segunda-feira" vira Feira). Os lugares que a pessoa
  já usou (opcoes.lugares = lugaresUsados() do app) vêm primeiro. "99" sozinho só com preposição ("no 99", "corrida de 99").
  O lugar sai do título quando sobra outra coisa ("almoço no ifood" → Almoço); se o título era só o lugar, fica o nome
  bem escrito ("iFood"); "fui no mercado e deu 230" continua "Mercado". canonicoLugar() unifica a escrita (ifood → iFood).
  Correção junto: a categoria agora é procurada SEM o pedaço do valor ("paguei 99 reais na camisa" caía em Transporte
  por causa do app 99 — defeito antigo).
- Confirmação/Editar: campo Onde + até 8 atalhos (os mais usados; quem nunca usou vê iFood, Uber, Farmácia, Mercado,
  Posto, Restaurante). Atalho com categoria "Outros" puxa a categoria do lugar. Lista e busca mostram/acham o lugar (📍).
- relatorio.js: tela cheia (Dinheiro → "Relatório e planilha", ou Ajustes → Seus dados). Período: mês da tela Dinheiro,
  ano, tudo, escolher datas. Totais: Por onde (inclui "Sem local informado"), Por categoria, Itens em comum (mesmo título
  2+ vezes; "remédio" e "remédios" juntos por chaveTexto: sem acento e sem plural), Mês a mês. Tocar numa linha filtra;
  caixa de busca livre (redesenha só #rel_corpo, sem perder o teclado). Contam: gasto, fora o registro da compra
  parcelada (quem soma são as parcelas), já acontecido (parcela futura só no mês dela) — igual ao "Saiu".
- planilha.js: SEM biblioteca. .xlsx = zip "store" feito à mão (crc32) com abas **Resumo** (período, total, filtro da
  tela, os 4 blocos com %) e **Gastos** (Data como data de verdade, O quê, Onde, Categoria, Valor em R$, Detalhe;
  autofiltro nas colunas, cabeçalho congelado e total com SUBTOTAL(9,…) = soma só o que estiver filtrado no Excel).
  PDF 1.4 à mão: A4, Helvetica WinAnsi (acentos ok; emoji some), larguras da fonte para cortar com "…" e alinhar valores,
  cabeçalho repetido por página e "Página X de Y". Entrega: Android = Filesystem (base64) + Share (como o backup);
  site/iPhone = menu de compartilhar se houver ("Salvar em Arquivos"), senão download.
- Apresentação: tela "Quanto foi com cada coisa" (id relatorio, nova: 33). Provas: +14 frases naturais (101),
  testes/relatorio-prova.js (16 provas: contas + arquivos), testes/validar-arquivos.py (abre o xlsx — openpyxl se houver,
  `PRUMO_PY=…/venv/bin/python` — e o PDF com pdfinfo/pdftotext), +5 no navegador (104 no total).
- NÃO testado em aparelho: o menu de compartilhar do Android com .xlsx/.pdf, abrir o .xlsx no Excel/Planilhas do
  celular, e o iPhone (Safari real). No PC: o openpyxl e o pdftotext leem os arquivos sem erro.
- Backup do antes: backups/antes-relatorio-2026-12-20/.
- 20/12/2026 (depois): ele testou a 1.33 — **a planilha abriu certinho no celular**.

## 20/12/2026 — 1.34 (TESTE, NATIVA: precisa instalar o APK pela faixa "Versão nova")

Dois pedidos dele: "escolher outras cores para a esfera" e "o aplicativo me perguntar se eu preciso anotar alguma
coisa, pois tenho dificuldade de até abrir o aplicativo para anotar, principalmente de imediato quando realizado um gasto".

- **Cor da esfera** (esfera.js: Esfera.PALETAS, corEscolhida/escolherCor, chave prumo.esfera.cor): Aurora (a original,
  padrão), Oceano, Floresta, Fogo, Ouro, Rosa, Lilás, Gelo, Arco-íris. A paleta é lida a cada quadro (muda na hora);
  o brilho em volta usa a 2ª e a 3ª cor. Ajustes → Geral → "Cor da esfera" (página com a esfera viva + amostras).
  Canvas com data-ciclo="1" passa por todas (tela da apresentação). Vale no site/iPhone também.
- **"Precisa anotar alguma coisa?"** (só Android): Perguntas.java + PerguntaReceiver.java (nativo) + perguntas.js.
  Ajustes → "Anotar sem abrir o app" → "Perguntar se precisa anotar": chave "Perguntar nos horários" (padrão 12h30 e
  20h; opções 8h, 10h, 12h30, 15h, 18h, 20h, 22h; pode vários) e chave "Deixar sempre na barra" (notificação fixa,
  canal sem som). Vem DESLIGADO de fábrica (para os amigos não estranharem). Não pergunta se ele anotou algo na
  última hora (o app manda a hora do último registro). A pergunta some sozinha em 2 h.
  Botões: **Responder** (campo de texto NA notificação — RemoteInput) e **Falar** (abre o app ouvindo); tocar no corpo
  abre o app com o teclado. O Android não roda o JavaScript com o app fechado: a resposta fica guardada no nativo
  (SharedPreferences prumo_perguntas, com a hora) e a notificação vira "✓ Anotado: uber 25". Ao abrir o app,
  Perguntas.aplicar() (chamado no Avisos.reagendarTudo): gasto/entrada com valor, sem parcela/conta fixa → guarda
  sozinho com a DATA DA RESPOSTA (item.viaNotificacao) e recado "Anotado pela notificação: …"; o resto (compromisso,
  tarefa, parcelado, sem valor) abre a confirmação de sempre, um de cada vez (fila; Perguntas.proxima() após
  Guardar/Cancelar). Depois de reiniciar o celular, AlarmeReceiver chama Perguntas.reagendar().
- Apresentação: telas "A esfera na cor que você quiser" (cor-esfera, nova: 34) e "O Prumo pergunta por você"
  (pergunta, nova: 34, só Android). Provas: +17 em avisos-prova.js (pergunta e cor), +1 no navegador (106).
- NÃO testado no celular (sem emulador): a notificação de verdade, o campo Responder, o "✓ Anotado", a pergunta fixa
  na barra, o horário exato e o reinício do celular. O APK compila. Backup: backups/antes-cor-pergunta-2026-12-20/.
- Ideia guardada, não feita (ele tinha adiado em 25/11): ler a notificação do banco e anotar o gasto sozinho
  (NotificationListener, só Android) — seria o "imediato" de verdade.
- 20/12/2026: cabeçalho "O quê" do relatório trocado (pedido dele): "Item" em Itens em comum e "Descrição" na lista de gastos, no PDF e no Excel. PDF simulado de novembro em ~/Downloads/Prumo-gastos-novembro-2026-SIMULADO.pdf.

## 20/12/2026 — 1.36 (TESTE, só miolo): Ajustes reorganizados

Pedido dele: "torne mais intuitivo e de fácil entendimento o campo das configurações". A tela principal virou um
MENU CURTO DE ASSUNTOS, cada um com uma frase dizendo o que tem dentro: Aparência (esfera + cor, na mesma página),
Avisos e alarme (só Android), Anotar sem abrir o app (só Android com a 1.34), Dinheiro (relatório, categorias
aprendidas, contas fixas — com dica quando não há nenhuma), Backup e seus dados (backup, restaurar, Apagar tudo, com
explicação do que é backup), Atualização (só Android; "versões de teste" e o diagnóstico em "Para quem testa"),
Ajuda. No alto, "Precisa da sua atenção" só quando há algo a resolver: avisos bloqueados, alarme sem tela cheia /
sem "por cima", backup há 14+ dias, versão já baixada. Nomes trocados por linguagem comum ("Revisão de domingo" →
"Lembrar do que ficou para trás"; "Palavras aprendidas" → "Categorias que o Prumo aprendeu"; "Diagnóstico" →
"Detalhes da atualização"). Voltar sobe um nível por vez (AJ_PAI); toques que redesenham ficam na mesma página
(refazerAjustes). Textos da apresentação e do convite apontam os caminhos novos. Provas: 108 no navegador.
Backup do app.js antigo: backups/antes-cor-pergunta-2026-12-20/app-antes-ajustes.js.

## 21/12/2026 — 1.37 (TESTE, só miolo): defeitos do leitor de frases + backup automático

Pedido dele: "corrija os defeitos e faça o backup automático" (depois da simulação de novembro).
- Leitor de frases (interpretador.js):
  - Lugar comum no COMEÇO da frase vale sem preposição ("mercado 287", "padaria 18,50", "posto 200") e sai do título
    quando sobra outra coisa ("farmácia 37,80 dipirona" → Dipirona / Farmácia; "ifood pizza 40" → Pizza / iFood).
  - Categoria procurada SEM o nome do lugar (e sem o valor): "mercado livre 149 fone" → Outros (antes Mercado);
    palavra ensinada pela pessoa vale mesmo sendo o lugar; sem pista, a categoria do lugar.
  - Amazon saiu de Assinaturas ("presente na amazon" → Família); novo lugar "Amazon Prime" (Assinaturas).
  - Valor sem dia nem hora = gasto mesmo com palavra de compromisso ("presente de aniversário 120", "consulta 250",
    "jantar com a Ana 80"). Com dia ("aniversário da mãe dia 3") continua compromisso.
  - Lugar já usado não engole app mais comprido ("Mercado" × "Mercado Livre") — achado na 2ª simulação.
  - Simulação de novembro: "Sem local informado" caiu de 48% para 16% (o resto é conta de luz, Netflix…).
  - Provas: +16 frases (114) + 3 com lugares já usados.
- Backup automático (copias.js, Copias): a cada salvamento (4 s de espera) e ao abrir, uma cópia por dia:
  (1) dentro do app, chave prumo.copias.v1, últimos 5 dias + "Antes de voltar a cópia" (desfazer); "Apagar tudo" NÃO
  apaga as cópias; (2) só Android: Documentos/Prumo/prumo-backup-automatico-AAAA-MM-DD.json via Filesystem
  (directory DOCUMENTS, recursive), últimos 10; erro de gravação aparece na página. Mesmo formato do backup manual.
  Ajustes → Backup e seus dados: chave "Fazer cópia automática" (ligada de fábrica), "Voltar para uma cópia",
  "Mandar uma cópia agora" (para fora do celular), "Restaurar de um arquivo", "Apagar as cópias automáticas".
  Aviso no alto dos Ajustes para mandar cópia para fora: 30 dias com a automática ligada (14 sem).
  NÃO protege perda/roubo do celular (só a cópia mandada para fora). NÃO testado no celular: gravar em
  Documentos/Prumo no Android de verdade (Android 11+ deve deixar sem permissão; Android 10 ou menor deve falhar e
  mostrar o motivo). Apresentação: tela "Backup automático" (copia, nova: 37). Provas: +14 (Android simulado),
  +1 navegador (110). Backup: backups/antes-backup-auto-2026-12-20/.

## 21/12/2026 — 1.38 (TESTE, só miolo): o falar do dia a dia + aprender com as correções

Pedido dele: o app entender a linguagem do dia a dia, anotações menos "robotizadas" (escolheu os caminhos 1 e 2 de 4;
IA no celular e IA pela internet ficaram para depois, decidir com dados).
- interpretador.js, "preparação" do texto antes de ler (prepararTexto): número falado de dinheiro vira algarismo
  ("cinquenta conto", "dois mil e quinhentos", só com unidade de dinheiro ou verbo antes: paguei/deu/recebi/uns…;
  "às duas da tarde", "em duas vezes", "cinco pessoas" NÃO mudam); "2k", "1,5k", "2 mil" → 2000/1500; erro de
  digitação corrigido (corrigirDigitacao: só palavras de 5+ letras fora do dicionário, a 1 letra de diferença, 2 se 9+,
  letra trocada conta 1, sem empate, e nunca palavra com cara de verbo — "consultar" virava "consulta", corrigido).
  item.texto continua sendo o que a pessoa escreveu.
- Valor com jeito de falar: "uns 30", "quase 50", "18 e pouco", "pila", "mango", "pratas".
- "almocei 30" → título Almoço (VERBO_PARA_NOME; abasteci → Combustível; pf → PF). 2 provas antigas atualizadas.
- Vocabulário popular nas categorias (rango, marmitex, PF, busão, mototáxi, breja, bet, dízimo, botijão, unha…) e
  ~25 redes conhecidas como lugar (Atacadão, Assaí, Drogasil, Droga Raia, McDonald's/"mequi", Shell, Renner…);
  padoca → Padaria; Bar/boteco, Pizzaria, Hortifruti, Sacolão viraram lugares comuns.
- Aprender com as correções: Dados.frases (chave = chaveFrase: sem acento, sem valores, sem hoje/ontem) guarda
  título/lugar/categoria/tipo que a pessoa mudou na confirmação (App.rascunho.entendido) ou no Editar. Na próxima vez
  a mesma frase vem já corrigida e a confirmação mostra "✓ Entendi do jeito que você me ensinou". Até 300 frases.
  Vai no backup (manual e automático) e volta na restauração. Ajustes → Dinheiro → "O que o Prumo aprendeu com você"
  (frases + palavras, cada uma com Esquecer).
- Apresentação: tela "Fale do seu jeito" (aprende, nova: 38).
- Provas: +32 frases populares (incluindo as que NÃO podem mudar) + 4 aprendidas; +6 no app; +2 navegador por perfil.
  Backup: backups/antes-dicionario-2026-12-21/.

## 21/12/2026 — 1.39 (TESTE, só miolo): aba "Gastos" + puxar para excluir

- A aba "Dinheiro" passou a se chamar **Gastos** (só o nome na tela: aba, Ajustes → Gastos, textos da apresentação,
  recado da notificação; por dentro continua `dinheiro`).
- Puxar um registro da direita para a esquerda (Desliza, em app.js): mostra "Excluir" em vermelho; tocar nele exclui;
  puxar além de 55% da largura exclui direto; puxão curto volta. Vale para todos os registros (Gastos, Hoje, Agenda,
  Tarefas); contas fixas ficam de fora. Recado "Excluído: X" com **Desfazer** (Dados.voltarItem, mesmo id).
  Compra parcelada ainda pergunta antes (leva as parcelas). Pointer events + touch-action: pan-y (rolar continua normal);
  texto do item não seleciona mais ao segurar. O toque logo depois de puxar não abre o Editar.
- A pedido dele, SEM tela na apresentação (exceção à regra de toda função nova ter tela).
- Provas: +2 no navegador por perfil (118). Backup: backups/antes-gastos-deslizar-2026-12-21/.

## 21/12/2026 — 1.40 (TESTE, NATIVA: instalar o APK pela faixa "Versão nova"): "Ei Prumo"

Pedido dele: chamar o app só pela voz, sem tocar no celular. Porcupine descartado (sem plano
grátis desde 30/06/2026, exige chave). Construímos um motor próprio, no mesmo modelo:
ouvido base aberto (speech_embedding do Google, Apache 2.0, via openWakeWord) + classificador
"Ei Prumo" treinado no PC com vozes sintéticas (ferramentas/ouvido/LEIA-ME.md).

Como funciona no celular:
- Ajustes → Chamar pela voz → ligar (pede o microfone). Serviço com notificação fixa
  (Pausar 1 hora / Desligar). Depois de reiniciar, volta ao abrir o Prumo (regra do Android 14+).
- Ouviu "Ei Prumo" → solta o microfone, vibra (+ bipe opcional) e abre a EscutaActivity
  (por cima de tudo se "abrir por cima" estiver liberado; senão notificação de tela cheia).
  O texto vai para o app como se tivesse sido digitado (pedido "texto") e abre a confirmação.
- Celular bloqueado: a tela de escuta abre e ouve, mas NÃO mostra nada da agenda; para
  guardar pede o desbloqueio. Sem desbloquear, o texto espera (até 12 h) para a próxima abertura.
- Pausa sozinho: ligação, bateria < 15% fora da tomada (desligável), horário de silêncio, 1 h.
- Porteiro de silêncio: as redes só rodam quando há voz.
- "Ajustar à sua voz": 3 "Ei Prumo" + 2 frases parecidas ("Ei, pronto", "E o primo").
  Guarda só a "impressão" (números), não o som. Com isso: VETO (som quase igual a uma frase
  parecida ou a um "Não chamei" não dispara) e SEGUNDA OPINIÃO (na dúvida, se parece com os
  "Ei Prumo" dele, aceita).
- "Não chamei" na tela de escuta = aprende aquele som (até 20; "Esquecer" nos Ajustes).
- Números por dia (7 dias): chamadas, "Não chamei", sem fala, minutos ouvindo e a cobertura
  (prova de que ouve com a tela apagada).

Provas: testes/ouvido/ProvaOuvido.java (Java = referência do PC, pedaço por pedaço; a
paridade.bin fica fora do git por ter voz sintética de licença não conferida) + 10 provas
da página em avisos-prova.js. Medido numa voz que o modelo nunca ouviu: ~81% das chamadas,
1 disparo à toa em ~5 min de fala contínua, 5% das frases parecidas.

NÃO testado: celular de verdade (o TensorFlow Lite só roda lá), voz humana real, bateria e
calor, tela apagada na Samsung (economia de bateria pode cortar o microfone), tela bloqueada.
O modelo aceita qualquer voz (não é "só a sua voz").
