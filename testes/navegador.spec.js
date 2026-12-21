/* Provas do Prumo dentro de um navegador de verdade, em tela de celular.
   O que o teste do gjs não alcança: toque nos botões, telas trocando,
   dado que sobrevive a fechar o app, e o funcionamento sem internet. */

const { test, expect } = require('@playwright/test');

/* Abre o app sempre limpo, como se fosse a primeira vez — mas com o tutorial
   já visto, para ele não ficar na frente das outras provas. */
async function abrirLimpo(page) {
  await page.goto('index.html');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('prumo.tutorial.visto', '1'); localStorage.setItem('prumo.tutorial.novidades', '999'); localStorage.setItem('prumo.esfera.aoAbrir', 'nao'); });
  await page.reload();
  await expect(page.locator('#campoEntrada')).toBeVisible();
}

/* Escreve a frase, confere a tela de confirmação e guarda. */
async function anotar(page, frase) {
  await page.fill('#campoEntrada', frase);
  await page.press('#campoEntrada', 'Enter');
  await expect(page.locator('.confirma')).toBeVisible();
}

async function guardar(page) {
  await page.click('[data-acao="salvar"]');
  await expect(page.locator('.confirma')).toHaveCount(0);
}

const abaAtiva = page => page.locator('.aba.ativa');

test.beforeEach(async ({ page }) => { await abrirLimpo(page); });

test('abre limpo e explica o que fazer', async ({ page }) => {
  await expect(page.locator('.vazio')).toContainText('Tudo no prumo');
  await expect(page.locator('.aba')).toHaveCount(4);
  await expect(abaAtiva(page)).toContainText('Hoje');
});

test('gasto ditado vira lançamento na aba Dinheiro', async ({ page }) => {
  await anotar(page, 'paguei 180 de conta de luz');

  await expect(page.locator('.chip.ativo')).toHaveText('Saiu');
  await expect(page.locator('#c_valor')).toHaveValue('180');
  await expect(page.locator('#c_categoria')).toHaveValue('Casa');

  await guardar(page);

  await expect(abaAtiva(page)).toContainText('Gastos');
  await expect(page.locator('.item-titulo')).toContainText(/luz/i);
  await expect(page.locator('.valor.saiu')).toContainText('180,00');
  await expect(page.locator('.resumo')).toContainText('180,00');
});

test('a barra de busca só aparece quando se toca na lupa', async ({ page }) => {
  const barra = page.locator('#linhaBusca');
  await expect(barra).toBeHidden();          // atributo hidden E invisível de fato
  await page.click('#btBusca');
  await expect(barra).toBeVisible();
  await page.click('#btBusca');
  await expect(barra).toBeHidden();
});

test('nenhuma tela rola de lado, nem com valor alto', async ({ page }) => {
  // Rolagem lateral no celular faz a tela inteira escorregar ao passar o dedo.
  await page.evaluate(() => {
    const item = (t, v, c, dia) => ({ id:'t'+Math.random(), tipo:t, titulo:'financiamento do apartamento',
      valor:v, categoria:c, data:dia, hora:null, feito:false, texto:'', criadoEm:new Date().toISOString() });
    const hoje = new Date().toISOString().slice(0, 10);
    localStorage.setItem('prumo.dados.v1', JSON.stringify({
      itens: [item('receita', 987654.32, 'Salário', hoje), item('gasto', 3874.19, 'Casa', hoje)],
      aprendidas: {}, ultimoBackup: null }));
  });
  await page.reload();

  for (const aba of ['hoje', 'dinheiro', 'agenda', 'tarefas']) {
    await page.click(`.aba[data-aba="${aba}"]`);
    const folga = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(folga, 'a aba ' + aba + ' rola de lado').toBeLessThanOrEqual(0);
  }
});

test('os totais do mês cabem inteiros em valores reais', async ({ page }) => {
  await page.evaluate(() => {
    const item = (t, v, c) => ({ id:'t'+Math.random(), tipo:t, titulo:'x', valor:v, categoria:c,
      data:new Date().toISOString().slice(0,10), hora:null, feito:false, texto:'', criadoEm:'' });
    localStorage.setItem('prumo.dados.v1', JSON.stringify({
      itens: [item('receita', 99999.99, 'Salário'), item('gasto', 12480.55, 'Casa')],
      aprendidas: {}, ultimoBackup: null }));
  });
  await page.reload();
  await page.click('.aba[data-aba="dinheiro"]');

  const caixas = await page.locator('.resumo .numero').evaluateAll(ns =>
    ns.map(n => ({ texto: n.textContent, cortado: n.scrollWidth > n.clientWidth + 1 })));
  expect(caixas).toHaveLength(3);
  for (const c of caixas) expect(c.cortado, 'cortou: ' + c.texto).toBe(false);
});

test('compromisso com hora vai para a Agenda', async ({ page }) => {
  await anotar(page, 'dentista sexta 15h');

  await expect(page.locator('.chip.ativo')).toHaveText('Compromisso');
  await expect(page.locator('#c_hora')).toHaveValue('15:00');
  await expect(page.locator('#c_data')).not.toHaveValue('');

  await guardar(page);

  await expect(abaAtiva(page)).toContainText('Agenda');
  await expect(page.locator('.item-titulo')).toContainText(/dentista/i);
  await expect(page.locator('.item .selo-hora')).toContainText('15:00');
  await page.click('[data-acao="fechar-recado"]');
  await expect(page.locator('#conteudo [data-acao="calendario"]')).toBeVisible();
});

test('tarefa aparece em Tarefas e pode ser marcada como feita', async ({ page }) => {
  await anotar(page, 'lembrar de levar o carro na revisão');
  await expect(page.locator('.chip.ativo')).toHaveText('Tarefa');
  await guardar(page);

  await expect(abaAtiva(page)).toContainText('Tarefas');
  const item = page.locator('.item').first();
  await expect(item).not.toHaveClass(/feito/);

  await item.locator('[data-acao="feito"]').click();
  await expect(page.locator('.item.feito')).toHaveCount(1);
  await expect(page.locator('.secao-titulo').filter({ hasText: 'Feito' })).toBeVisible();
});

test('tarefa com prazo também oferece o calendário', async ({ page }) => {
  // O Prumo não toca alarme sozinho: quem avisa é o calendário do celular.
  // Antes, só compromisso oferecia esse caminho — tarefa não tinha nenhum.
  await anotar(page, 'me lembrar de pagar o IPTU amanhã');
  await expect(page.locator('.chip.ativo')).toHaveText('Tarefa');
  await expect(page.locator('#c_titulo')).toHaveValue('Pagar o IPTU');
  await guardar(page);

  // Na hora, pelo recado; e depois de dispensá-lo, pelo cartão da tarefa.
  await expect(page.locator('.recado [data-acao="calendario"]')).toBeVisible();
  await page.click('[data-acao="fechar-recado"]');
  await expect(page.locator('#conteudo [data-acao="calendario"]')).toBeVisible();
});

test('depois de guardar algo com data, o aviso é oferecido na hora', async ({ page }) => {
  await anotar(page, 'me lembrar de pagar o IPTU amanhã');
  await guardar(page);

  const recado = page.locator('.recado');
  await expect(recado).toBeVisible();
  await expect(recado).toContainText('Quer ser avisado');
  // Enquanto o recado oferece o calendário, o cartão não repete o mesmo botão.
  await expect(page.locator('#conteudo [data-acao="calendario"]')).toHaveCount(0);

  await page.click('[data-acao="fechar-recado"]');
  await expect(recado).toHaveCount(0);
  await expect(page.locator('#conteudo [data-acao="calendario"]')).toBeVisible();
});

test('o recado não fica preso na tela', async ({ page }) => {
  await anotar(page, 'me lembrar de pagar o IPTU amanhã');
  await guardar(page);
  await expect(page.locator('.recado')).toBeVisible();

  await page.click('.aba[data-aba="dinheiro"]');
  await expect(page.locator('.recado')).toHaveCount(0);
});

test('gasto não oferece calendário — não é lembrete', async ({ page }) => {
  await anotar(page, 'paguei 180 de conta de luz');
  await guardar(page);
  await expect(page.locator('.recado')).toHaveCount(0);
  await expect(page.locator('[data-acao="calendario"]')).toHaveCount(0);
});

test('o arquivo do calendário de uma tarefa sem hora leva alarme', async ({ page }) => {
  await anotar(page, 'me lembrar de pagar o IPTU amanhã');
  await guardar(page);

  const [baixado] = await Promise.all([
    page.waitForEvent('download'),
    page.click('.recado [data-acao="calendario"]')
  ]);
  const fs = require('fs');
  const ics = fs.readFileSync(await baixado.path(), 'utf8');

  expect(ics).toContain('SUMMARY:Pagar o IPTU');
  expect(ics).toMatch(/DTSTART;VALUE=DATE:\d{8}/);  // dia inteiro, sem hora
  expect(ics).toContain('BEGIN:VALARM');
  expect(ics).toContain('TRIGGER;RELATED=START:PT9H');  // avisa às 9 da manhã
});

test('o que foi anotado sobrevive a fechar e reabrir o app', async ({ page }) => {
  await anotar(page, 'paguei 42,50 no almoço');
  await guardar(page);

  await page.reload();                       // fechar e abrir de novo
  await page.click('.aba[data-aba="dinheiro"]');

  await expect(page.locator('.valor.saiu')).toContainText('42,50');
});

test('a busca acha o que foi anotado', async ({ page }) => {
  await anotar(page, 'paguei 180 de conta de luz');
  await guardar(page);

  await page.click('#btBusca');
  await page.fill('#campoBusca', 'luz');

  await expect(page.locator('.secao-titulo')).toContainText('1 resultado');
  await expect(page.locator('.item-titulo')).toContainText(/luz/i);
});

test('trocar o tipo na confirmação muda os campos oferecidos', async ({ page }) => {
  await anotar(page, 'recebi 3000 do salário');
  await expect(page.locator('.chip.ativo')).toHaveText('Entrou');

  await page.locator('.chip[data-tipo="compromisso"]').dispatchEvent('click');   // tipos escondidos (25/11), a troca continua
  await expect(page.locator('#c_hora')).toBeVisible();   // compromisso tem hora
  await expect(page.locator('#c_valor')).toHaveCount(0); // e não tem valor

  await page.locator('.chip[data-tipo="nota"]').dispatchEvent('click');
  await expect(page.locator('#c_data')).toHaveCount(0);  // anotação não tem data
});

test('os botões têm o tamanho mínimo para o dedo (44 px)', async ({ page }) => {
  await anotar(page, 'paguei 180 de conta de luz');
  await guardar(page);

  const pequenos = await page.evaluate(() => {
    const alvos = ['#btAjuda', '#btBusca', '#btAjustes', '.mes .icone-botao', '.aba'];
    const fora = [];
    for (const sel of alvos) {
      for (const e of document.querySelectorAll(sel)) {
        const r = e.getBoundingClientRect();
        if (r.width < 44 || r.height < 44) {
          fora.push(sel + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
        }
      }
    }
    return fora;
  });
  expect(pequenos).toEqual([]);
});

test('marcar feito funciona tocando um pouco fora do quadradinho', async ({ page }) => {
  // O quadradinho tem 24 px de desenho, mas 44 px de área sensível ao toque.
  await anotar(page, 'lembrar de comprar ração');
  await guardar(page);

  const caixa = await page.locator('.marcador').first().boundingBox();
  const meio = { x: caixa.x + caixa.width / 2, y: caixa.y + caixa.height / 2 };

  await page.mouse.click(meio.x, meio.y + 16);   // 16 px abaixo do desenho
  await expect(page.locator('.item.feito')).toHaveCount(1);

  await page.mouse.click(meio.x - 16, meio.y);   // e 16 px à esquerda
  await expect(page.locator('.item.feito')).toHaveCount(0);
});

test('nenhuma das quatro telas dá erro no console', async ({ page }) => {
  const erros = [];
  page.on('pageerror', e => erros.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') erros.push(m.text()); });

  await anotar(page, 'paguei 180 de conta de luz');
  await guardar(page);
  await anotar(page, 'dentista sexta 15h');
  await guardar(page);
  await anotar(page, 'lembrar de levar o carro na revisão');
  await guardar(page);

  for (const aba of ['hoje', 'dinheiro', 'agenda', 'tarefas']) {
    await page.click(`.aba[data-aba="${aba}"]`);
    await expect(page.locator('#conteudo')).not.toBeEmpty();
  }
  await page.click('#btAjustes');
  await expect(page.locator('.painel')).toBeVisible();

  expect(erros).toEqual([]);
});

test('todo arquivo da lista offline existe no servidor', async ({ page, request }) => {
  // Se um só arquivo da lista der 404, o addAll falha inteiro e o app
  // deixa de funcionar sem internet — sem avisar ninguém.
  const lista = await request.get('sw.js').then(r => r.text())
    .then(t => [...t.matchAll(/'\.\/([^']*)'/g)].map(m => m[1]).filter(Boolean));

  expect(lista.length).toBeGreaterThan(5);
  for (const arquivo of lista) {
    const r = await request.get(arquivo);
    expect(r.status(), 'faltou no servidor: ' + arquivo).toBe(200);
  }
});

test('o app abre sem internet depois da primeira visita', async ({ page, context }) => {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await anotar(page, 'paguei 180 de conta de luz');
  await guardar(page);

  await context.setOffline(true);
  await page.reload();

  await expect(page.locator('#campoEntrada')).toBeVisible();
  await page.click('.aba[data-aba="dinheiro"]');
  await expect(page.locator('.valor.saiu')).toContainText('180,00');
});

test('o tutorial aparece na primeira vez e não volta depois', async ({ page }) => {
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const tut = page.locator('#tutorial');
  await expect(tut).toBeVisible();
  // No site são 17 telas (o widget e a pergunta na notificação são só do app Android).
  const total = await page.locator('.tut-slide').count();
  expect(total).toBe(17);
  await expect(page.locator('#tutPasso')).toHaveText('1 de ' + total);

  // Anda até o fim pelos botões, conferindo que cada tela chega.
  for (let n = 2; n <= total; n++) {
    await page.click('#tutProximo');
    await expect(page.locator('#tutPasso')).toHaveText(n + ' de ' + total);
  }
  await expect(page.locator('#tutProximo')).toHaveText('Começar a usar');
  await page.click('#tutVoltar');
  await expect(page.locator('#tutPasso')).toHaveText((total - 1) + ' de ' + total);
  await page.click('#tutProximo');
  await page.click('#tutProximo');
  await expect(tut).toHaveCount(0);

  await page.reload();
  await expect(page.locator('#campoEntrada')).toBeVisible();
  await expect(tut).toHaveCount(0);
});

test('pular fecha o tutorial, e dá para rever pelos Ajustes', async ({ page }) => {
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.click('.tut-pular');
  await expect(page.locator('#tutorial')).toHaveCount(0);

  await page.click('#btAjustes');
  await page.click('[data-sub="ajuda"]');
  await page.click('[data-acao="tutorial"]');
  await expect(page.locator('#tutorial')).toBeVisible();
  await expect(page.locator('#tutPasso')).toHaveText(/^1 de /);
});

test('o botão ? no topo reabre a apresentação a qualquer hora', async ({ page }) => {
  await expect(page.locator('#btAjuda')).toBeVisible();
  await page.click('#btAjuda');
  await expect(page.locator('#tutorial')).toBeVisible();
  await expect(page.locator('#tutPasso')).toHaveText(/^1 de /);
  await expect(page.locator('.tut-slide h2').filter({ hasText: 'Parcelas e contas fixas' })).toHaveCount(1);
  await expect(page.locator('.tut-slide h2').filter({ hasText: 'Nada fica acumulado' })).toHaveCount(1);
  await page.click('.tut-pular');
  await expect(page.locator('#tutorial')).toHaveCount(0);
});

test('o tutorial passa com o dedo e não rola a página de lado', async ({ page }) => {
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('#tutTrilho').evaluate(t => t.scrollTo({ left: t.clientWidth * 2 }));
  await expect(page.locator('#tutPasso')).toHaveText('3 de 17');
  const folga = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(folga).toBeLessThanOrEqual(0);
});

test('tocar num exemplo preenche a caixa', async ({ page }) => {
  await page.locator('.vazio .sugestao').first().click();
  await expect(page.locator('#campoEntrada')).toHaveValue('paguei 45 no almoço');
  await page.press('#campoEntrada', 'Enter');
  await expect(page.locator('.chip.ativo')).toHaveText('Saiu');
});

test('compra parcelada vira uma parcela por mês', async ({ page }) => {
  await anotar(page, 'comprei a TV 1.200 em 10x');
  await expect(page.locator('#c_parcelas')).toHaveValue('10');
  await expect(page.locator('#c_dica')).toContainText('10 × R$ 120,00');
  await guardar(page);

  await expect(page.locator('.recado')).toContainText('10 parcelas');
  // Mês da compra: o registro da compra com o valor cheio (não soma no "Saiu").
  await expect(page.locator('.valor.compra')).toContainText('1.200,00');
  await expect(page.locator('.numero.saiu')).toHaveText('0,00');
  await page.click('[data-acao="mes"][data-passo="1"]');
  await expect(page.locator('.item-info').filter({ hasText: 'parcela 1/10' })).toBeVisible();
  await page.click('[data-acao="mes"][data-passo="1"]');
  await expect(page.locator('.item-info').filter({ hasText: 'parcela 2/10' })).toBeVisible();
  await expect(page.locator('.previsao')).toContainText('Ainda vai sair');

  // Apagar todas de uma vez pelo Editar
  await page.locator('.item-corpo').first().click();
  page.once('dialog', d => d.accept());
  await page.click('[data-acao="excluir-grupo"]');
  await page.click('[data-acao="mes"][data-passo="-1"]');
  await expect(page.locator('.item-info').filter({ hasText: 'parcela' })).toHaveCount(0);
  await page.click('[data-acao="mes"][data-passo="-1"]');
  await expect(page.locator('.valor.compra')).toHaveCount(0);
});

test('apagar a compra (botão Excluir) apaga junto as parcelas dos meses seguintes', async ({ page }) => {
  await anotar(page, 'sapato 300 dividido em 3x');
  await guardar(page);
  await page.locator('.item-corpo').first().click();
  await expect(page.locator('[data-acao="excluir"]')).toHaveText('Excluir a compra');
  page.once('dialog', d => d.accept());
  await page.click('[data-acao="excluir"]');
  await expect(page.locator('.valor.compra')).toHaveCount(0);
  for (let k = 1; k <= 3; k++) {
    await page.click('[data-acao="mes"][data-passo="1"]');
    await expect(page.locator('.item-info').filter({ hasText: 'parcela' })).toHaveCount(0);
  }
});

test('"sapato de 200 reais em quatro vezes" (como o microfone escreve): R$ 50 nos 4 meses', async ({ page }) => {
  await anotar(page, 'comprei sapato de 200 reais em quatro vezes');
  await expect(page.locator('#c_parcelas')).toHaveValue('4');
  await expect(page.locator('#c_dica')).toContainText('4 × R$ 50,00');
  await guardar(page);
  await expect(page.locator('.valor.compra')).toContainText('200,00');
  for (let k = 1; k <= 4; k++) {
    await page.click('[data-acao="mes"][data-passo="1"]');
    await expect(page.locator('.item').filter({ hasText: 'parcela ' + k + '/4' })).toContainText('50');
  }
  await page.click('[data-acao="mes"][data-passo="1"]');
  await expect(page.locator('.item-info').filter({ hasText: 'parcela' })).toHaveCount(0);
});

test('conta fixa aparece todo mês e "Paguei" lança o pagamento', async ({ page }) => {
  const dia = new Date().getDate();           // vence hoje: aparece em Hoje também
  await anotar(page, `internet 120 todo dia ${dia}`);
  await expect(page.locator('#c_todoDia')).toHaveValue(String(dia));
  await expect(page.locator('#c_data')).toHaveCount(0);
  await guardar(page);

  await expect(abaAtiva(page)).toContainText('Gastos');
  const fixa = page.locator('.item.fixa');
  await expect(fixa).toContainText('Internet');
  await expect(page.locator('.previsao')).toContainText('120,00');

  await page.click('.aba[data-aba="hoje"]');
  await expect(page.locator('.secao-titulo').filter({ hasText: 'Contas para pagar' })).toBeVisible();
  await page.click('[data-acao="pagar-fixa"]');
  await expect(page.locator('.recado')).toContainText('Pago: Internet');

  await page.click('.aba[data-aba="dinheiro"]');
  await expect(fixa).toContainText('✓ pago');
  await expect(page.locator('.resumo .numero.saiu')).toContainText('120,00');

  // e no mês que vem ela volta, a pagar
  await page.click('[data-acao="mes"][data-passo="1"]');
  await expect(page.locator('[data-acao="pagar-fixa"]')).toBeVisible();
});

test('botão "Repete todo mês" transforma um gasto em conta fixa', async ({ page }) => {
  await anotar(page, 'paguei 80 de academia');
  await page.click('[data-acao="add-fixa"]');
  await expect(page.locator('#c_todoDia')).toBeVisible();
  await expect(page.locator('#c_dica')).toContainText('Conta fixa');
});

test('revisão do que ficou para trás: uma de cada vez', async ({ page }) => {
  await page.evaluate(() => {
    const d = n => { const x = new Date(); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    const t = (titulo, n) => ({ id: 't' + titulo, tipo: 'tarefa', titulo, data: d(n), hora: null, feito: false, texto: '', criadoEm: '' });
    localStorage.setItem('prumo.dados.v1', JSON.stringify({ itens: [t('Ligar pro banco', -3), t('Mandar e-mail', -1), t('Pagar boleto', -2)], aprendidas: {}, ultimoBackup: new Date().toISOString() }));
  });
  await page.reload();
  await expect(page.locator('.revisao-banner')).toContainText('3 coisas ficaram para trás');
  await page.click('.revisao-banner');

  await expect(page.locator('.revisao-topo')).toContainText('1 de 3');
  await expect(page.locator('.revisao-titulo')).toHaveText('Ligar pro banco');   // a mais antiga primeiro
  await page.click('[data-o="feito"]');
  await expect(page.locator('.revisao-titulo')).toHaveText('Pagar boleto');
  await page.click('[data-o="amanha"]');
  await page.click('[data-o="apagar"]');
  await expect(page.locator('.revisao-fim')).toContainText('Tudo arrumado');
  await page.click('[data-acao="fechar-revisao"]');

  await expect(page.locator('.revisao-banner')).toHaveCount(0);
  await page.click('.aba[data-aba="tarefas"]');
  await expect(page.locator('.item-titulo').filter({ hasText: 'Pagar boleto' })).toBeVisible();
  await expect(page.locator('.item-titulo').filter({ hasText: 'Mandar e-mail' })).toHaveCount(0);
});

/* ---------- esfera (23/11/2026; fixa na tela Hoje desde a 1.13) ---------- */

async function abrirComEsfera(page) {
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('prumo.tutorial.visto', '1'); localStorage.setItem('prumo.tutorial.novidades', '999'); });
  await page.reload();
  await expect(page.locator('#esferaHoje')).toBeVisible();
}

const particulas = (page, sel) => page.evaluate(s => {
  const c = document.querySelector(s);
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 20) n++;
  return n;
}, sel);

test('a esfera fica viva na tela Hoje, sem janela ao abrir', async ({ page }) => {
  await abrirComEsfera(page);
  await expect(page.locator('#esfera')).toHaveCount(0);
  await expect(page.locator('#esferaHojeTexto')).toContainText('diga o que precisa');
  await page.waitForTimeout(400);
  expect(await particulas(page, '#esferaHoje canvas')).toBeGreaterThan(500);
});

test('a esfera só aparece na aba Hoje', async ({ page }) => {
  await abrirComEsfera(page);
  await page.click('.aba[data-aba="dinheiro"]');
  await expect(page.locator('#esferaHoje')).toBeHidden();
  await page.click('.aba[data-aba="hoje"]');
  await expect(page.locator('#esferaHoje')).toBeVisible();
});

test('com a esfera, escrever na caixa continua funcionando', async ({ page }) => {
  await abrirComEsfera(page);
  await anotar(page, 'almoço 45 reais');
  await guardar(page);
  await page.click('.aba[data-aba="dinheiro"]');
  await expect(page.locator('#conteudo')).toContainText('Almoço');
});

test('janela da esfera (quando chamada): Guardar anota e Corrigir abre a confirmação', async ({ page }) => {
  await page.evaluate(() => Esfera.abrir());
  await page.fill('#esferaCampo', 'almoço 45 reais');
  await page.press('#esferaCampo', 'Enter');
  await expect(page.locator('#esferaTexto')).toContainText('Saiu');
  await page.click('[data-esfera="guardar"]');
  await expect(page.locator('#esfera')).toHaveCount(0);
  await expect(page.locator('.confirma')).toHaveCount(0);
  await page.evaluate(() => Esfera.abrir());
  await page.fill('#esferaCampo', 'dentista quinta 15h');
  await page.press('#esferaCampo', 'Enter');
  await page.click('[data-esfera="corrigir"]');
  await expect(page.locator('.confirma')).toBeVisible();
});

test('a esfera desliga nos Ajustes e some da tela Hoje', async ({ page }) => {
  await abrirComEsfera(page);
  await page.click('#btAjustes');
  await page.click('[data-sub="aparencia"]');
  await page.click('[data-acao="esfera-ao-abrir"]');
  await expect(page.locator('[data-acao="esfera-ao-abrir"]')).toHaveAttribute('aria-checked', 'false');
  await page.reload();
  await expect(page.locator('#campoEntrada')).toBeVisible();
  await expect(page.locator('#esferaHoje')).toBeHidden();
});

test('Ajustes em tela cheia, com subpágina e voltar', async ({ page }) => {
  await page.click('#btAjustes');
  await expect(page.locator('.tela-ajustes h2')).toHaveText('Ajustes');
  await page.click('[data-sub="ajuda"]');
  await expect(page.locator('.tela-ajustes h2')).toHaveText('Ajuda');
  await page.click('[data-sub="privacidade"]');
  await expect(page.locator('.tela-ajustes h2')).toHaveText('Privacidade');
  // Voltar sobe um nível de cada vez: Privacidade → Ajuda → Ajustes.
  await page.click('[data-acao="ajustes-voltar"]');
  await expect(page.locator('.tela-ajustes h2')).toHaveText('Ajuda');
  await page.click('[data-acao="ajustes-voltar"]');
  await expect(page.locator('.tela-ajustes h2')).toHaveText('Ajustes');
  await page.click('.aj-topo [data-acao="fechar"]');
  await expect(page.locator('.tela-ajustes')).toHaveCount(0);
});

test('"me lembre a cada 20 minutos" mostra a repetição na confirmação e na lista', async ({ page }) => {
  await anotar(page, 'preciso fazer a tarefa x, me lembre disso a cada 20 minutos');
  await expect(page.locator('#c_titulo')).toHaveValue('Fazer a tarefa x');
  await expect(page.locator('#c_cada')).toHaveValue('20');
  await expect(page.locator('#c_ateCampo')).toBeVisible();
  await guardar(page);
  await expect(page.locator('body')).toContainText('🔁 a cada 20 min até');
});

test('botão "Lembrar várias vezes" liga a repetição num compromisso com hora', async ({ page }) => {
  await anotar(page, 'reunião amanhã às 9h');
  await expect(page.locator('#c_cada')).toHaveCount(0);
  await page.click('[data-acao="add-repetir"]');
  await expect(page.locator('#c_cada')).toHaveValue('20');
  await expect(page.locator('#c_ate')).toHaveValue('12:00');
  await page.selectOption('#c_cada', '0');
  await expect(page.locator('#c_ateCampo')).toBeHidden();
});

test('quem já viu o tutorial recebe só as novidades, uma vez', async ({ page }) => {
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('prumo.tutorial.visto', '1'); });
  await page.reload();
  const tut = page.locator('#tutorial');
  await expect(tut).toBeVisible();
  await expect(page.locator('.tut-slide h2').first()).toHaveText('Novidades do Prumo');
  // No site: capa + esfera + cor da esfera + fale como falaria + relatório + avisos + que se repetem + lembretes a cada X + atualização sozinha + backup automático + fale do seu jeito.
  await expect(page.locator('.tut-slide')).toHaveCount(11);
  for (let k = 0; k < 7; k++) await page.click('#tutProximo');
  await expect(page.locator('.tut-repete-lista .tut-aviso')).not.toHaveCount(0);
  await page.click('#tutProximo');
  await page.click('#tutProximo');
  await expect(page.locator('.tut-copias:not(.tut-aprende) .tut-copia')).toHaveCount(3);
  await page.click('#tutProximo');
  await expect(page.locator('.tut-aprende .tut-copia')).toHaveCount(3);
  await expect(page.locator('#tutProximo')).toHaveText('Entendi');
  await page.click('#tutProximo');
  await expect(tut).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#campoEntrada')).toBeVisible();
  await expect(tut).toHaveCount(0);
});

test('o "?" mostra a apresentação inteira com o selo "Novo" nas telas recentes', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('prumo.tutorial.novidades', '19'));
  await page.click('#btAjuda');
  await expect(page.locator('.tut-slide')).toHaveCount(17);
  await expect(page.locator('.tut-selo-novo')).toHaveCount(10);
});

test('site sem reconhecimento de voz: tocar na esfera abre o teclado na caixa', async ({ page }) => {
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('prumo.tutorial.visto', '1'); localStorage.setItem('prumo.tutorial.novidades', '999'); });
  await page.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
  await page.reload();
  await expect(page.locator('#esferaHoje')).toContainText('escreva o que precisa');
  await page.locator('#esferaHoje canvas').click();
  await expect(page.locator('#campoEntrada')).toBeFocused();
});

test('site (iPhone): versão nova publicada → baixa tudo e recarrega sozinho, sem perder dados', async ({ page, context }) => {
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('prumo.tutorial.visto', '1'); localStorage.setItem('prumo.tutorial.novidades', '999'); });
  await page.reload();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();                                   // agora a página é controlada pelo sw.js
  await page.evaluate(() => Dados.adicionar({ tipo: 'tarefa', titulo: 'Não pode sumir', data: null, feito: false }));
  await context.route(/versao-miolo\.js\?fresco/, r => r.fulfill({ contentType: 'text/javascript', body: 'const PRUMO_MIOLO = 999;' }));
  const recarregou = page.waitForEvent('load');
  await page.evaluate(() => { window.__antes = 1; Miolo.conferirSite(true); });
  await recarregou;
  expect(await page.evaluate(() => window.__antes)).toBeUndefined();
  expect(await page.evaluate(() => Miolo.diario().some(d => /Site: 1\.999 baixada/.test(d.texto)))).toBe(true);
  expect(await page.evaluate(() => Dados.itens().some(i => i.titulo === 'Não pode sumir'))).toBe(true);
});

test('site: no meio de uma anotação não recarrega (espera sair e voltar)', async ({ page, context }) => {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.fill('#campoEntrada', 'escrevendo algo');
  await context.route(/versao-miolo\.js\?fresco/, r => r.fulfill({ contentType: 'text/javascript', body: 'const PRUMO_MIOLO = 999;' }));
  await page.evaluate(() => { window.__antes = 1; return Miolo.conferirSite(true); });
  expect(await page.evaluate(() => window.__antes)).toBe(1);
  expect(await page.evaluate(() => Miolo._recarregarQuandoPuder)).toBe(true);
  await expect(page.locator('#campoEntrada')).toHaveValue('escrevendo algo');
});

test('"alarme 4h45 de segunda a sexta": dias marcados na confirmação e 🔁 na lista', async ({ page }) => {
  await anotar(page, 'alarme 4h45 de segunda a sexta');
  await expect(page.locator('#c_hora')).toHaveValue('04:45');
  await expect(page.locator('#c_dias .dia-sem.ligado')).toHaveCount(5);
  // tirar a sexta ali mesmo, sem perder o resto
  await page.locator('#c_dias .dia-sem[data-d="5"]').click();
  await expect(page.locator('#c_dias .dia-sem.ligado')).toHaveCount(4);
  await page.locator('#c_dias .dia-sem[data-d="5"]').click();
  await guardar(page);
  await expect(page.locator('body')).toContainText('🔁 de segunda a sexta');
  const it = await page.evaluate(() => Dados.itens().find(i => i.semana));
  expect(it.semana).toEqual([1, 2, 3, 4, 5]);
});

test('botão "Repetir nos dias" num compromisso com hora', async ({ page }) => {
  await anotar(page, 'academia às 19h');
  await page.click('[data-acao="add-semana"]');
  await expect(page.locator('#c_dias .dia-sem.ligado')).toHaveCount(5);
  await guardar(page);
  await expect(page.locator('body')).toContainText('🔁 de segunda a sexta');
});

test('vários horários: "alarme às 4h45 e 4h55" mostra os dois, e dá para pôr mais (até 5)', async ({ page }) => {
  await anotar(page, 'me lembra às 4h45 e 4h55 de segunda a sexta');
  await expect(page.locator('#c_hora')).toHaveValue('04:45');
  await expect(page.locator('[data-hora-extra="c_"]')).toHaveCount(1);
  await expect(page.locator('[data-hora-extra="c_"]').first()).toHaveValue('04:55');
  for (let k = 0; k < 3; k++) await page.click('[data-acao="add-hora"]');
  await expect(page.locator('[data-hora-extra="c_"]')).toHaveCount(4);
  await expect(page.locator('#c_addHoraLinha')).toBeHidden();          // 5 no total: o botão some
  await page.locator('[data-hora-extra="c_"]').nth(1).fill('05:05');
  await page.locator('.campo-hora-extra [data-acao="tirar-hora"]').nth(3).click();
  await expect(page.locator('#c_addHoraLinha')).toBeVisible();
  await guardar(page);
  const it = await page.evaluate(() => Dados.itens().find(i => i.maisHoras));
  expect(it.hora).toBe('04:45');
  expect(it.maisHoras).toEqual(['04:55', '05:05']);
  await expect(page.locator('body')).toContainText('04:45, 04:55 e 05:05');
});

/* ---------- "Onde" do gasto + Relatório e planilha (20/12/2026) ---------- */

test('"almoço 32 no ifood": Onde vem preenchido, atalho troca, e a lista mostra o lugar', async ({ page }) => {
  await anotar(page, 'almoço 32 reais no ifood');
  await expect(page.locator('#c_titulo')).toHaveValue('Almoço');
  await expect(page.locator('#c_onde')).toHaveValue('iFood');
  await expect(page.locator('.chip-onde.ativo')).toHaveText('iFood');
  await page.click('.chip-onde[data-nome="Restaurante"]');
  await expect(page.locator('#c_onde')).toHaveValue('Restaurante');
  await expect(page.locator('#c_categoria')).toHaveValue('Alimentação');
  await page.fill('#c_onde', 'ifood');                 // escrito à mão, em minúsculas
  await guardar(page);
  await expect(page.locator('.item-info').first()).toContainText('📍 iFood');
});

test('gasto sem lugar: atalho preenche o Onde e acerta a categoria', async ({ page }) => {
  await anotar(page, 'gastei 25');
  await expect(page.locator('#c_onde')).toHaveValue('');
  await expect(page.locator('#c_categoria')).toHaveValue('Outros');
  await page.click('.chip-onde[data-nome="Uber"]');
  await expect(page.locator('#c_categoria')).toHaveValue('Transporte');
  await guardar(page);
  await expect(page.locator('.item-info').first()).toContainText('📍 Uber');
});

async function lancarVarios(page) {
  for (const f of ['pizza 70 no ifood', 'lanche 30 pelo ifood', 'almoço 25', 'uber 18,50', 'remédio 47 na farmácia', 'remédios 93,20 na farmácia']) {
    await anotar(page, f); await guardar(page);
  }
}

test('relatório: totais por lugar, filtro tocando, busca por palavra', async ({ page }) => {
  await lancarVarios(page);
  await page.click('.bt-relatorio');
  const tela = page.locator('.tela-relatorio');
  await expect(tela).toBeVisible();
  await expect(tela.locator('.rel-total')).toContainText('283,70');
  await expect(tela.locator('.rel-linha[data-tipo="onde"][data-chave="ifood"]')).toContainText('R$ 100,00');
  await expect(tela.locator('.rel-linha[data-tipo="onde"][data-chave=""]')).toContainText('Sem local informado');
  await expect(tela.locator('.rel-linha[data-tipo="comum"]')).toContainText('Remédio');   // "remédio" + "remédios"
  // Tocar no iFood filtra
  await tela.locator('.rel-linha[data-tipo="onde"][data-chave="ifood"]').click();
  await expect(tela.locator('.rel-filtro-total')).toContainText('R$ 100,00');
  await expect(tela.locator('.rel-item')).toHaveCount(2);
  await tela.locator('[data-acao="rel-limpar"]').click();
  await expect(tela.locator('.rel-filtro')).toHaveCount(0);
  // Busca livre, sem perder o teclado
  await page.fill('#rel_busca', 'remedio');
  await expect(tela.locator('.rel-filtro-total')).toContainText('R$ 140,20');
  await expect(page.locator('#rel_busca')).toBeFocused();
  // Período sem gastos: botões de baixar apagados
  await tela.locator('[data-acao="rel-periodo"][data-p="datas"]').click();
  await page.fill('#rel_de', '2020-01-01'); await page.fill('#rel_ate', '2020-01-31'); await page.locator('#rel_ate').dispatchEvent('change');
  await expect(tela.locator('[data-acao="rel-excel"]')).toBeDisabled();
  await tela.locator('[data-acao="rel-periodo"][data-p="tudo"]').click();
  await expect(tela.locator('[data-acao="rel-excel"]')).toBeEnabled();
});

test('relatório: baixa a planilha Excel e o PDF', async ({ page }) => {
  await lancarVarios(page);
  await page.click('.bt-relatorio');
  const [excel] = await Promise.all([page.waitForEvent('download'), page.click('[data-acao="rel-excel"]')]);
  expect(excel.suggestedFilename()).toMatch(/^prumo-gastos-.+\.xlsx$/);
  const bx = require('fs').readFileSync(await excel.path());
  expect(bx.subarray(0, 2).toString()).toBe('PK');
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.click('[data-acao="rel-pdf"]')]);
  expect(pdf.suggestedFilename()).toMatch(/^prumo-gastos-.+\.pdf$/);
  const bp = require('fs').readFileSync(await pdf.path());
  expect(bp.subarray(0, 8).toString()).toBe('%PDF-1.4');
  await expect(page.locator('[data-acao="rel-excel"]')).toHaveText('⬇ Planilha Excel');   // voltou do "Gerando…"
});

test('relatório também abre pelos Ajustes, e voltar fecha', async ({ page }) => {
  await page.click('#btAjustes');
  await page.click('[data-sub="dinheiro"]');
  await page.click('.aj-linha[data-acao="relatorio"]');
  await expect(page.locator('.tela-relatorio')).toBeVisible();
  await expect(page.locator('.tela-relatorio .vazio')).toContainText('Nenhum gasto');
  await page.click('.tela-relatorio [data-acao="fechar"]');
  await expect(page.locator('.tela-relatorio')).toHaveCount(0);
});

test('cor da esfera: escolher nos Ajustes muda na hora e fica guardada', async ({ page }) => {
  await abrirComEsfera(page);
  await page.click('#btAjustes');
  const linha = page.locator('[data-sub="aparencia"]');
  await expect(linha).toContainText('Aurora');
  await linha.click();
  await expect(page.locator('.aj-esfera-previa canvas')).toBeVisible();
  await expect(page.locator('[data-acao="cor-esfera"]')).toHaveCount(9);
  await page.click('[data-acao="cor-esfera"][data-cor="fogo"]');
  await expect(page.locator('[data-cor="fogo"]')).toHaveAttribute('aria-checked', 'true');
  // A prévia continua desenhando depois da troca (pixels acesos no centro).
  await page.waitForTimeout(400);
  const aceso = await page.locator('.aj-esfera-previa canvas').evaluate(c => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let k = 3; k < d.length; k += 4) if (d[k] > 40) n++;
    return n;
  });
  expect(aceso).toBeGreaterThan(500);
  await page.reload();
  expect(await page.evaluate(() => Esfera.corEscolhida())).toBe('fogo');
});

test('Ajustes: menu curto de assuntos, e o backup atrasado aparece no alto', async ({ page }) => {
  await page.click('#btAjustes');
  for (const a of ['Aparência', 'Gastos', 'Backup e seus dados', 'Ajuda']) {
    await expect(page.locator('.tela-ajustes .aj-titulo').filter({ hasText: a })).toHaveCount(1);
  }
  await expect(page.locator('.aj-cabeca').filter({ hasText: 'Precisa da sua atenção' })).toHaveCount(0);
  await page.click('.aj-topo [data-acao="fechar"]');
  await anotar(page, 'uber 20'); await guardar(page);
  await page.evaluate(() => { const e = Dados.carregar(); e.ultimoBackup = '2026-01-01T00:00:00Z'; Dados.salvar(); });
  await page.click('#btAjustes');
  await expect(page.locator('.aj-cabeca').filter({ hasText: 'Precisa da sua atenção' })).toHaveCount(1);
  await expect(page.locator('.aj-grupo').first().locator('[data-acao="exportar"]')).toHaveCount(1);
});

test('backup automático: guarda a cópia do dia e "Apagar tudo" pode ser desfeito', async ({ page }) => {
  await anotar(page, 'uber 20'); await guardar(page);
  await anotar(page, 'almoço 35'); await guardar(page);
  await page.evaluate(() => Copias.fazer());
  await page.click('#btAjustes');
  await page.click('[data-sub="dados"]');
  await expect(page.locator('[data-acao="copias-ligar"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('[data-acao="copia-restaurar"]')).toHaveCount(1);
  page.on('dialog', d => d.accept());
  await page.click('[data-acao="apagar"]');
  await expect(page.locator('.tela-ajustes')).toHaveCount(0);
  expect(await page.evaluate(() => Dados.itens().length)).toBe(0);
  await page.click('#btAjustes');
  await page.click('[data-sub="dados"]');
  await page.click('[data-acao="copia-restaurar"]');
  expect(await page.evaluate(() => Dados.itens().length)).toBe(2);
  await page.reload();
  expect(await page.evaluate(() => Dados.itens().length)).toBe(2);
});

test('corrigiu antes de guardar: da próxima vez o Prumo já entende do jeito ensinado', async ({ page }) => {
  await anotar(page, 'almoço 30 no Zé');
  await page.fill('#c_titulo', 'Almoço');
  await page.fill('#c_onde', 'Bar do Zé');
  await guardar(page);
  await anotar(page, 'almoço 28 no zé');
  await expect(page.locator('.confirma-aprendi')).toBeVisible();
  await expect(page.locator('#c_titulo')).toHaveValue('Almoço');
  await expect(page.locator('#c_onde')).toHaveValue('Bar do Zé');
  await expect(page.locator('#c_valor')).toHaveValue(/28/);
  await guardar(page);
  // e aparece em Ajustes → Dinheiro → O que o Prumo aprendeu com você, com o Esquecer
  await page.click('#btAjustes');
  await page.click('[data-acao="ajustes-sub"][data-sub="dinheiro"]');
  await page.click('[data-acao="ajustes-sub"][data-sub="palavras"]');
  await expect(page.locator('.tela-ajustes h2')).toHaveText('O que ele aprendeu');
  await expect(page.locator('.tela-ajustes')).toContainText('Bar do Zé');
  await page.click('[data-acao="esquecer-frase"]');
  await expect(page.locator('[data-acao="esquecer-frase"]')).toHaveCount(0);
});

test('o falar do dia a dia: "cinquenta conto de gasolina" vira R$ 50 de Gasolina', async ({ page }) => {
  await anotar(page, 'cinquenta conto de gasolina');
  await expect(page.locator('#c_titulo')).toHaveValue('Gasolina');
  await expect(page.locator('#c_valor')).toHaveValue(/50/);
});

/* Puxa o registro da direita para a esquerda (com o mouse, que gera os mesmos "pointer events" do dedo). */
async function puxar(page, item, quanto) {
  await item.scrollIntoViewIfNeeded();
  const c = await item.boundingBox();
  const y = c.y + c.height / 2, x = c.x + c.width - 20;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let k = 1; k <= 8; k++) await page.mouse.move(x - (quanto * k) / 8, y + 1);
  await page.mouse.up();
}

test('puxar o gasto para a esquerda mostra "Excluir"; tocar exclui e dá para desfazer', async ({ page }) => {
  await anotar(page, 'padaria 18'); await guardar(page);
  await anotar(page, 'farmácia 30'); await guardar(page);
  await expect(page.locator('.desliza')).toHaveCount(2);
  const item = page.locator('.desliza', { hasText: 'Padaria' }).locator('.item');
  await puxar(page, item, 120);
  await expect(page.locator('.desliza.aberto .desliza-excluir')).toBeVisible();
  await expect(page.locator('.painel')).toHaveCount(0);           // puxar não abre o Editar
  // o "Excluir" aparece na ponta direita, onde o dedo toca
  const bt = await page.locator('.desliza.aberto .desliza-excluir').boundingBox();
  await page.mouse.click(bt.x + bt.width - 40, bt.y + bt.height / 2);
  await expect(page.locator('.desliza')).toHaveCount(1);
  await expect(page.locator('.recado')).toContainText('Excluído: Padaria');
  await page.click('[data-acao="desfazer-excluir"]');
  await expect(page.locator('.desliza')).toHaveCount(2);
  await expect(page.locator('.recado')).toHaveCount(0);
});

test('puxar o registro até o fim exclui direto; puxão curto volta; toque ainda abre o Editar', async ({ page }) => {
  await anotar(page, 'padaria 18'); await guardar(page);
  await anotar(page, 'reunião amanhã às 9h'); await guardar(page);
  // puxão curto: volta para o lugar
  const comp = page.locator('.desliza').first().locator('.item');
  await puxar(page, comp, 30);
  await expect(page.locator('.desliza.aberto')).toHaveCount(0);
  // puxar até o fim, na Agenda: some sem perguntar
  const n = await page.locator('.desliza').count();
  const c = await comp.boundingBox();
  await puxar(page, comp, c.width - 30);
  await expect(page.locator('.desliza')).toHaveCount(n - 1);
  await expect(page.locator('.recado')).toContainText('Excluído');
  // toque simples continua abrindo o registro
  await page.click('.aba[data-aba="dinheiro"]');
  await page.click('.desliza .item-corpo');
  await expect(page.locator('.painel')).toBeVisible();
});
