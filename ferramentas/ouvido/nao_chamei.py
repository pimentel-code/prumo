import sys, glob, numpy as np
sys.path.insert(0, sys.argv[4]); from ref import *
exec(open(sys.argv[4] + "/avaliar_fluxo.py").read().split("for modo in")[0].split("from ref import *")[1])
d = Detector(rede, cls, cls.limite, True); marcas_c = None
rng = np.random.default_rng(9)
somc, marcas = fluxo(comuns, (0.2, 0.8))
enganos = []
for i in range(0, len(somc) - PEDACO + 1, PEDACO):
    if d.alimentar(somc[i:i+PEDACO]):
        qual = next((comuns[k] for k, (a, b) in enumerate(marcas) if a <= i + PEDACO <= b + 16000), "?")
        print("disparou na frase:", qual.split("/")[-1]); enganos.append(d.ultimaJanela)
exs = [analisar(rede, cls, ler_wav(f), False)[1] for f in treino_pos]
negs = [analisar(rede, cls, ler_wav(f), False)[1] for f in treino_par] + enganos
cls.preparar_dono(exs, negs)
for nome, lista, inter in (("conversa", comuns, (0.2, 0.8)), ("chamadas", teste_pos, (1.5, 3.0)), ("parecidas", teste_par, (0.3, 1.0))):
    rng = np.random.default_rng(9 if nome == "conversa" else 10)
    som, mk = fluxo(lista, inter); dd = Detector(rede, cls, cls.limite, True); ds = []
    for i in range(0, len(som) - PEDACO + 1, PEDACO):
        if dd.alimentar(som[i:i+PEDACO]): ds.append(i + PEDACO)
    if nome == "chamadas": print(f"depois: chamadas {sum(any(a <= x <= b + 1.2*16000 for x in ds) for a, b in mk)/len(mk):.0%}")
    else: print(f"depois: {nome}: {len(ds)} disparos")
print("--- detalhe da conversa depois")
rng = np.random.default_rng(9); som, mk = fluxo(comuns, (0.2, 0.8)); dd = Detector(rede, cls, cls.limite, True)
un = lambda x: (lambda h: h/(np.linalg.norm(h)+1e-9))(cls.oculta(x))
for i in range(0, len(som) - PEDACO + 1, PEDACO):
    if dd.alimentar(som[i:i+PEDACO]):
        x = dd.ultimaJanela; qual = next((comuns[k] for k, (a, b) in enumerate(mk) if a <= i + PEDACO <= b + 16000), "?")
        print(qual.split("/")[-1], "chance", round(cls.prob(x, False),3),
              "sim neg", round(float((cls.neg @ un(x)).max()),3), "sim ex", round(float((cls.ex @ un(x)).max()),3), "tau", round(cls.tau,3))
for semente in (77, 123, 5):
    rng = np.random.default_rng(semente); som, mk = fluxo(comuns, (0.2, 0.8))
    for pes in (False, True):
        dd = Detector(rede, cls, cls.limite, pes); n = 0
        for i in range(0, len(som) - PEDACO + 1, PEDACO):
            if dd.alimentar(som[i:i+PEDACO]): n += 1
        print(f"outro ruído ({semente}), {'com o Não chamei' if pes else 'sem aprender     '}: {n} disparos")
