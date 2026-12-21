/* planilha.js — monta a planilha de gastos em Excel (.xlsx) e em PDF,
   no próprio aparelho, sem internet e sem biblioteca de fora (20/12/2026).

   Por que sem biblioteca: o Prumo não tem build nem dependência no navegador
   (dura anos sem manutenção). Um .xlsx é um .zip com alguns XML; um PDF simples
   é texto com coordenadas. Os dois cabem aqui.

   Excel: aba "Resumo" (totais por onde, por categoria, itens em comum, mês a mês)
   e aba "Gastos" (todos os lançamentos, com filtro nas colunas e um total que
   soma só o que estiver filtrado — SUBTOTAL).
   PDF: A4, as mesmas tabelas, cabeçalho repetido a cada página e "Página X de Y". */

const Planilha = {

  /* ---------- zip (sem compressão: "store") ---------- */

  _crc: null,
  crc32(bytes) {
    if (!this._crc) {
      this._crc = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        this._crc[n] = c >>> 0;
      }
    }
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = this._crc[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  },

  utf8(s) { return new TextEncoder().encode(s); },

  /* arquivos = [{ nome, dados: Uint8Array }] → Uint8Array do .zip */
  zip(arquivos) {
    const partes = [], central = [];
    let pos = 0;
    const u16 = n => [n & 0xff, (n >>> 8) & 0xff];
    const u32 = n => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];
    // Data fixa de 2026 no formato do DOS (o Excel não liga para ela).
    const hora = 0, dia = ((2026 - 1980) << 9) | (1 << 5) | 1;
    for (const a of arquivos) {
      const nome = this.utf8(a.nome), crc = this.crc32(a.dados), tam = a.dados.length;
      const cab = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(hora), u16(dia),
                            u32(crc), u32(tam), u32(tam), u16(nome.length), u16(0));
      partes.push(new Uint8Array(cab), nome, a.dados);
      central.push(new Uint8Array([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(hora), u16(dia),
        u32(crc), u32(tam), u32(tam), u16(nome.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(pos))), nome);
      pos += cab.length + nome.length + tam;
    }
    const tamCentral = central.reduce((t, p) => t + p.length, 0);
    const fim = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(arquivos.length), u16(arquivos.length),
                                         u32(tamCentral), u32(pos), u16(0)));
    return this.juntar(partes.concat(central, [fim]));
  },

  juntar(partes) {
    const total = partes.reduce((t, p) => t + p.length, 0), saida = new Uint8Array(total);
    let o = 0;
    for (const p of partes) { saida.set(p, o); o += p.length; }
    return saida;
  },

  /* ---------- Excel (.xlsx) ---------- */

  xml(s) {
    return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },

  coluna(n) { let s = ''; n++; while (n) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; },

  /* Dias desde 30/12/1899: é assim que o Excel guarda data. */
  serialData(iso) {
    const [a, m, d] = iso.split('-').map(Number);
    return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000);
  },

  // Estilos (índices do cellXfs em estilos()).
  E: { normal: 0, cabeca: 1, data: 2, moeda: 3, titulo: 4, negrito: 5, moedaNegrito: 6, porcento: 7, secao: 8, cinza: 9, totalRotulo: 10 },

  estilos() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;R$&quot;\\ #,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts>
<fonts count="5">
<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="16"/><color rgb="FF5B21B6"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font>
<font><sz val="10"/><color rgb="FF6B7280"/><name val="Calibri"/><family val="2"/></font>
</fonts>
<fills count="4">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF6D28D9"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF3E8FF"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>
<border><left/><right/><top style="thin"><color rgb="FF9CA3AF"/></top><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="11">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="164" fontId="3" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
<xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="3" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
  },

  /* linhas = [[célula, …], …]; célula = null | { t: texto } | { n: número } | { f: fórmula, n: valor } com s = estilo */
  folha(linhas, op) {
    const cel = (c, r, k) => {
      if (c === null || c === undefined) return '';
      const ref = this.coluna(k) + (r + 1), s = c.s ? ` s="${c.s}"` : '';
      if (c.f) return `<c r="${ref}"${s}><f>${this.xml(c.f)}</f><v>${c.n}</v></c>`;
      if (typeof c.n === 'number') return `<c r="${ref}"${s}><v>${c.n}</v></c>`;
      return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${this.xml(c.t)}</t></is></c>`;
    };
    const vista = op.congelar ? `<sheetViews><sheetView workbookViewId="0"${op.ativa ? ' tabSelected="1"' : ''}><pane ySplit="${op.congelar}" topLeftCell="A${op.congelar + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${op.congelar + 1}" sqref="A${op.congelar + 1}"/></sheetView></sheetViews>`
                              : `<sheetViews><sheetView workbookViewId="0"${op.ativa ? ' tabSelected="1"' : ''}/></sheetViews>`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
${vista}<sheetFormatPr defaultRowHeight="15"/>
<cols>${op.larguras.map((w, k) => `<col min="${k + 1}" max="${k + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>
<sheetData>${linhas.map((l, r) => `<row r="${r + 1}">${(l || []).map((c, k) => cel(c, r, k)).join('')}</row>`).join('')}</sheetData>
${op.filtro ? `<autoFilter ref="${op.filtro}"/>` : ''}
<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
  },

  brData(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4); },
  brAgora(d) {
    const p = n => String(n).padStart(2, '0');
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' às ' + p(d.getHours()) + ':' + p(d.getMinutes());
  },
  detalhe(i) {
    return [i.parcela ? 'parcela ' + i.parcela : '', i.fixaId ? 'conta fixa' : ''].filter(Boolean).join(' · ');
  },

  xlsx(rel) {
    const E = this.E, T = (t, s) => ({ t, s }), N = (n, s) => ({ n, s });

    // Aba "Resumo"
    const r = [];
    r.push([T('Relatório de gastos — Prumo', E.titulo)]);
    r.push([T('Período', E.negrito), T(rel.rotulo.charAt(0).toUpperCase() + rel.rotulo.slice(1))]);
    r.push([T('Gerado em', E.negrito), T(this.brAgora(rel.geradoEm))]);
    r.push([T('Total gasto', E.negrito), N(rel.total, E.moedaNegrito)]);
    r.push([T('Lançamentos', E.negrito), N(rel.n)]);
    if (rel.filtrado) {
      r.push([T('Filtro na tela', E.negrito), T(rel.filtrado.rotulo + ' — ' + rel.filtrado.n + ' gasto(s)'), N(rel.filtrado.total, E.moedaNegrito)]);
    }
    const bloco = (titulo, nomeColuna, grupos) => {
      if (!grupos.length) return;
      r.push([]);
      r.push([T(titulo, E.secao), T('', E.secao), T('', E.secao), T('', E.secao)]);
      r.push([T(nomeColuna, E.cabeca), T('Lançamentos', E.cabeca), T('Total', E.cabeca), T('% do total', E.cabeca)]);
      grupos.forEach(g => r.push([T(g.nome), N(g.n), N(g.total, E.moeda), N(rel.total ? Math.round(g.total / rel.total * 10000) / 10000 : 0, E.porcento)]));
    };
    bloco('Por onde', 'Onde', rel.porOnde);
    bloco('Por categoria', 'Categoria', rel.porCategoria);
    bloco('Itens em comum (lançados mais de uma vez)', 'Item', rel.comuns);
    if (rel.porMes.length > 1) bloco('Mês a mês', 'Mês', rel.porMes.map(m => Object.assign({}, m, { nome: m.nome.charAt(0).toUpperCase() + m.nome.slice(1) })));
    r.push([]);
    r.push([T('Na aba "Gastos" estão todos os lançamentos. Use as setinhas do cabeçalho para filtrar: o total no fim soma só o que estiver aparecendo.', E.cinza)]);

    // Aba "Gastos"
    const g = [[T('Data', E.cabeca), T('Descrição', E.cabeca), T('Onde', E.cabeca), T('Categoria', E.cabeca), T('Valor', E.cabeca), T('Detalhe', E.cabeca)]];
    rel.lista.forEach(i => g.push([N(this.serialData(i.data), E.data), T(i.titulo), T(i.onde || ''), T(i.categoria || 'Outros'),
                                    N(i.valor, E.moeda), T(this.detalhe(i))]));
    const ult = rel.lista.length + 1;
    g.push([T('Total', E.totalRotulo), T('', E.totalRotulo), T('', E.totalRotulo), T('', E.totalRotulo),
            { f: `SUBTOTAL(9,E2:E${ult})`, n: rel.total, s: E.moedaNegrito }, T('', E.totalRotulo)]);

    const resumo = this.folha(r, { larguras: [34, 30, 16, 12], ativa: true });
    const gastos = this.folha(g, { larguras: [12, 34, 18, 16, 14, 20], congelar: 1, filtro: `A1:F${ult}` });

    const arquivos = {
      '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`,
      '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`,
      'docProps/core.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>${this.xml('Gastos — ' + rel.rotulo)}</dc:title><dc:creator>Prumo</dc:creator>
<dcterms:created xsi:type="dcterms:W3CDTF">${rel.geradoEm.toISOString().slice(0, 19)}Z</dcterms:created>
</cp:coreProperties>`,
      'docProps/app.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Prumo</Application></Properties>`,
      'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<bookViews><workbookView activeTab="0"/></bookViews>
<sheets><sheet name="Resumo" sheetId="1" r:id="rId1"/><sheet name="Gastos" sheetId="2" r:id="rId2"/></sheets>
<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">Gastos!$A$1:$F$${ult}</definedName></definedNames>
</workbook>`,
      'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
      'xl/styles.xml': this.estilos(),
      'xl/worksheets/sheet1.xml': resumo,
      'xl/worksheets/sheet2.xml': gastos
    };
    return this.zip(Object.entries(arquivos).map(([nome, texto]) => ({ nome, dados: this.utf8(texto) })));
  },

  /* ---------- PDF ---------- */

  // Larguras da Helvetica (1/1000 da fonte), do espaço (32) ao til (126). Acentuadas usam a letra base.
  LARG: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,
         278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,
         611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,
         556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584],
  // Caracteres fora do ASCII que o PDF aceita (WinAnsi) e o código de cada um.
  WIN: { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 },

  /* Texto → bytes do PDF (WinAnsi). Emoji e o que não existe na fonte somem. */
  win(s) {
    let o = '';
    for (const ch of String(s == null ? '' : s).normalize('NFC')) {
      const c = ch.codePointAt(0);
      if (c >= 32 && c < 127) o += ch;
      else if (c >= 160 && c <= 255) o += ch;
      else if (c >= 128 && c < 160) o += ch;               // já é código WinAnsi (o "…" de caber())
      else if (this.WIN[ch]) o += String.fromCharCode(this.WIN[ch]);
      else if (c === 9 || c === 10) o += ' ';
    }
    return o.replace(/\s+/g, ' ');
  },

  largura(texto, tam, negrito) {
    let w = 0;
    for (const ch of texto) {
      let c = ch.charCodeAt(0);
      if (c >= 160) { const base = semAcento(ch); c = base.charCodeAt(0); if (base === ch) c = 0; }
      if (c >= 192 && c <= 255) c = 0;
      w += (c >= 32 && c <= 126) ? this.LARG[c - 32] : (c === 0x85 ? 1000 : c === 0x97 ? 1000 : 556);
    }
    return w * tam / 1000 * (negrito ? 1.07 : 1);
  },

  /* Corta com "…" para caber na largura. */
  caber(texto, max, tam, negrito) {
    texto = this.win(texto);
    if (this.largura(texto, tam, negrito) <= max) return texto;
    const r = '\u0085';
    while (texto.length && this.largura(texto + r, tam, negrito) > max) texto = texto.slice(0, -1);
    return texto.replace(/\s+$/, '') + r;
  },

  pdfTexto(s) {
    let o = '';
    for (const ch of s) {
      const c = ch.charCodeAt(0);
      if (ch === '(' || ch === ')' || ch === '\\') o += '\\' + ch;
      else if (c > 126) o += '\\' + c.toString(8).padStart(3, '0');
      else o += ch;
    }
    return '(' + o + ')';
  },

  pdf(rel) {
    const L = 595.28, A = 841.89, M = 42, LARGURA = L - 2 * M, RODAPE = 50;
    const paginas = [];
    let pag = null, y = 0;
    const cor = (r, g, b) => (r / 255).toFixed(3) + ' ' + (g / 255).toFixed(3) + ' ' + (b / 255).toFixed(3);
    const ROXO = cor(91, 33, 182), CINZA = cor(107, 114, 128), ESCURO = cor(17, 24, 39), FUNDO = cor(243, 232, 255), ZEBRA = cor(248, 248, 251);
    const texto = (x, yy, t, tam, negrito, c) => {
      pag.push(`BT /${negrito ? 'F2' : 'F1'} ${tam} Tf ${c || ESCURO} rg ${x.toFixed(2)} ${yy.toFixed(2)} Td ${this.pdfTexto(this.win(t))} Tj ET`);
    };
    const direita = (xFim, yy, t, tam, negrito, c) => texto(xFim - this.largura(this.win(t), tam, negrito), yy, t, tam, negrito, c);
    const caixa = (x, yy, w, h, c) => pag.push(`${c} rg ${x.toFixed(2)} ${yy.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
    const linha = (x1, yy, x2, c, esp) => pag.push(`${c} RG ${esp || 0.6} w ${x1.toFixed(2)} ${yy.toFixed(2)} m ${x2.toFixed(2)} ${yy.toFixed(2)} l S`);
    const novaPagina = () => {
      pag = []; paginas.push(pag); y = A - M;
      if (paginas.length > 1) {
        texto(M, y - 8, 'Prumo — Relatório de gastos · ' + rel.rotulo, 8.5, false, CINZA);
        linha(M, y - 14, L - M, cor(229, 231, 235));
        y -= 30;
      }
    };
    const precisa = h => { if (y - h < RODAPE) novaPagina(); };
    const moeda = n => (n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');
    const pct = n => (rel.total ? (n / rel.total * 100) : 0).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';

    /* Tabela: cols = [{ t: título, w: largura, dir: alinhado à direita }], linhas = [[texto…]] */
    const tabela = (titulo, cols, linhas, totalLinha) => {
      const ALT = 17, TAM = 9.5;
      const cabecalho = () => {
        caixa(M, y - ALT, LARGURA, ALT, ROXO);
        let x = M;
        cols.forEach(c => {
          if (c.dir) direita(x + c.w - 6, y - 12, c.t, TAM, true, '1 1 1'); else texto(x + 6, y - 12, c.t, TAM, true, '1 1 1');
          x += c.w;
        });
        y -= ALT;
      };
      precisa(28 + ALT * 2);
      if (titulo) { texto(M, y - 14, titulo, 12.5, true, ROXO); y -= 22; }
      cabecalho();
      linhas.forEach((l, n) => {
        if (y - ALT < RODAPE) { novaPagina(); cabecalho(); }
        if (n % 2) caixa(M, y - ALT, LARGURA, ALT, ZEBRA);
        let x = M;
        l.forEach((v, k) => {
          const c = cols[k], t = this.caber(v, c.w - 12, TAM, false);
          if (c.dir) direita(x + c.w - 6, y - 12, t, TAM, false); else texto(x + 6, y - 12, t, TAM, false);
          x += c.w;
        });
        y -= ALT;
      });
      if (totalLinha) {
        if (y - ALT < RODAPE) { novaPagina(); cabecalho(); }
        linha(M, y, L - M, ESCURO, 0.8);
        let x = M;
        totalLinha.forEach((v, k) => {
          const c = cols[k];
          if (v) { if (c.dir) direita(x + c.w - 6, y - 12, v, TAM, true); else texto(x + 6, y - 12, v, TAM, true); }
          x += c.w;
        });
        y -= ALT;
      }
      y -= 16;
    };

    // Capa
    novaPagina();
    texto(M, y - 20, 'Relatório de gastos', 22, true, ROXO);
    y -= 38;
    texto(M, y - 10, 'Período: ' + rel.rotulo + '   ·   gerado em ' + this.brAgora(rel.geradoEm) + ' pelo Prumo', 9.5, false, CINZA);
    y -= 28;
    const cartao = (x, w, rotulo, valor) => {
      caixa(x, y - 48, w, 48, FUNDO);
      texto(x + 12, y - 17, rotulo, 9, false, CINZA);
      texto(x + 12, y - 37, valor, 15, true, ESCURO);
    };
    const larg3 = (LARGURA - 16) / 3;
    cartao(M, larg3, 'Total gasto', moeda(rel.total));
    cartao(M + larg3 + 8, larg3, 'Lançamentos', String(rel.n));
    cartao(M + 2 * (larg3 + 8), larg3, 'Média por lançamento', moeda(rel.n ? rel.total / rel.n : 0));
    y -= 64;
    if (rel.filtrado) {
      caixa(M, y - 26, LARGURA, 26, cor(255, 247, 237));
      texto(M + 10, y - 17, 'Filtro na tela: ' + rel.filtrado.rotulo + ' — ' + rel.filtrado.n + ' gasto(s), ' + moeda(rel.filtrado.total) + ' (' + pct(rel.filtrado.total) + ')', 10, true, cor(154, 52, 18));
      y -= 40;
    }

    const grupos = (titulo, nome, lista) => {
      if (!lista.length) return;
      tabela(titulo, [{ t: nome, w: LARGURA - 250 }, { t: 'Lançamentos', w: 80, dir: true }, { t: 'Total', w: 100, dir: true }, { t: '%', w: 70, dir: true }],
        lista.map(g => [g.nome, String(g.n), moeda(g.total), pct(g.total)]));
    };
    grupos('Por onde', 'Onde', rel.porOnde);
    grupos('Por categoria', 'Categoria', rel.porCategoria);
    grupos('Itens em comum (lançados mais de uma vez)', 'Item', rel.comuns);
    if (rel.porMes.length > 1) grupos('Mês a mês', 'Mês', rel.porMes.map(m => Object.assign({}, m, { nome: m.nome.charAt(0).toUpperCase() + m.nome.slice(1) })));

    if (rel.filtrado && rel.filtrado.n) {
      tabela('Gastos do filtro: ' + rel.filtrado.rotulo,
        [{ t: 'Data', w: 66 }, { t: 'Descrição', w: 170 }, { t: 'Onde', w: 100 }, { t: 'Categoria', w: 85 }, { t: 'Valor', w: LARGURA - 421, dir: true }],
        rel.filtrado.lista.map(i => [this.brData(i.data), i.titulo + (this.detalhe(i) ? ' (' + this.detalhe(i) + ')' : ''), i.onde || '—', i.categoria || 'Outros', moeda(i.valor)]),
        ['', 'Total do filtro', '', '', moeda(rel.filtrado.total)]);
    }

    tabela('Todos os gastos (' + rel.n + ')',
      [{ t: 'Data', w: 66 }, { t: 'Descrição', w: 170 }, { t: 'Onde', w: 100 }, { t: 'Categoria', w: 85 }, { t: 'Valor', w: LARGURA - 421, dir: true }],
      rel.lista.map(i => [this.brData(i.data), i.titulo + (this.detalhe(i) ? ' (' + this.detalhe(i) + ')' : ''), i.onde || '—', i.categoria || 'Outros', moeda(i.valor)]),
      ['', 'Total', '', '', moeda(rel.total)]);

    // Rodapé com "Página X de Y"
    paginas.forEach((p, n) => {
      pag = p;
      direita(L - M, 26, 'Página ' + (n + 1) + ' de ' + paginas.length, 8.5, false, CINZA);
      texto(M, 26, 'Prumo · seus dados ficam só no seu aparelho', 8.5, false, CINZA);
    });

    // Monta o arquivo: cada caractere do texto é um byte (WinAnsi).
    const objs = [];
    const obj = s => { objs.push(s); return objs.length; };
    const fontes = obj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const fontesB = obj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const idPaginas = objs.length + 1 + paginas.length * 2;   // o /Pages vem depois das páginas
    const kids = [];
    paginas.forEach(p => {
      const conteudo = p.join('\n');
      const c = obj(`<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`);
      kids.push(obj(`<< /Type /Page /Parent ${idPaginas} 0 R /MediaBox [0 0 ${L} ${A}] /Resources << /Font << /F1 ${fontes} 0 R /F2 ${fontesB} 0 R >> >> /Contents ${c} 0 R >>`));
    });
    obj(`<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`);
    const catalogo = obj(`<< /Type /Catalog /Pages ${idPaginas} 0 R >>`);
    const info = obj(`<< /Title ${this.pdfTexto(this.win('Gastos — ' + rel.rotulo))} /Producer (Prumo) /Creator (Prumo) >>`);
    let saida = '%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n';
    const pos = [];
    objs.forEach((s, k) => { pos.push(saida.length); saida += (k + 1) + ' 0 obj\n' + s + '\nendobj\n'; });
    const xref = saida.length;
    saida += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('');
    saida += `trailer\n<< /Size ${objs.length + 1} /Root ${catalogo} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const bytes = new Uint8Array(saida.length);
    for (let i = 0; i < saida.length; i++) bytes[i] = saida.charCodeAt(i) & 0xff;
    return bytes;
  },

  /* ---------- entregar o arquivo ---------- */

  base64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  },

  /* App Android: grava no próprio app e abre o "compartilhar" (Drive, WhatsApp, Arquivos, e-mail…).
     Site/iPhone: menu de compartilhar se houver (iPhone: "Salvar em Arquivos"); senão, baixa. */
  async entregar(bytes, nome, tipo, titulo) {
    if (typeof Avisos !== 'undefined' && Avisos.nativo && window.Capacitor && window.Capacitor.Plugins.Filesystem) {
      const { Filesystem, Share } = window.Capacitor.Plugins;
      const r = await Filesystem.writeFile({ path: nome, data: this.base64(bytes), directory: 'CACHE' });
      await Share.share({ title: titulo, files: [r.uri], dialogTitle: 'Salvar ou enviar a planilha…' });
      return 'compartilhado';
    }
    const blob = new Blob([bytes], { type: tipo });
    const arquivo = typeof File !== 'undefined' ? new File([blob], nome, { type: tipo }) : null;
    if (arquivo && navigator.canShare && navigator.canShare({ files: [arquivo] })) {
      await navigator.share({ files: [arquivo], title: titulo });
      return 'compartilhado';
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return 'baixado';
  }
};
