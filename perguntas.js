/* perguntas.js — "Precisa anotar alguma coisa?" (1.34, pedido dele em 20/12/2026:
   "tenho dificuldade de até abrir o aplicativo para anotar, principalmente logo depois
   de um gasto").

   Só no app Android. O Prumo pergunta, numa notificação, nos horários escolhidos (e/ou
   deixa a pergunta sempre na barra). A pessoa ESCREVE A RESPOSTA NA PRÓPRIA NOTIFICAÇÃO
   ("uber 25"); a parte nativa (Perguntas.java) guarda o texto com a hora em que foi escrito,
   e este arquivo o transforma em lançamento quando o app abre:
     - gasto ou entrada simples, com valor → guarda sozinho, com a data da resposta, e conta
       no recado ("Anotado pela notificação: …");
     - o resto (compromisso, parcelas, conta fixa, sem valor…) → abre a confirmação de
       sempre, uma de cada vez, para conferir antes de guardar. */

const Perguntas = {
  HORAS_OPCOES: ['08:00', '10:00', '12:30', '15:00', '18:00', '20:00', '22:00'],
  HORAS_PADRAO: ['12:30', '20:00'],
  PULAR_MIN: 60,                 // anotou algo há menos de 1 h? Não pergunta.
  fila: [],                      // respostas que precisam da confirmação

  config() {
    const e = Dados.carregar();
    const c = e.perguntas || {};
    return {
      ligado: !!c.ligado,
      horas: Array.isArray(c.horas) ? c.horas.slice().sort() : this.HORAS_PADRAO.slice(),
      barra: !!c.barra
    };
  },
  mudar(mudancas) {
    const e = Dados.carregar();
    e.perguntas = Object.assign(this.config(), mudancas);
    Dados.salvar();
    this.programar();
  },

  plugin() { return typeof Avisos !== 'undefined' && Avisos.nativo ? Avisos.nativoPrumo() : null; },
  disponivel() { const p = this.plugin(); return !!(p && p.definirPerguntas); },

  /* Hora (ms) do último lançamento: a pergunta não vem logo depois de anotar. */
  ultimoRegistro() {
    const i = Dados.itens()[0];                     // itens vêm do mais novo ao mais velho
    const t = i && i.criadoEm ? Date.parse(i.criadoEm) : 0;
    return isNaN(t) ? 0 : t;
  },

  /* Manda a configuração para a parte nativa (a cada salvamento e ao abrir). */
  programar() {
    const p = this.plugin();
    if (!p || !p.definirPerguntas) return;
    const c = this.config();
    try {
      const r = p.definirPerguntas({ ligado: c.ligado, horas: c.horas, barra: c.barra,
        ultimo: this.ultimoRegistro(), pular: this.PULAR_MIN * 60000 });
      if (r && r.catch) r.catch(() => {});
    } catch (e) {}
  },

  /* "Simples" = dá para guardar sem conferir: gasto/entrada com valor, sem parcelas nem conta fixa. */
  simples(r) {
    return (r.tipo === 'gasto' || r.tipo === 'receita') && r.valor > 0 && !(r.parcelas >= 2) && !r.todoDia;
  },

  /* Transforma uma resposta em item. Devolve { salvo } ou { rascunho }. */
  transformar(resp, op) {
    op = op || {};
    const quando = new Date(resp.quando || Date.now());
    const r = interpretar(String(resp.texto || ''), { hoje: quando, aprendidas: op.aprendidas || {}, frases: op.frases || {}, lugares: op.lugares || [] });
    if (this.simples(r)) {
      const item = Object.assign({}, r);
      if (!item.data) item.data = paraISO(quando);
      delete item.parcelas; delete item.todoDia; delete item.categoriaOriginal;
      item.viaNotificacao = true;
      return { item };
    }
    return { rascunho: r };
  },

  /* Ao abrir (e ao voltar para o app): pega as respostas e trata cada uma. */
  async aplicar() {
    const p = this.plugin();
    if (!p || !p.respostasPerguntas) return;
    let lista = [];
    try { lista = ((await p.respostasPerguntas()) || {}).respostas || []; } catch (e) { return; }
    if (!lista.length) return;
    const guardados = [];
    for (const resp of lista) {
      const t = this.transformar(resp, { aprendidas: Dados.carregar().aprendidas, frases: Dados.carregar().frases, lugares: lugaresUsados() });
      if (t.item) guardados.push(Dados.adicionar(t.item));
      else this.fila.push(t.rascunho);
    }
    if (guardados.length) {
      App.recado = null;
      App.recadoTexto = 'Anotado pela notificação: ' + guardados.map(i =>
        i.titulo + (i.onde && i.onde !== i.titulo ? ' (' + i.onde + ')' : '') + ', ' + fmtMoeda(i.valor)).join('; ') +
        '. Toque no item em Dinheiro para corrigir.';
      if (!App.rascunho) App.aba = 'dinheiro';
    }
    if (typeof Avisos !== 'undefined') Avisos.programar();
    if (!this.proxima()) render();
  },

  /* Abre a próxima resposta que precisa de confirmação (se nada estiver aberto). */
  proxima() {
    if (App.rascunho || !this.fila.length) return false;
    const r = Avisos.ajustarAlarme(this.fila.shift());
    r.categoriaOriginal = r.categoria;
    App.rascunho = r;
    render();
    renderConfirma();
    return true;
  },

  /* ---- a página dos Ajustes ---- */
  ajustesHTML() {
    const c = this.config();
    const horas = this.HORAS_OPCOES.concat(c.horas.filter(h => !this.HORAS_OPCOES.includes(h))).sort();
    return grupoAj('', [
      linhaAj({ acao: 'pergunta-ligar', icone: 'sino', cor: 'rosa', titulo: 'Perguntar nos horários',
                sub: 'Uma notificação: “Precisa anotar alguma coisa?”', chave: c.ligado }),
      linhaAj({ acao: 'pergunta-barra', icone: 'barra', cor: 'roxo', titulo: 'Deixar sempre na barra',
                sub: 'A pergunta fica fixa lá em cima, sem som', chave: c.barra })
    ], 'Responda escrevendo na própria notificação, como faria aqui: <strong>uber 25</strong>, <strong>almoço 30 no ifood</strong>. ' +
       'Gasto com valor é guardado sozinho; o resto aparece para você conferir quando abrir o Prumo.') +
    (c.ligado ? grupoAj('Horários', horas.map(h => {
      const sim = c.horas.includes(h);
      return `<button type="button" class="aj-linha aj-opcao" data-acao="pergunta-hora" data-hora="${h}" role="checkbox" aria-checked="${sim}">
         <span class="aj-texto"><span class="aj-titulo">${h.replace(/^0/, '').replace(':', 'h').replace('h00', 'h')}</span></span>
         <span class="aj-radio caixa${sim ? ' marcado' : ''}" aria-hidden="true"></span></button>`;
    }), 'Pode marcar vários. Se você anotou algo na última hora, ele não pergunta.') : '') +
    grupoAj('', [
      linhaAj({ acao: 'pergunta-testar', icone: 'testar', cor: 'verde', titulo: 'Ver como fica', sub: 'Mostra a pergunta agora', seta: false })
    ]);
  },

  /* Ações dos Ajustes. Devolve true se tratou. */
  acao(acao, alvo) {
    if (acao === 'pergunta-ligar' || acao === 'pergunta-barra') {
      const c = this.config();
      const chave = acao === 'pergunta-ligar' ? 'ligado' : 'barra';
      const ligar = !c[chave];
      this.mudar({ [chave]: ligar });
      if (ligar && Avisos.permitido !== true) Avisos.pedirPermissao();
      painelAjustes('perguntar');
      return true;
    }
    if (acao === 'pergunta-hora') {
      const c = this.config(), h = alvo.dataset.hora;
      let horas = c.horas.includes(h) ? c.horas.filter(x => x !== h) : c.horas.concat(h);
      if (!horas.length) horas = [h];                // pelo menos um horário
      this.mudar({ horas });
      painelAjustes('perguntar');
      return true;
    }
    if (acao === 'pergunta-testar') {
      const p = this.plugin();
      if (Avisos.permitido === false) { alert('O Android está bloqueando os avisos do Prumo. Libere em Ajustes → Avisos e alarme.'); return true; }
      if (p && p.testarPergunta) p.testarPergunta().catch(() => {});
      alert('Pronto: puxe a barra de notificações. Toque em Responder e escreva, por exemplo, “uber 25”.');
      return true;
    }
    return false;
  }
};
