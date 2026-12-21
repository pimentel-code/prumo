/* copias.js — backup automático (20/12/2026, pedido dele).

   Antes o backup dependia de ele lembrar. Agora, a cada mudança (com uma espera de alguns
   segundos, para juntar várias), o Prumo guarda sozinho UMA CÓPIA POR DIA:

   1) Dentro do próprio app (todos os aparelhos, iPhone inclusive): as cópias dos últimos
      dias, numa chave separada (prumo.copias.v1). Servem para desfazer um "Apagar tudo",
      um restaurar errado ou um defeito — "Apagar tudo" NÃO apaga as cópias.
   2) Só no app Android: um arquivo na pasta Documentos/Prumo do celular
      (prumo-backup-automatico-AAAA-MM-DD.json), um por dia, guardando os últimos 10.
      Fica fora do app: sobrevive se o app for apagado e dá para restaurar pelo
      "Restaurar um backup" (escolhendo o arquivo).

   O que isto NÃO protege: perder ou quebrar o celular. Para isso continua valendo
   mandar o backup para fora (Drive, WhatsApp, e-mail) — o aviso dos Ajustes segue. */

const Copias = {
  CHAVE: 'prumo.copias.v1',
  CHAVE_ESTADO: 'prumo.copias.estado',
  CHAVE_LIGADO: 'prumo.copias.ligado',
  DIAS_NO_APP: 5,                  // cópias dentro do app
  ARQUIVOS: 10,                    // arquivos na pasta Documentos/Prumo (Android)
  PASTA: 'Prumo',
  LIMITE_APP: 1500000,             // dados maiores que ~1,5 MB: não duplica dentro do app (espaço é pouco)
  _timer: null,

  ligado() { try { return localStorage.getItem(this.CHAVE_LIGADO) !== 'nao'; } catch (e) { return true; } },
  ligar(sim) { try { localStorage.setItem(this.CHAVE_LIGADO, sim ? 'sim' : 'nao'); } catch (e) {} if (sim) this.agendar(0); },

  hoje() { const d = new Date(), z = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); },

  /* O pacote é o mesmo do backup manual (dá para restaurar pelo mesmo caminho). */
  pacote() {
    const e = Dados.carregar();
    return JSON.stringify({ app: 'Prumo', versao: 1, exportadoEm: new Date().toISOString(), automatico: true,
                            itens: e.itens, aprendidas: e.aprendidas, frases: e.frases || {}, fixas: e.fixas });
  },

  lista() {
    try { const l = JSON.parse(localStorage.getItem(this.CHAVE) || '[]'); return Array.isArray(l) ? l : []; }
    catch (e) { return []; }
  },
  estado() {
    try { return JSON.parse(localStorage.getItem(this.CHAVE_ESTADO) || '{}') || {}; } catch (e) { return {}; }
  },
  gravarEstado(m) {
    try { localStorage.setItem(this.CHAVE_ESTADO, JSON.stringify(Object.assign(this.estado(), m))); } catch (e) {}
  },

  /* Chamado a cada salvamento e ao abrir. */
  agendar(espera) {
    if (!this.ligado()) return;
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.fazer(), espera == null ? 4000 : espera);
  },

  async fazer() {
    if (!this.ligado()) return;
    const e = Dados.carregar();
    if (!e.itens.length && !e.fixas.length) return;           // nada para guardar (e não apaga as cópias velhas)
    const texto = this.pacote();
    const dia = this.hoje(), n = e.itens.length;

    // 1) dentro do app: a de hoje substitui a de hoje; ficam os últimos dias
    if (texto.length <= this.LIMITE_APP) {
      const antes = this.lista().filter(c => c.dia === 'antes');
      let l = this.lista().filter(c => c.dia !== dia && c.dia !== 'antes');
      l.unshift({ dia, em: new Date().toISOString(), n, dados: texto });
      l = l.slice(0, this.DIAS_NO_APP).concat(antes);
      for (;;) {
        try { localStorage.setItem(this.CHAVE, JSON.stringify(l)); break; }
        catch (erro) { if (l.length <= 1) break; l.pop(); }    // sem espaço: fica com menos cópias
      }
    }
    this.gravarEstado({ ultima: new Date().toISOString(), n });

    // 2) Android: arquivo na pasta Documentos/Prumo
    if (typeof Avisos !== 'undefined' && Avisos.nativo) await this.gravarArquivo(texto, dia);
  },

  fs() { return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem; },

  async gravarArquivo(texto, dia) {
    const FS = this.fs();
    if (!FS) return;
    try {
      await FS.writeFile({ path: this.PASTA + '/prumo-backup-automatico-' + dia + '.json', data: texto,
                           directory: 'DOCUMENTS', encoding: 'utf8', recursive: true });
      this.gravarEstado({ arquivo: new Date().toISOString(), erroArquivo: null });
      // Guarda só os últimos arquivos
      const r = await FS.readdir({ path: this.PASTA, directory: 'DOCUMENTS' });
      const nomes = (r.files || []).map(f => typeof f === 'string' ? f : f.name)
        .filter(n => /^prumo-backup-automatico-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().reverse();
      for (const velho of nomes.slice(this.ARQUIVOS)) {
        await FS.deleteFile({ path: this.PASTA + '/' + velho, directory: 'DOCUMENTS' }).catch(() => {});
      }
    } catch (erro) {
      this.gravarEstado({ erroArquivo: String((erro && erro.message) || erro).slice(0, 160) });
    }
  },

  /* Restaurar uma cópia de dentro do app. */
  restaurar(dia) {
    const c = this.lista().find(x => x.dia === dia);
    if (!c) return null;
    // Antes de voltar, guarda o que está agora (senão a cópia de hoje seria trocada pela restaurada).
    const l = this.lista().filter(x => x.dia !== 'antes');
    l.unshift({ dia: 'antes', rotulo: 'Antes de voltar a cópia', em: new Date().toISOString(), n: Dados.itens().length, dados: this.pacote() });
    try { localStorage.setItem(this.CHAVE, JSON.stringify(l.slice(0, this.DIAS_NO_APP + 1))); } catch (e) {}
    return Dados.importar(c.dados, 'substituir');
  },

  apagarCopias() {
    try { localStorage.removeItem(this.CHAVE); localStorage.removeItem(this.CHAVE_ESTADO); } catch (e) {}
  },

  /* ---- a parte dos Ajustes (página "Backup e seus dados") ---- */
  quando(iso) {
    if (!iso) return '';
    const d = new Date(iso), z = n => String(n).padStart(2, '0');
    const dia = d.toDateString() === new Date().toDateString() ? 'hoje'
      : z(d.getDate()) + '/' + z(d.getMonth() + 1);
    return dia + ' às ' + z(d.getHours()) + ':' + z(d.getMinutes());
  },
  rotuloDia(dia) {
    if (dia === 'antes') return 'Antes de voltar a cópia';
    const [a, m, d] = dia.split('-');
    const ontem = new Date(); ontem.setDate(ontem.getDate() - 1);
    const z = n => String(n).padStart(2, '0');
    if (dia === this.hoje()) return 'Hoje';
    if (dia === ontem.getFullYear() + '-' + z(ontem.getMonth() + 1) + '-' + z(ontem.getDate())) return 'Ontem';
    return d + '/' + m + '/' + a;
  },

  ajustesHTML() {
    const ligado = this.ligado(), st = this.estado(), lista = this.lista();
    const nativo = typeof Avisos !== 'undefined' && Avisos.nativo;
    const sub = !ligado ? 'Desligado'
      : st.ultima ? 'Última cópia: ' + this.quando(st.ultima) : 'A primeira sai quando você anotar algo';
    let rodape = 'Uma cópia por dia, sozinho, sempre que algo muda. ';
    rodape += nativo
      ? (st.erroArquivo ? '<span class="aj-alerta">Não consegui gravar na pasta Documentos/Prumo: ' + esc(st.erroArquivo) + '</span> As cópias dentro do app continuam.'
                        : 'Fica dentro do app e também na pasta <strong>Documentos/Prumo</strong> do celular (os últimos ' + this.ARQUIVOS + ' dias), que continua lá mesmo se o app for apagado.')
      : 'Fica guardada dentro do Prumo (os últimos ' + this.DIAS_NO_APP + ' dias).';
    let h = grupoAj('Cópia automática', [
      linhaAj({ acao: 'copias-ligar', icone: 'backup', cor: 'verde', titulo: 'Fazer cópia automática', sub, chave: ligado })
    ], rodape);
    if (lista.length) {
      h += grupoAj('Voltar para uma cópia', lista.map(c =>
        `<div class="aj-linha"><span class="aj-texto"><span class="aj-titulo">${this.rotuloDia(c.dia)}</span>
           <span class="desc aj-sub">${c.n} registro${c.n === 1 ? '' : 's'} · ${this.quando(c.em)}</span></span>
           <button type="button" class="mini" data-acao="copia-restaurar" data-dia="${c.dia}">Voltar</button></div>`),
        'Troca o que está no Prumo agora pelo que havia naquele dia. Serve para desfazer um "Apagar tudo" ou um engano.');
    }
    return h;
  },

  acao(acao, alvo) {
    if (acao === 'copias-ligar') { this.ligar(!this.ligado()); refazerAjustes(); return true; }
    if (acao === 'copia-restaurar') {
      const c = this.lista().find(x => x.dia === alvo.dataset.dia);
      if (!c) return true;
      if (!confirm('Voltar para a cópia de ' + this.rotuloDia(c.dia).toLowerCase() + ' (' + c.n + ' registros)?\n\nO que está no Prumo agora será trocado por ela.')) return true;
      try {
        const n = this.restaurar(c.dia);
        render(); refazerAjustes();
        alert('Pronto: ' + n + ' registro(s) de volta.');
      } catch (erro) { alert(erro.message); }
      return true;
    }
    if (acao === 'copias-apagar') {
      if (!confirm('Apagar as cópias automáticas guardadas dentro do app?\n\nOs seus registros não são apagados.')) return true;
      this.apagarCopias(); refazerAjustes();
      return true;
    }
    return false;
  }
};
