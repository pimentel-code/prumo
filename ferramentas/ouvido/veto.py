import sys, glob, numpy as np
sys.path.insert(0, sys.argv[4]); from ref import *
exec(open(sys.argv[4] + "/avaliar_fluxo.py").read().split("for modo in")[0].split("from ref import *")[1])
un = lambda x: (lambda h: h/(np.linalg.norm(h)+1e-9))(cls.oculta(x))
rng = np.random.default_rng(9); somc, marcas = fluxo(comuns, (0.2, 0.8))
d = Detector(rede, cls, cls.limite, False); eng = []
for i in range(0, len(somc) - PEDACO + 1, PEDACO):
    if d.alimentar(somc[i:i+PEDACO]): eng.append(d.ultimaJanela)
print("prob do engano (geral):", [round(cls.prob(e, False), 3) for e in eng])
E = np.stack([un(e) for e in eng])
# mesma frase falada de novo (outra vez no fluxo, com outro ruído): quão parecida fica?
rng = np.random.default_rng(77); somc2, _ = fluxo(comuns, (0.2, 0.8))
d2 = Detector(rede, cls, cls.limite, False); eng2 = []
for i in range(0, len(somc2) - PEDACO + 1, PEDACO):
    if d2.alimentar(somc2[i:i+PEDACO]): eng2.append(d2.ultimaJanela)
print("o mesmo engano de novo, semelhança:", [round(float((E @ un(e)).max()), 3) for e in eng2])
# chamadas verdadeiras: semelhança da janela que disparou com o engano
rng = np.random.default_rng(10); som, mk = fluxo(teste_pos, (1.5, 3.0))
d3 = Detector(rede, cls, cls.limite, False); sims = []
for i in range(0, len(som) - PEDACO + 1, PEDACO):
    if d3.alimentar(som[i:i+PEDACO]): sims.append(float((E @ un(d3.ultimaJanela)).max()))
sims = np.array(sims); print(f"chamadas verdadeiras: semelhança com o engano  máx {sims.max():.3f}  p99 {np.percentile(sims,99):.3f}  p95 {np.percentile(sims,95):.3f}  média {sims.mean():.3f}")
exs = [un(analisar(rede, cls, ler_wav(f), False)[1]) for f in treino_pos]
print("engano × exemplos do dono:", [round(float(e @ x), 3) for e in E for x in exs])
