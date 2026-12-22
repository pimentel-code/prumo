# "Segunda opinião" pela voz do dono: na dúvida, compara com os "Ei Prumo" que ele gravou.
import sys, json, numpy as np
from sklearn.neural_network import MLPClassifier
exec(open(sys.argv[2]).read().split("def montar(sel):")[0].replace("D = sys.argv[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 16", "D = sys.argv[1]; W = 8").replace("H = int(sys.argv[3]) if len(sys.argv) > 3 else 64", "H = 64"))
def montar(sel):
    return np.concatenate([s["J"][s["y"]>=0] for s in sel]), np.concatenate([s["y"][s["y"]>=0] for s in sel])
PAR_PT = None
relu = lambda z: np.maximum(z, 0)
for fora in ["faber","cadu","jeff","tugao"]:
    tr = [s for s in seqs if s["g"] != fora]; te = [s for s in seqs if s["g"] == fora]
    A, b = montar(tr); mu, sd = A.mean(0), A.std(0)+1e-3
    rep = max(1, int((b==0).sum() / max((b==1).sum(),1) / 4))
    clf = MLPClassifier(hidden_layer_sizes=(64,), alpha=1e-2, max_iter=200, early_stopping=True, random_state=0).fit(
        (np.concatenate([A]+[A[b==1]]*rep)-mu)/sd, np.concatenate([b]+[b[b==1]]*rep))
    W1, b1 = clf.coefs_[0], clf.intercepts_[0]
    def oc(J): return relu(((J-mu)/sd) @ W1 + b1)
    def pr(J): return clf.predict_proba((J-mu)/sd)[:,1]
    def unit(Hm): return Hm / (np.linalg.norm(Hm, axis=1, keepdims=True) + 1e-9)
    # dono: 5 "Ei Prumo" (limpos) e 2 parecidas ("ei, pronto", "ei, Bruno") — o resto é teste
    posd = [s for s in te if s["pos"] and s["v"] == 0 and not s["par"]][:5]
    pard = []
    cnt = {}
    for s in te:
        if s["par"] and not s["pos"] and s["v"] == 0: pard.append(s)
    pard = pard[:2]  # as 2 primeiras frases parecidas da 1ª leva: "ei, pronto" e "e o primo"
    usados = set(id(s) for s in posd + pard)
    # janela de cada exemplo do dono = a de maior chance
    ex = unit(np.stack([oc(s["J"])[np.argmax(pr(s["J"]))] for s in posd]))
    pa = unit(np.concatenate([oc(s["J"]) for s in pard]))
    # quão parecidos os exemplos são entre si (deixa-um-de-fora): define o "parecido o bastante"
    sims = [max(ex[i] @ ex[j] for j in range(len(ex)) if j != i) for i in range(len(ex))]
    tau = min(sims) - 0.02
    def decide(s, thr, usar):
        p = pr(s["J"]); Hs = unit(oc(s["J"]))
        if (p >= thr).any(): return True
        if not usar: return False
        cand = (p >= 0.3) & (p < thr)
        if not cand.any(): return False
        se = (Hs[cand] @ ex.T).max(1); sp = (Hs[cand] @ pa.T).max(1)
        return bool(((se >= tau) & (se > sp)).any())
    resto = [s for s in te if id(s) not in usados]
    for usar in (False, True):
        P = np.mean([decide(s, .8, usar) for s in resto if s["pos"]])
        N = np.mean([decide(s, .8, usar) for s in resto if not s["pos"] and not s["par"]])
        NP = np.mean([decide(s, .8, usar) for s in resto if not s["pos"] and s["par"]])
        print(f"{fora:6} {'com 2ª opinião' if usar else 'só o geral    '} (tau {tau:.2f}): acerta {P:.0%} | frases comuns {N:.1%} | parecidas {NP:.0%}")
