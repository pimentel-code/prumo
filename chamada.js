/* chamada.js — "Ei Prumo" (1.40): chamar o Prumo pela voz, sem tocar no celular.

   Só no app Android. A parte nativa (OuvidoService + Ouvido + Chamada) fica ouvindo o
   microfone; ao reconhecer "Ei Prumo", abre a tela de escuta, a pessoa fala ("uber 25",
   "dentista amanhã às 3") e o texto chega aqui como se tivesse sido digitado
   (app.js → tratarPedido 'texto'), para conferir e guardar.

   Este arquivo é a página "Chamar pela voz" dos Ajustes: ligar/desligar, ajustar à voz
   da pessoa, sensibilidade, quando não ouvir e o que ele ouviu hoje. */

const ChamadaVoz = {
  estado: null,                  // o que a parte nativa disse por último (ouvidoEstado)
  ajuste: null,                  // { passo, chances: [], msg } enquanto ajusta à voz
  PASSOS: [
    { tipo: 'exemplo', frase: 'Ei Prumo' },
    { tipo: 'exemplo', frase: 'Ei Prumo' },
    { tipo: 'exemplo', frase: 'Ei Prumo' },
    { tipo: 'parecida', frase: 'Ei, pronto' },
    { tipo: 'parecida', frase: 'E o primo' }
  ],
  SENSIBILIDADES: [
    { valor: 0.2, nome: 'Atende menos à toa', sub: 'Pode precisar repetir o “Ei Prumo”' },
    { valor: 0.5, nome: 'Equilibrado', sub: 'O recomendado' },
    { valor: 0.8, nome: 'Atende mais fácil', sub: 'Pode abrir sozinho com conversa parecida' }
  ],
  SILENCIOS: [
    { de: '', ate: '', nome: 'Ouvir o dia todo' },
    { de: '22:00', ate: '07:00', nome: 'Das 22h às 7h' },
    { de: '23:00', ate: '06:00', nome: 'Das 23h às 6h' },
    { de: '00:00', ate: '06:00', nome: 'Da meia-noite às 6h' }
  ],

  plugin() { return typeof Avisos !== 'undefined' && Avisos.nativo ? Avisos.nativoPrumo() : null; },
  disponivel() { const p = this.plugin(); return !!(p && p.ouvidoEstado); },

  /* Pergunta à parte nativa como está; redesenha a página se ela estiver aberta. */
  async atualizar() {
    const p = this.plugin();
    if (!p || !p.ouvidoEstado) return null;
    try { this.estado = await p.ouvidoEstado(); } catch (e) { return null; }
    const aberta = document.querySelector('#painel .tela-ajustes');
    if (aberta && /^chamar/.test(aberta.dataset.sub || '')) refazerAjustes();
    return this.estado;
  },

  rotulo() {
    const e = this.estado;
    if (!e) return '';
    if (!e.ligado) return 'Desligado';
    return { ouvindo: 'Ouvindo', pausado: 'Pausado', bateria: 'Bateria baixa', silencio: 'Silêncio',
             ligacao: 'Em ligação', emprestado: 'Ouvindo', 'sem-microfone': 'Sem microfone' }[e.situacao] ||
           (e.rodando ? 'Ouvindo' : 'Abra o Prumo');
  },

  /* A frase da situação, em palavras comuns. */
  situacaoTexto() {
    const e = this.estado;
    if (!e.ligado) return 'Desligado: o microfone não está sendo usado.';
    if (!e.rodando) return 'Ligado, esperando você abrir o Prumo (depois de reiniciar o celular, o Android só deixa voltar a ouvir assim).';
    return {
      ouvindo: 'Ouvindo agora. Diga “Ei Prumo” e, depois do bipe, o que quer anotar.',
      emprestado: 'Ouvindo agora.',
      pausado: 'Pausado por 1 hora (pela notificação).',
      bateria: 'Pausado: bateria abaixo de ' + e.bateriaMin + '% e fora da tomada.',
      silencio: 'Pausado: horário de silêncio.',
      ligacao: 'Pausado durante a ligação.',
      'sem-microfone': 'O Android não entregou o microfone. Feche o app que estiver gravando ou reinicie o celular.'
    }[e.situacao] || 'Ligado.';
  },

  sensibilidadeAtual() {
    const v = this.estado ? this.estado.sensibilidade : 0.5;
    return this.SENSIBILIDADES.reduce((a, b) => Math.abs(b.valor - v) < Math.abs(a.valor - v) ? b : a);
  },

  /* Soma dos últimos 7 dias e o de hoje: { hoje: {...}, semana: {...} } */
  numeros() {
    const est = (this.estado && this.estado.estatistica) || {};
    const d = new Date();
    const hoje = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const zero = () => ({ disparo: 0, engano: 0, semFala: 0, fala: 0, minutos: 0, cobertura: 0, recusado: 0 });
    const semana = zero(), h = Object.assign(zero(), est[hoje] || {});
    Object.keys(est).forEach(dia => Object.keys(semana).forEach(k => { semana[k] += Number(est[dia][k]) || 0; }));
    return { hoje: h, semana };
  },

  horas(min) {
    if (min < 60) return min + ' min';
    const h = Math.floor(min / 60), m = min % 60;
    return h + ' h' + (m ? ' ' + m + ' min' : '');
  },

  /* ---- páginas dos Ajustes ---- */
  ajustesHTML(sub) {
    if (sub === 'chamar-ajuste') return this.ajusteHTML();
    const e = this.estado;
    if (!e) { this.atualizar(); return introAj('Carregando…'); }
    if (!e.existe) return introAj('Esta versão do Prumo veio sem o ouvido. Atualize o app.');
    const n = this.numeros(), sens = this.sensibilidadeAtual();
    const sil = this.SILENCIOS.find(s => s.de === e.silencioDe && s.ate === e.silencioAte) ||
                { nome: 'Das ' + e.silencioDe + ' às ' + e.silencioAte };
    let h = introAj('Diga <strong>“Ei Prumo”</strong> com a tela apagada ou em outro app: o Prumo bipa, abre a escuta e você fala o que quer anotar. ' +
                    'Funciona sem internet. O som não é gravado nem sai do celular.');
    h += grupoAj('', [
      linhaAj({ acao: 'chamar-ligar', icone: 'microfone', cor: 'verde', titulo: 'Ouvir “Ei Prumo”',
                sub: this.situacaoTexto(), chave: !!e.ligado }),
      e.ligado && !e.sobrepor && linhaAj({ acao: 'sobrepor', icone: 'sobrepor', cor: 'amarelo', titulo: 'Deixar a escuta abrir por cima',
                sub: '<span class="aj-alerta">Sem isso, a escuta chega como notificação</span>' }),
      e.ligado && !e.microfone && linhaAj({ acao: 'chamar-ligar-de-novo', icone: 'alerta', cor: 'vermelho', titulo: 'Liberar o microfone',
                sub: '<span class="aj-alerta">O Android está bloqueando o microfone do Prumo</span>' })
    ], e.ligado ? 'Enquanto estiver ligado, o Android mostra uma notificação fixa e o símbolo do microfone. Pela notificação dá para pausar 1 hora.' : '');
    h += grupoAj('Sua voz', [
      linhaAj({ acao: 'ajustes-sub', dados: ' data-sub="chamar-ajuste"', icone: 'palavra', cor: 'roxo', titulo: 'Ajustar à sua voz',
                sub: 'Você fala “Ei Prumo” 3 vezes e 2 frases parecidas (1 minuto)',
                valor: e.exemplos >= 3 ? 'Feito' : 'Não feito' }),
      linhaAj({ acao: 'ajustes-sub', dados: ' data-sub="chamar-sensibilidade"', icone: 'esfera', cor: 'rosa', titulo: 'Sensibilidade',
                valor: sens.nome })
    ], 'Funciona sem o ajuste. Com ele, o Prumo passa a reconhecer melhor o seu jeito de falar e a ignorar as frases parecidas.');
    h += grupoAj('Quando não ouvir', [
      linhaAj({ acao: 'ajustes-sub', dados: ' data-sub="chamar-silencio"', icone: 'domingo', cor: 'azul', titulo: 'Horário de silêncio', valor: sil.nome }),
      linhaAj({ acao: 'chamar-bateria', icone: 'alerta', cor: 'laranja', titulo: 'Pausar com bateria baixa',
                sub: 'Abaixo de 15%, fora da tomada', chave: e.bateriaMin > 0 }),
      linhaAj({ acao: 'chamar-som', icone: 'sino', cor: 'ciano', titulo: 'Bipe ao ouvir', sub: 'Além de vibrar', chave: !!e.som })
    ], 'Em ligações ele também pausa sozinho.');
    const cob = n.hoje.minutos ? Math.round(100 * n.hoje.cobertura / n.hoje.minutos) : null;
    h += grupoAj('O que ele ouviu', [
      linhaAj({ acao: 'chamar-nada', icone: 'testar', cor: 'verde', titulo: 'Chamadas atendidas', seta: false,
                valor: 'hoje ' + n.hoje.disparo + ' · 7 dias ' + n.semana.disparo }),
      linhaAj({ acao: 'chamar-nada', icone: 'alerta', cor: 'laranja', titulo: '“Não chamei”', sub: 'Abriu sem você chamar', seta: false,
                valor: 'hoje ' + n.hoje.engano + ' · 7 dias ' + n.semana.engano }),
      linhaAj({ acao: 'chamar-nada', icone: 'info', cor: 'cinza', titulo: 'Abriu e ninguém falou', seta: false,
                valor: 'hoje ' + n.hoje.semFala + ' · 7 dias ' + n.semana.semFala }),
      linhaAj({ acao: 'chamar-nada', icone: 'alarme', cor: 'azul', titulo: 'Tempo ouvindo hoje', seta: false,
                sub: cob === null ? '' : (cob >= 95 ? 'Ouviu o tempo todo, inclusive com a tela apagada' :
                     'O Android cortou o som em ' + (100 - cob) + '% do tempo (economia de bateria)'),
                valor: this.horas(n.hoje.minutos) })
    ], 'Só números: nada do que foi dito fica guardado.');
    h += grupoAj('', [
      e.enganos > 0 && linhaAj({ acao: 'chamar-esquecer', icone: 'repetir', cor: 'cinza', titulo: 'Esquecer os “Não chamei”',
                sub: 'Ele aprendeu ' + e.enganos + ' som' + (e.enganos === 1 ? '' : 's') + ' que não é chamada', seta: false }),
      linhaAj({ acao: 'chamar-apagar', icone: 'lixo', cor: 'vermelho', titulo: 'Apagar o que ele guardou', perigo: true,
                sub: 'O ajuste à sua voz, os “Não chamei” e os números', seta: false })
    ]);
    return h;
  },

  opcoesHTML(lista, marcada, acao) {
    return lista.map((o, i) => `<button type="button" class="aj-linha aj-opcao" data-acao="${acao}" data-i="${i}" role="radio" aria-checked="${o === marcada}">
         <span class="aj-texto"><span class="aj-titulo">${o.nome}</span>${o.sub ? `<span class="desc aj-sub">${o.sub}</span>` : ''}</span>
         <span class="aj-radio${o === marcada ? ' marcado' : ''}" aria-hidden="true"></span></button>`);
  },

  sensibilidadeHTML() {
    return grupoAj('', this.opcoesHTML(this.SENSIBILIDADES, this.sensibilidadeAtual(), 'chamar-sens'),
      'Se ele abrir sozinho, toque em “Não chamei” na tela de escuta: ele aprende aquele som. Se precisar repetir muito o “Ei Prumo”, escolha “Atende mais fácil”.');
  },

  silencioHTML() {
    const e = this.estado || {};
    const atual = this.SILENCIOS.find(s => s.de === e.silencioDe && s.ate === e.silencioAte);
    return grupoAj('', this.opcoesHTML(this.SILENCIOS, atual, 'chamar-silencio'),
      'Nesse horário o microfone fica desligado e a bateria descansa.');
  },

  /* ---- "Ajustar à sua voz", passo a passo ---- */
  ajusteHTML() {
    const a = this.ajuste || (this.ajuste = { passo: 0, chances: [], msg: '' });
    if (a.passo >= this.PASSOS.length) {
      return introAj(a.msg || 'Pronto.') + grupoAj('', [
        linhaAj({ acao: 'ajustes-voltar', icone: 'testar', cor: 'verde', titulo: 'Voltar', seta: false })
      ]);
    }
    const p = this.PASSOS[a.passo];
    const nEx = this.PASSOS.filter(x => x.tipo === 'exemplo').length;
    const titulo = p.tipo === 'exemplo'
      ? `Diga, do seu jeito normal: <strong>“${p.frase}”</strong> <span class="desc">(${a.passo + 1} de ${nEx})</span>`
      : `Agora uma frase que <strong>não</strong> é chamada: <strong>“${p.frase}”</strong> <span class="desc">(${a.passo - nEx + 1} de ${this.PASSOS.length - nEx})</span>`;
    return introAj(titulo) +
      `<div class="chamar-nivel" aria-hidden="true"><span id="chamarNivel"></span></div>` +
      (a.msg ? `<p class="aj-intro">${a.msg}</p>` : '') +
      grupoAj('', [
        linhaAj({ acao: a.gravando ? 'chamar-nada' : 'chamar-gravar', icone: 'microfone', cor: a.gravando ? 'vermelho' : 'verde',
                  titulo: a.gravando ? 'Ouvindo… fale agora' : 'Gravar', sub: a.gravando ? '' : 'Toque e fale logo em seguida (2 segundos e meio)', seta: false }),
        p.tipo === 'parecida' && !a.gravando && linhaAj({ acao: 'chamar-pular', icone: 'repetir', cor: 'cinza', titulo: 'Pular esta frase', seta: false })
      ], 'Fale de onde você costuma usar o celular, sem precisar chegar perto.');
  },

  async gravar() {
    const p = this.plugin(), a = this.ajuste;
    if (!p || !a || a.gravando) return;
    const passo = this.PASSOS[a.passo];
    if (a.passo === 0 && !a.comecou) { try { await p.ouvidoAjusteComecar(); } catch (e) {} a.comecou = true; }
    a.gravando = true; a.msg = '';
    refazerAjustes();
    let escuta = null;
    try {
      escuta = await p.addListener('ouvidoVolume', d => {
        const el = document.getElementById('chamarNivel');
        if (el) el.style.width = Math.round(100 * Math.min(1, (d && d.nivel) || 0)) + '%';
      });
    } catch (e) {}
    let r = null;
    try { r = await p.ouvidoGravar({ tipo: passo.tipo, segundos: 2.5 }); }
    catch (e) { a.msg = (e && e.message) || 'Não consegui gravar.'; }
    if (escuta && escuta.remove) escuta.remove();
    a.gravando = false;
    if (r && r.ok) {
      if (passo.tipo === 'exemplo') {
        a.chances.push(r.chance);
        a.msg = r.chance >= 0.75 ? 'Reconheci. ✓' : 'Reconheci com dúvida, mas guardei: é assim que ele aprende o seu jeito.';
      } else a.msg = 'Guardado. ✓';
      a.passo++;
    } else if (r && r.motivo === 'baixo') a.msg = '<span class="aj-alerta">Não ouvi nada. Fale logo depois de tocar em Gravar.</span>';
    else if (r && r.motivo === 'naoReconheci') a.msg = '<span class="aj-alerta">Não soou como “Ei Prumo”. Tente de novo, falando normalmente.</span>';
    if (a.passo >= this.PASSOS.length) await this.concluir();
    refazerAjustes();
  },

  async concluir() {
    const p = this.plugin(), a = this.ajuste;
    try {
      await p.ouvidoAjusteConcluir();
      a.msg = 'Pronto: o Prumo guardou o seu jeito de dizer “Ei Prumo” e as frases que não são chamada. ' +
              'Se algum dia ele abrir sozinho, toque em “Não chamei”: ele aprende aquele som também.';
    } catch (e) {
      a.msg = 'Não deu para guardar: ' + ((e && e.message) || 'erro') + '. Tente de novo.';
    }
    await this.atualizar();
  },

  /* Ações dos Ajustes. Devolve true se tratou. */
  acao(acao, alvo) {
    const p = this.plugin();
    if (!/^chamar-/.test(acao) || !p) return false;
    const depois = () => this.atualizar().then(() => refazerAjustes());
    if (acao === 'chamar-nada') return true;
    if (acao === 'chamar-ligar' || acao === 'chamar-ligar-de-novo') {
      const ligar = acao === 'chamar-ligar-de-novo' || !(this.estado && this.estado.ligado);
      p.ouvidoLigar({ ligar }).then(() => {
        if (ligar && this.estado && this.estado.exemplos < 3)
          setTimeout(() => alert('Ligado. Dica: em “Ajustar à sua voz” ele aprende o seu jeito de falar (1 minuto).'), 300);
      }).catch(e => alert((e && e.message) || 'Não consegui ligar.')).then(() => setTimeout(depois, 600));
      return true;
    }
    if (acao === 'chamar-sens') {
      p.ouvidoAjustar({ sensibilidade: this.SENSIBILIDADES[+alvo.dataset.i].valor }).then(depois).catch(() => {});
      return true;
    }
    if (acao === 'chamar-silencio') {
      const s = this.SILENCIOS[+alvo.dataset.i];
      p.ouvidoAjustar({ silencioDe: s.de, silencioAte: s.ate }).then(depois).catch(() => {});
      return true;
    }
    if (acao === 'chamar-bateria') {
      p.ouvidoAjustar({ bateriaMin: this.estado && this.estado.bateriaMin > 0 ? 0 : 15 }).then(depois).catch(() => {});
      return true;
    }
    if (acao === 'chamar-som') {
      p.ouvidoAjustar({ som: !(this.estado && this.estado.som) }).then(depois).catch(() => {});
      return true;
    }
    if (acao === 'chamar-gravar') { this.gravar(); return true; }
    if (acao === 'chamar-pular') {
      this.ajuste.passo++; this.ajuste.msg = '';
      if (this.ajuste.passo >= this.PASSOS.length) this.concluir().then(() => refazerAjustes());
      else refazerAjustes();
      return true;
    }
    if (acao === 'chamar-esquecer') {
      if (!confirm('Esquecer os sons marcados com “Não chamei”?')) return true;
      p.ouvidoEsquecerEnganos().then(depois).catch(() => {});
      return true;
    }
    if (acao === 'chamar-apagar') {
      if (!confirm('Apagar o ajuste à sua voz, os “Não chamei” e os números? O “Ei Prumo” continua funcionando do jeito de fábrica.')) return true;
      p.ouvidoApagar().then(depois).catch(() => {});
      return true;
    }
    return false;
  }
};
