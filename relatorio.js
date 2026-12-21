/* relatorio.js — "Relatório e planilha": quanto foi gasto com cada coisa
   (iFood, Uber, remédios…) e a planilha em Excel ou PDF para baixar.

   Pedido dele (20/12/2026): planilha com TODOS os gastos, no formato que a
   pessoa escolher, e os totais do que se repete; filtro dentro do app.
   As contas (montar, agrupar, casa) não tocam na tela: dá para provar sem navegador.
   Gerar os arquivos fica em planilha.js. */

const Relatorio = {
  estado: null,     // { periodo: 'mes'|'ano'|'tudo'|'datas', de, ate, filtro: {tipo, chave, nome}|null, busca }

  /* ---------- as contas ---------- */

  /* "Remédios", "remedio" e "Remédio " viram a mesma chave (sem acento, sem plural). */
  chaveTexto(s) {
    return semAcento(String(s || '')).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean)
      .map(p => p.length > 3 && /[^s]s$/.test(p) ? p.slice(0, -1) : p).join(' ');
  },

  /* Os gastos que contam: tipo gasto, fora o registro da compra parcelada (quem soma são as parcelas),
     dentro do período e que já aconteceram (parcela do mês que vem ainda não saiu). */
  gastos(itens, de, ate, hoje) {
    return itens.filter(i => i.tipo === 'gasto' && !i.compra && i.data && i.data >= de && i.data <= ate &&
                             i.data <= hoje && typeof i.valor === 'number')
      .slice().sort((a, b) => a.data.localeCompare(b.data) || (a.criadoEm || '').localeCompare(b.criadoEm || ''));
  },

  agrupar(lista, chaveDe, nomeDe) {
    const mapa = {};
    lista.forEach(i => {
      const k = chaveDe(i);
      if (!mapa[k]) mapa[k] = { chave: k, nome: nomeDe(i, k), total: 0, n: 0 };
      mapa[k].total += i.valor; mapa[k].n++;
    });
    return Object.values(mapa).map(g => Object.assign(g, { total: Math.round(g.total * 100) / 100 }))
      .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
  },

  chaveOnde(i) { return i.onde ? semAcento(i.onde).trim() : ''; },

  /* O item entra no filtro? filtro = { tipo: 'onde'|'categoria'|'comum'|'busca', chave } */
  casa(i, filtro) {
    if (!filtro) return true;
    if (filtro.tipo === 'onde') return this.chaveOnde(i) === filtro.chave;
    if (filtro.tipo === 'categoria') return (i.categoria || 'Outros') === filtro.chave;
    if (filtro.tipo === 'comum') return this.chaveTexto(i.titulo) === filtro.chave;
    if (filtro.tipo === 'busca') {
      const termo = this.chaveTexto(filtro.chave);
      if (!termo) return true;
      return this.chaveTexto([i.titulo, i.texto, i.onde, i.categoria].join(' ')).includes(termo);
    }
    return true;
  },

  /* Tudo que a tela e os arquivos mostram, já somado. */
  montar(itens, op) {
    const lista = this.gastos(itens, op.de, op.ate, op.hoje);
    const total = Math.round(lista.reduce((t, i) => t + i.valor, 0) * 100) / 100;
    // Nome mais recente de cada lugar ("ifood" velho e "iFood" novo: vale o novo).
    const nomeOnde = {};
    lista.forEach(i => { if (i.onde) nomeOnde[this.chaveOnde(i)] = i.onde; });
    const porOnde = this.agrupar(lista, i => this.chaveOnde(i), (i, k) => k ? nomeOnde[k] : 'Sem local informado');
    const porCategoria = this.agrupar(lista, i => i.categoria || 'Outros', i => i.categoria || 'Outros');
    // Itens em comum: o mesmo "o quê" lançado mais de uma vez. Nome = a escrita mais usada.
    const escritas = {};
    lista.forEach(i => {
      const k = this.chaveTexto(i.titulo);
      escritas[k] = escritas[k] || {};
      escritas[k][i.titulo] = (escritas[k][i.titulo] || 0) + 1;
    });
    const maisUsada = k => Object.entries(escritas[k]).sort((a, b) => b[1] - a[1])[0][0];
    const comuns = this.agrupar(lista, i => this.chaveTexto(i.titulo), (i, k) => maisUsada(k)).filter(g => g.n >= 2 && g.chave);
    const porMes = this.agrupar(lista, i => i.data.slice(0, 7), (i, k) => NOMES_MES[+k.slice(5, 7) - 1] + ' de ' + k.slice(0, 4))
      .sort((a, b) => a.chave.localeCompare(b.chave));
    const filtros = [];
    if (op.filtro) filtros.push(op.filtro);
    if (op.busca && this.chaveTexto(op.busca)) filtros.push({ tipo: 'busca', chave: op.busca, nome: '“' + op.busca.trim() + '”' });
    let filtrado = null;
    if (filtros.length) {
      const fl = lista.filter(i => filtros.every(f => this.casa(i, f)));
      filtrado = { rotulo: filtros.map(f => f.nome).join(' + '), lista: fl, n: fl.length,
                   total: Math.round(fl.reduce((t, i) => t + i.valor, 0) * 100) / 100 };
    }
    return { rotulo: op.rotulo, de: op.de, ate: op.ate, hoje: op.hoje, geradoEm: op.geradoEm || new Date(),
             lista, total, n: lista.length, porOnde, porCategoria, comuns, porMes, filtrado };
  },

  /* O período escolhido → { de, ate, rotulo, nomeArquivo } */
  periodo(est, hoje, mesRef) {
    const p2 = n => String(n).padStart(2, '0');
    const br = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
    if (est.periodo === 'ano') {
      const a = mesRef.ano;
      return { de: a + '-01-01', ate: a + '-12-31', rotulo: 'ano de ' + a, arquivo: String(a) };
    }
    if (est.periodo === 'tudo') return { de: '0000-00-00', ate: '9999-99-99', rotulo: 'todos os gastos até ' + br(hoje), arquivo: 'ate-' + hoje };
    if (est.periodo === 'datas') {
      let de = est.de || hoje.slice(0, 8) + '01', ate = est.ate || hoje;
      if (de > ate) [de, ate] = [ate, de];
      return { de, ate, rotulo: 'de ' + br(de) + ' a ' + br(ate), arquivo: de + '-a-' + ate };
    }
    const k = mesRef.ano + '-' + p2(mesRef.mes + 1);
    return { de: k + '-01', ate: k + '-31', rotulo: NOMES_MES[mesRef.mes] + ' de ' + mesRef.ano,
             arquivo: NOMES_MES[mesRef.mes].normalize('NFD').replace(/[\u0300-\u036f]/g, '') + '-' + mesRef.ano };
  },

  atual() {
    const est = this.estado;
    const per = this.periodo(est, hojeISO(), App.mesRef);
    const rel = this.montar(Dados.itens(), { de: per.de, ate: per.ate, rotulo: per.rotulo, hoje: hojeISO(),
                                             filtro: est.filtro, busca: est.busca });
    rel.arquivo = 'prumo-gastos-' + per.arquivo;
    return rel;
  },

  /* ---------- a tela ---------- */

  EMOJI_LUGAR: { 'ifood': '🛵', '99food': '🛵', 'rappi': '🛵', 'keeta': '🛵', 'ze delivery': '🍺', 'uber': '🚗', '99': '🚕',
                 'indrive': '🚗', 'farmacia': '💊', 'drogaria': '💊', 'padaria': '🥖', 'mercado': '🛒', 'supermercado': '🛒',
                 'feira': '🥬', 'acougue': '🥩', 'posto': '⛽', 'restaurante': '🍽️', 'lanchonete': '🍔', 'shopping': '🛍️',
                 'mercado livre': '📦', 'shopee': '📦', 'amazon': '📦', 'shein': '👕', 'aliexpress': '📦', 'temu': '📦', 'magalu': '📦' },
  CORES: ['#e0565b', '#e8893a', '#d9b026', '#4fae6a', '#2f9e9a', '#3f7fd9', '#7a5cd6', '#c4569b'],

  abrir() {
    this.estado = { periodo: 'mes', de: null, ate: null, filtro: null, busca: '' };
    this.render();
  },

  render() {
    const velho = document.querySelector('#painel .tela-relatorio');
    const rolagem = velho ? velho.scrollTop : 0;
    const est = this.estado, rel = this.atual();
    const mesNome = NOMES_MES[App.mesRef.mes];
    const chip = (p, t) => `<button type="button" class="chip${est.periodo === p ? ' ativo' : ''}" data-acao="rel-periodo" data-p="${p}">${t}</button>`;
    document.getElementById('painel').innerHTML = `<div class="painel-fundo tela-cheia">
      <div class="painel tela-ajustes tela-relatorio">
        <div class="aj-topo">
          <button type="button" class="icone-botao" data-acao="fechar" aria-label="Voltar">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>
          <h2>Relatório de gastos</h2>
        </div>
        <div class="rel-periodos" role="group" aria-label="Período">
          ${chip('mes', mesNome.charAt(0).toUpperCase() + mesNome.slice(1) + (App.mesRef.ano !== new Date().getFullYear() ? ' ' + App.mesRef.ano : ''))}
          ${chip('ano', 'Ano ' + App.mesRef.ano)}${chip('tudo', 'Tudo')}${chip('datas', 'Escolher datas')}
        </div>
        ${est.periodo === 'datas' ? `<div class="rel-datas">
          <div class="campo"><label for="rel_de">De</label><input id="rel_de" type="date" value="${rel.de}"></div>
          <div class="campo"><label for="rel_ate">Até</label><input id="rel_ate" type="date" value="${rel.ate}"></div></div>` : ''}
        <div class="entrada rel-busca">
          <input id="rel_busca" type="search" enterkeyhint="search" autocomplete="off" placeholder="Procurar: remédio, pizza, gasolina…" value="${esc(est.busca)}">
        </div>
        <div id="rel_corpo">${this.corpoHTML(rel)}</div>
        <div class="rel-baixar">
          <button type="button" class="principal" data-acao="rel-excel"${rel.n ? '' : ' disabled'}>⬇ Planilha Excel</button>
          <button type="button" data-acao="rel-pdf"${rel.n ? '' : ' disabled'}>⬇ PDF</button>
        </div>
      </div></div>`;
    const nova = document.querySelector('#painel .tela-relatorio');
    if (nova && rolagem) nova.scrollTop = rolagem;
  },

  /* Só a parte de baixo (a busca redesenha isto, sem tirar o teclado da caixa). */
  atualizarCorpo() {
    const corpo = document.getElementById('rel_corpo');
    if (!corpo) return;
    const rel = this.atual();
    corpo.innerHTML = this.corpoHTML(rel);
    document.querySelectorAll('.rel-baixar button').forEach(b => { b.disabled = !rel.n; });
  },

  linhaHTML(g, n, maior, total, tipo, emoji) {
    const cor = this.CORES[n % this.CORES.length];
    const ativo = this.estado.filtro && this.estado.filtro.tipo === tipo && this.estado.filtro.chave === g.chave;
    return `<button type="button" class="barra-linha rel-linha${ativo ? ' ativo' : ''}" style="--cor:${cor}" data-acao="rel-filtro"
        data-tipo="${tipo}" data-chave="${esc(g.chave)}" data-nome="${esc(g.nome)}">
        <div class="selo" style="background:color-mix(in srgb, ${cor} 15%, transparent)">${emoji}</div>
        <div class="barra-conteudo">
          <div class="barra-topo"><span>${esc(g.nome)} <small>· ${g.n}×</small></span><span>${esc(fmtMoeda(g.total))} · ${total ? Math.round(g.total / total * 100) : 0}%</span></div>
          <div class="barra-trilho"><div class="barra-cheia" style="width:${Math.max(3, Math.round(g.total / maior * 100))}%"></div></div>
        </div>
      </button>`;
  },

  secaoHTML(titulo, grupos, tipo, emojiDe, explica) {
    if (!grupos.length) return '';
    const maior = grupos[0].total, total = grupos.reduce((t, g) => t + g.total, 0);
    return `<div class="secao-titulo">${titulo}</div>${explica ? `<p class="rel-explica">${explica}</p>` : ''}` +
      grupos.map((g, n) => this.linhaHTML(g, n, maior, total, tipo, emojiDe(g))).join('');
  },

  corpoHTML(rel) {
    if (!rel.n) return vazio('Nenhum gasto aqui', 'Não há gastos lançados em ' + rel.rotulo + '. Escolha outro período lá em cima.', '🧾');
    let h = `<div class="caixa caixa-saldo rel-total"><div class="rotulo">Gastou em ${esc(rel.rotulo)}</div>
      <div class="numero"><small>R$</small>${esc(fmtMoedaNua(rel.total))}</div>
      <div class="previsao"><span>${rel.n} lançamento${rel.n === 1 ? '' : 's'}</span></div></div>`;
    const f = rel.filtrado;
    if (f) {
      h += `<div class="rel-filtro">
          <div class="rel-filtro-topo"><span>Filtrando <b>${esc(f.rotulo)}</b></span>
            <button type="button" class="mini" data-acao="rel-limpar">✕ Limpar</button></div>
          <div class="rel-filtro-total">${esc(fmtMoeda(f.total))} <small>em ${f.n} gasto${f.n === 1 ? '' : 's'}${rel.total ? ' · ' + Math.round(f.total / rel.total * 100) + '% do período' : ''}</small></div>
          ${f.n ? '<div class="rel-itens">' + f.lista.slice().reverse().map(i => this.itemHTML(i)).join('') + '</div>'
                : '<p class="rel-explica">Nenhum gasto com isso no período.</p>'}
        </div>`;
    }
    h += this.secaoHTML('Por onde', rel.porOnde, 'onde', g => g.chave ? (this.EMOJI_LUGAR[g.chave] || '📍') : '❔',
      'Toque numa linha para ver só aqueles gastos.');
    h += this.secaoHTML('Por categoria', rel.porCategoria, 'categoria', g => EMOJI_CATEGORIA[g.chave] || '💸');
    h += this.secaoHTML('Itens em comum', rel.comuns, 'comum', () => '🔁', 'O mesmo gasto lançado mais de uma vez (ex.: “remédio” e “remédios” juntos).');
    if (rel.porMes.length > 1) {
      h += '<div class="secao-titulo">Mês a mês</div><div class="rel-meses">' + rel.porMes.map(m =>
        `<div class="rel-mes"><span>${esc(m.nome.charAt(0).toUpperCase() + m.nome.slice(1))}</span><b>${esc(fmtMoeda(m.total))}</b></div>`).join('') + '</div>';
    }
    h += `<p class="rel-explica rel-rodape">A planilha leva <b>todos os ${rel.n} gastos</b> do período e os totais acima${f ? ' (e o filtro)' : ''}. Compra parcelada entra pelas parcelas; parcela futura só no mês dela.</p>`;
    return h;
  },

  itemHTML(i) {
    const info = [fmtDataCurta(i.data), i.onde ? '📍 ' + i.onde : '', i.categoria || '', i.parcela ? 'parcela ' + i.parcela : ''].filter(Boolean);
    return `<div class="rel-item"><div><strong>${esc(i.titulo)}</strong><span>${info.map(esc).join(' · ')}</span></div>
      <b>${esc(fmtMoeda(i.valor))}</b></div>`;
  },

  /* ---------- baixar ---------- */

  async baixar(formato, botao) {
    const rel = this.atual();
    if (!rel.n) return;
    const texto = botao.textContent;
    botao.disabled = true; botao.textContent = 'Gerando…';
    try {
      const excel = formato === 'excel';
      const bytes = excel ? Planilha.xlsx(rel) : Planilha.pdf(rel);
      await Planilha.entregar(bytes, rel.arquivo + (excel ? '.xlsx' : '.pdf'),
        excel ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf',
        'Gastos — ' + rel.rotulo);
    } catch (e) {
      if (!/cancel|abort/i.test(String(e && (e.message || e)))) alert('Não consegui gerar o arquivo: ' + (e && e.message || e));
    } finally { botao.disabled = false; botao.textContent = texto; }
  },

  /* Ações dos botões (chamado pelo app.js). Devolve true se a ação era daqui. */
  acao(acao, alvo) {
    if (acao === 'relatorio') { this.abrir(); return true; }
    if (!this.estado || !/^rel-/.test(acao)) return false;
    if (acao === 'rel-periodo') { this.estado.periodo = alvo.dataset.p; this.render(); return true; }
    if (acao === 'rel-filtro') {
      const f = this.estado.filtro, tipo = alvo.dataset.tipo, chave = alvo.dataset.chave;
      this.estado.filtro = (f && f.tipo === tipo && f.chave === chave) ? null
        : { tipo, chave, nome: tipo === 'onde' && !chave ? 'sem local informado' : alvo.dataset.nome };
      this.render();
      const caixa = document.querySelector('#painel .tela-relatorio'), filtro = document.querySelector('.rel-filtro');
      if (caixa && filtro && this.estado.filtro) caixa.scrollTop = Math.max(0, filtro.offsetTop - 70);
      return true;
    }
    if (acao === 'rel-limpar') { this.estado.filtro = null; this.estado.busca = ''; this.render(); return true; }
    if (acao === 'rel-excel') { this.baixar('excel', alvo); return true; }
    if (acao === 'rel-pdf') { this.baixar('pdf', alvo); return true; }
    return false;
  }
};

if (typeof document !== 'undefined' && document.addEventListener) {
  let espera = null;
  document.addEventListener('input', evento => {
    if (!Relatorio.estado) return;
    const id = evento.target.id || '';
    if (id === 'rel_busca') {
      Relatorio.estado.busca = evento.target.value;
      clearTimeout(espera); espera = setTimeout(() => Relatorio.atualizarCorpo(), 180);
    }
  });
  document.addEventListener('change', evento => {
    if (!Relatorio.estado) return;
    const id = evento.target.id || '';
    if (id === 'rel_de' || id === 'rel_ate') {
      Relatorio.estado[id === 'rel_de' ? 'de' : 'ate'] = evento.target.value || null;
      Relatorio.render();
    }
  });
}
