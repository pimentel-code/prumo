# Grava um caso de prova para o Java: som, chamadas às redes (entrada→saída) e o resultado esperado.
import sys, glob, struct, numpy as np
sys.path.insert(0, sys.argv[4]); from ref import *
OWW, DADOS, MODELO, _, SAIDA = sys.argv[1:6]
cls = Classificador(MODELO); log = []; rede = Rede(OWW, log)
rng = np.random.default_rng(4)
pos = sorted(glob.glob(f"{DADOS}/pos/faber_*.wav")); par = sorted(glob.glob(f"{DADOS}/neg/faber-par_*.wav")); com = sorted(glob.glob(f"{DADOS}/neg/faber_*.wav"))
# dono: 3 "Ei Prumo" + 2 parecidas (as janelas saem do analisar, sem gravar no log)
rede.log = None
exs = [analisar(rede, cls, ler_wav(f), False)[1] for f in pos[:3]]
negs = [analisar(rede, cls, ler_wav(f), False)[1] for f in (par[0], par[3])]
cls.preparar_dono(exs, negs)
rede.log = log
partes = [rng.normal(0, 30, 16000)]
for f in [pos[10], com[5], par[0], pos[20], com[9], par[3], pos[30]]:
    s = ler_wav(f).astype(np.float64); partes += [s + rng.normal(0, 30, len(s)), rng.normal(0, 30, int(rng.uniform(1.5, 3)*16000))]
som = np.clip(np.concatenate(partes), -32768, 32767).astype(np.int16)
som = som[:len(som)//PEDACO*PEDACO]
d = Detector(rede, cls, cls.limite, True); disp = []; chances = []
for k, i in enumerate(range(0, len(som), PEDACO)):
    n0 = len(d.chances)
    if d.alimentar(som[i:i+PEDACO]): disp.append(k)
    c = d.chances[n0:] if len(d.chances) > n0 else [None]
    chances.append(c[-1] if c[-1] is not None else -1.0)
with open(SAIDA, "wb") as f:
    f.write(b"PARIDAD1"); f.write(struct.pack("<iii", len(som), len(log), len(exs)))
    f.write(som.astype("<i2").tobytes())
    for x in exs + negs: f.write(np.asarray(x, "<f4").tobytes())
    f.write(struct.pack("<i", len(negs)))
    for tipo, soma, out in log:
        f.write(tipo.encode()); f.write(struct.pack("<di", soma, out.size)); f.write(np.asarray(out, "<f4").reshape(-1).tobytes())
    f.write(struct.pack("<i", len(chances))); f.write(np.asarray(chances, "<f4").tobytes())
    f.write(struct.pack("<i", len(disp))); f.write(np.asarray(disp, "<i4").tobytes())
print("pedaços", len(chances), "chamadas às redes", len(log), "disparos esperados", disp, "vetados?", "tau", round(cls.tau, 3))
