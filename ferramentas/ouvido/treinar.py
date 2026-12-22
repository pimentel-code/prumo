# Treina o classificador "Ei Prumo" sobre as impressões e mede em vozes NUNCA vistas.
import sys, json, numpy as np
from sklearn.neural_network import MLPClassifier
from sklearn.linear_model import LogisticRegression
D = sys.argv[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 16
H = int(sys.argv[3]) if len(sys.argv) > 3 else 64
X = np.load(f"{D}/X.npy", allow_pickle=True); meta = json.load(open(f"{D}/meta.json"))
def grupo(tag): return "en" if tag.startswith("en") else tag.split("-")[0]
def janelas(E):
    T = len(E)
    return np.stack([E[t-W+1:t+1].reshape(-1) for t in range(W-1, T)]) if T >= W else np.zeros((0, W*96), np.float32)
PAREC2 = ["ei, pronto", "ei, primo", "ei, Bruno", "ei, rumo", "ei, Bruna", "ei, puro", "ei, pra mim", "ei, preto", "ei, prova",
  "ei, prima", "ei, prumada", "ei, promo", "ei, pruma", "ei, Plínio", "ei, Breno", "ei, Pedro", "ei, Paulo", "ei, Bruninho",
  "ei, trouxe", "ei, problema", "ei, prometo", "ei, Rômulo", "ei, primeiro", "ei, pronto já", "ai, prumo", "eu, prumo",
  "e o prumo", "o prumo", "a prumo", "ei, punho", "ei, fumo", "ei, sumo", "ei, rumo certo", "ei, pluma", "ei, prato",
  "ei, Prudente", "ei, Promoção", "ei, Brumado", "ei, pró", "hey, Bruno"]
AMBIGUAS = {"ai, prumo", "eu, prumo", "ei, pruma"}
cont = {}
def frase_de(tag, v):
    if not tag.endswith("-par2") or tag.startswith("en"): return None
    reps = 5 if tag.split("-")[0] in ("faber","cadu","jeff","tugao") else 2
    k = cont.get(tag, 0)
    if v >= 1: return PAREC2[(k-1) // reps]
    cont[tag] = k + 1; return PAREC2[k // reps]
seqs = []
for E, (pasta, tag, fq, v) in zip(X, meta):
    if frase_de(tag, v) in AMBIGUAS: continue
    J = janelas(E)
    ts = np.arange(W-1, W-1+len(J))
    y = np.full(len(J), -1)
    if pasta == "neg": y[:] = 0
    else:
        y[(ts >= fq) & (ts <= fq+2)] = 1
        y[ts <= fq-4] = 0
    seqs.append(dict(J=J, y=y, pos=pasta=="pos", g=grupo(tag), par="-par" in tag, v=v))
def montar(sel):
    A = np.concatenate([s["J"][s["y"]>=0] for s in sel]); b = np.concatenate([s["y"][s["y"]>=0] for s in sel]); return A, b
def nota(clf, s): return clf.predict_proba(s["J"])[:,1].max() if len(s["J"]) else 0
def auc(p, n):
    p, n = np.array(p), np.array(n); return ((p[:,None] > n[None,:]).mean() + 0.5*(p[:,None] == n[None,:]).mean())
MU = SD = None
for fora in ["faber","cadu","jeff","tugao"]:
    tr = [s for s in seqs if s["g"] != fora]; te = [s for s in seqs if s["g"] == fora]
    A, b = montar(tr)
    mu, sd = A.mean(0), A.std(0)+1e-3
    clf = MLPClassifier(hidden_layer_sizes=(H,), alpha=1e-2, max_iter=200, early_stopping=True, random_state=0)
    # equilibra: repete os positivos
    rep = max(1, int((b==0).sum() / max((b==1).sum(),1) / 4))
    A2 = np.concatenate([A] + [A[b==1]]*rep); b2 = np.concatenate([b] + [b[b==1]]*rep)
    clf.fit((A2-mu)/sd, b2)
    class C:
        def predict_proba(self, J): return clf.predict_proba((J-mu)/sd)
    c = C()
    P = [nota(c, s) for s in te if s["pos"]]
    N = [nota(c, s) for s in te if not s["pos"] and not s["par"]]
    NP = [nota(c, s) for s in te if not s["pos"] and s["par"]]
    for thr in (0.5, 0.8):
        print(f"fora={fora:6} W={W} limite {thr}: acerta {np.mean(np.array(P)>thr):.0%} do 'Ei Prumo' | dispara em {np.mean(np.array(N)>thr):.1%} das frases comuns, {np.mean(np.array(NP)>thr):.0%} das parecidas")
    print(f"      AUC comuns {auc(P,N):.3f}  parecidas {auc(P,NP):.3f}")
