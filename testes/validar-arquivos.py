#!/usr/bin/env python3
"""Abre de verdade os arquivos gerados pelo relatorio-prova.js (20/12/2026).
Excel: o zip abre, todo XML é válido e, se o openpyxl existir, ele lê as abas e os valores.
PDF: pdfinfo conta as páginas e pdftotext acha os textos (com acento)."""
import sys, os, zipfile, subprocess, shutil
import xml.etree.ElementTree as ET

pasta = sys.argv[1]
falhas = 0
def prova(nome, ok):
    global falhas
    if not ok: falhas += 1
    print(('ok      ' if ok else 'FALHOU  ') + nome)

for nome in ('teste.xlsx', 'grande.xlsx'):
    caminho = os.path.join(pasta, nome)
    with zipfile.ZipFile(caminho) as z:
        prova(nome + ': zip íntegro', z.testzip() is None)
        partes = z.namelist()
        try:
            for p in partes:
                ET.fromstring(z.read(p))
            prova(nome + ': ' + str(len(partes)) + ' XML válidos', True)
        except ET.ParseError as e:
            prova(nome + ': XML inválido em ' + p + ' — ' + str(e), False)
    try:
        import openpyxl
        wb = openpyxl.load_workbook(caminho)
        g = wb['Gastos']
        prova(nome + ': openpyxl lê as abas Resumo e Gastos', wb.sheetnames == ['Resumo', 'Gastos'])
        prova(nome + ': cabeçalho, filtro nas colunas e congelado', [c.value for c in g[1]] == ['Data', 'Descrição', 'Onde', 'Categoria', 'Valor', 'Detalhe']
              and g.auto_filter.ref and g.freeze_panes == 'A2')
        if nome == 'teste.xlsx':
            import datetime
            prova(nome + ': data é data e valor é número', isinstance(g['A2'].value, datetime.datetime) and g['A2'].value.date() == datetime.date(2026, 11, 20) and g['E2'].value == 200)
            prova(nome + ': texto com <b> e acento chegou inteiro', g['B2'].value == 'Gasolina (Ação) <b>')
            r = wb['Resumo']
            prova(nome + ': resumo traz o total e o filtro', r['B4'].value == 603.7 and 'iFood' in str(r['B6'].value))
    except ImportError:
        print('        (openpyxl não instalado: leitura pelo Excel não conferida aqui)')

if shutil.which('pdftotext'):
    for nome, paginas_min in (('teste.pdf', 1), ('grande.pdf', 5)):
        caminho = os.path.join(pasta, nome)
        info = subprocess.run(['pdfinfo', caminho], capture_output=True, text=True)
        paginas = int(next((l.split()[-1] for l in info.stdout.splitlines() if l.startswith('Pages:')), '0'))
        prova(f'{nome}: abre sem erro ({paginas} página(s))', info.returncode == 0 and not info.stderr.strip() and paginas >= paginas_min)
        texto = subprocess.run(['pdftotext', '-layout', caminho, '-'], capture_output=True, text=True).stdout
        prova(f'{nome}: textos com acento legíveis', 'Relatório de gastos' in texto and 'Página 1 de ' + str(paginas) in texto)
        if nome == 'teste.pdf':
            prova(nome + ': totais por lugar e o filtro', 'iFood' in texto and 'Sem local informado' in texto and 'Filtro na tela: iFood' in texto and 'R$ 603,70' in texto)
else:
    print('        (pdftotext não instalado: PDF não conferido)')

print('tudo passou' if not falhas else f'{falhas} PROBLEMA(S) nos arquivos')
sys.exit(1 if falhas else 0)
