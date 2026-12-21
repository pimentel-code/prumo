/* relatorio-prova.js — contas do "Relatório e planilha" e os arquivos Excel/PDF (20/12/2026).
   Roda com o app inteiro carregado (navegador de mentira). Se PRUMO_SAIDA existir (Node),
   grava os arquivos lá para o validar-arquivos.py abrir de verdade. */
let falhasR = 0;
function provaR(nome, f) {
  let ok = false;
  try { ok = f(); } catch (e) { print('  erro: ' + (e && e.stack || e)); }
  if (!ok) falhasR++;
  print((ok ? 'ok      ' : 'FALHOU  ') + nome);
}
const g = (titulo, valor, data, extra) => Object.assign({ id: Math.random().toString(36).slice(2), tipo: 'gasto', titulo, valor, data, categoria: 'Outros' }, extra || {});
const ITENS = [
  g('Pizza', 70, '2026-12-02', { onde: 'iFood', categoria: 'Alimentação' }),
  g('Lanche', 30, '2026-12-05', { onde: 'ifood', categoria: 'Alimentação' }),          // escrita velha: mesmo lugar
  g('Almoço', 25, '2026-12-05', { categoria: 'Alimentação' }),                           // comida sem iFood
  g('Corrida', 18.5, '2026-12-06', { onde: 'Uber', categoria: 'Transporte' }),
  g('Remédio', 47, '2026-12-07', { onde: 'Farmácia', categoria: 'Saúde' }),
  g('Remédios', 93.2, '2026-12-15', { onde: 'Pague Menos', categoria: 'Saúde' }),
  g('TV (compra)', 1200, '2026-12-10', { compra: 10, grupo: 'x' }),                      // não soma: quem soma são as parcelas
  g('TV', 120, '2026-12-10', { parcela: '1/10', grupo: 'x' }),
  g('TV', 120, '2027-01-10', { parcela: '2/10', grupo: 'x' }),                           // futura: fora
  g('Gasolina (Ação) <b>', 200, '2026-11-20', { onde: 'Posto', categoria: 'Transporte' }), // outro mês; texto com caracteres chatos
  { id: 'r1', tipo: 'receita', titulo: 'Salário', valor: 5000, data: '2026-12-05' },
  { id: 't1', tipo: 'tarefa', titulo: 'Pagar luz', data: '2026-12-05' }
];
const HOJE = '2026-12-20';
const dez = Relatorio.montar(ITENS, { de: '2026-12-01', ate: '2026-12-31', rotulo: 'dezembro de 2026', hoje: HOJE, geradoEm: new Date(2026, 11, 20, 10, 30) });

provaR('só gastos do período que já aconteceram; compra parcelada conta pela parcela', () =>
  dez.n === 7 && Math.abs(dez.total - (70 + 30 + 25 + 18.5 + 47 + 93.2 + 120)) < 0.001);
provaR('"iFood" e "ifood" somam juntos; nome mais recente vence', () => {
  const i = dez.porOnde.find(x => x.chave === 'ifood');
  return i && i.total === 100 && i.n === 2 && i.nome === "ifood";
});
provaR('comida sem lugar fica em "Sem local informado"', () => {
  const s = dez.porOnde.find(x => x.chave === '');
  return s && s.nome === 'Sem local informado' && s.total === 145;   // almoço 25 + TV 120
});
provaR('por categoria: Alimentação = 125 (iFood + almoço)', () => dez.porCategoria.find(x => x.chave === 'Alimentação').total === 125);
provaR('itens em comum juntam "Remédio" e "Remédios"', () => {
  const r = dez.comuns.find(x => x.chave === 'remedio');
  return r && r.n === 2 && Math.abs(r.total - 140.2) < 0.001;
});
provaR('filtro por lugar', () => {
  const f = Relatorio.montar(ITENS, { de: '2026-12-01', ate: '2026-12-31', rotulo: 'x', hoje: HOJE, filtro: { tipo: 'onde', chave: 'ifood', nome: 'iFood' } }).filtrado;
  return f.n === 2 && f.total === 100;
});
provaR('busca "remedios" acha "Remédio" e "Remédios"', () => {
  const f = Relatorio.montar(ITENS, { de: '2026-12-01', ate: '2026-12-31', rotulo: 'x', hoje: HOJE, busca: 'remedios' }).filtrado;
  return f.n === 2 && Math.abs(f.total - 140.2) < 0.001;
});
provaR('busca pelo lugar ("uber") e filtro + busca juntos', () => {
  const a = Relatorio.montar(ITENS, { de: '0000', ate: '9999', rotulo: 'x', hoje: HOJE, busca: 'uber' }).filtrado;
  const b = Relatorio.montar(ITENS, { de: '0000', ate: '9999', rotulo: 'x', hoje: HOJE, busca: 'pizza', filtro: { tipo: 'categoria', chave: 'Alimentação', nome: 'Alimentação' } }).filtrado;
  return a.n === 1 && b.n === 1 && b.total === 70;
});
provaR('período "tudo" pega novembro e mostra mês a mês', () => {
  const t = Relatorio.montar(ITENS, { de: '0000-00-00', ate: '9999-99-99', rotulo: 'tudo', hoje: HOJE });
  return t.n === 8 && t.porMes.length === 2 && t.porMes[0].chave === '2026-11';
});
provaR('períodos: mês, ano, datas invertidas', () => {
  const m = Relatorio.periodo({ periodo: 'mes' }, HOJE, { ano: 2026, mes: 11 });
  const a = Relatorio.periodo({ periodo: 'ano' }, HOJE, { ano: 2026, mes: 11 });
  const d = Relatorio.periodo({ periodo: 'datas', de: '2026-12-10', ate: '2026-12-01' }, HOJE, { ano: 2026, mes: 11 });
  return m.de === '2026-12-01' && m.rotulo === 'dezembro de 2026' && m.arquivo === 'dezembro-2026' &&
         a.de === '2026-01-01' && a.ate === '2026-12-31' && d.de === '2026-12-01' && d.ate === '2026-12-10';
});

// ---- arquivos ----
const comFiltro = Relatorio.montar(ITENS, { de: '0000-00-00', ate: '9999-99-99', rotulo: 'todos os gastos até 20/12/2026', hoje: HOJE,
  geradoEm: new Date(2026, 11, 20, 10, 30), filtro: { tipo: 'onde', chave: 'ifood', nome: 'iFood' } });
const xlsx = Planilha.xlsx(comFiltro);
const pdf = Planilha.pdf(comFiltro);
provaR('crc32 confere com o valor conhecido', () => Planilha.crc32(Planilha.utf8('123456789')) === 0xcbf43926);
provaR('Excel: é um zip (PK) com as duas abas', () => {
  const txt = String.fromCharCode.apply(null, xlsx.subarray(0, Math.min(xlsx.length, 60000)));
  return xlsx[0] === 0x50 && xlsx[1] === 0x4b && txt.includes('xl/worksheets/sheet2.xml') && txt.includes('SUBTOTAL(9,E2:E9)');
});
provaR('PDF: cabeçalho, fim e texto com acento em WinAnsi', () => {
  let txt = ''; for (let i = 0; i < pdf.length; i++) txt += String.fromCharCode(pdf[i]);
  return txt.startsWith('%PDF-1.4') && txt.trimEnd().endsWith('%%EOF') && txt.includes('(Relat\\363rio de gastos)') && !/[\u0100-\uffff]/.test(txt);
});
provaR('PDF: texto longo é cortado com "…" e cabe na coluna', () => {
  const t = Planilha.caber('Um título comprido demais para caber numa coluna estreita da tabela', 80, 9.5);
  return t.endsWith('\u0085') && Planilha.largura(t, 9.5) <= 80;
});
provaR('PDF: emoji some sem quebrar o arquivo', () => Planilha.win('Pizza 🍕 no iFood') === 'Pizza no iFood');
provaR('relatório na tela: corpo mostra os totais e o filtro', () => {
  Relatorio.estado = { periodo: 'tudo', filtro: { tipo: 'onde', chave: 'ifood', nome: 'iFood' }, busca: '' };
  const h = Relatorio.corpoHTML(comFiltro);
  Relatorio.estado = null;
  return h.includes('Por onde') && h.includes('Filtrando') && h.includes('Itens em comum') && h.includes('Mês a mês') && !h.includes('<b>,') && !h.includes('(Ação) <b>');
});

if (typeof require === 'function' && typeof process !== 'undefined' && process.env.PRUMO_SAIDA) {
  const fs = require('fs');
  fs.writeFileSync(process.env.PRUMO_SAIDA + '/teste.xlsx', xlsx);
  fs.writeFileSync(process.env.PRUMO_SAIDA + '/teste.pdf', pdf);
  // Um relatório grande (300 gastos) para ver a quebra de página.
  const muitos = [];
  for (let k = 0; k < 300; k++) muitos.push(g(['Pizza', 'Uber para o trabalho', 'Remédio de pressão', 'Mercado do mês'][k % 4] + ' ' + k, 10 + k, '2026-' + String(1 + k % 12).padStart(2, '0') + '-0' + (1 + k % 9),
    { onde: ['iFood', 'Uber', 'Farmácia', ''][k % 4], categoria: ['Alimentação', 'Transporte', 'Saúde', 'Mercado'][k % 4] }));
  const grande = Relatorio.montar(muitos, { de: '2026-01-01', ate: '2026-12-31', rotulo: 'ano de 2026', hoje: HOJE });
  fs.writeFileSync(process.env.PRUMO_SAIDA + '/grande.pdf', Planilha.pdf(grande));
  fs.writeFileSync(process.env.PRUMO_SAIDA + '/grande.xlsx', Planilha.xlsx(grande));
  print('        (arquivos gravados em ' + process.env.PRUMO_SAIDA + ')');
}

print(falhasR ? falhasR + ' PROBLEMA(S) no relatório' : 'tudo passou');
if (falhasR) throw new Error(falhasR + ' prova(s) do relatório falharam');
