# Treina o classificador FINAL (todas as vozes) e exporta para o app: classificador.bin
#   python final.py <impressoes> <treinar.py> <saida.bin> [voz_fora]
import sys, struct, numpy as np
from sklearn.neural_network import MLPClassifier
exec(open(sys.argv[2]).read().split("def montar(sel):")[0].replace("D = sys.argv[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 16", "D = sys.argv[1]; W = 8").replace("H = int(sys.argv[3]) if len(sys.argv) > 3 else 64", "H = 64"))
SAIDA = sys.argv[3]; FORA = sys.argv[4] if len(sys.argv) > 4 else None
LIMITE = 0.75
tr = [s for s in seqs if s["g"] != FORA]
A = np.concatenate([s["J"][s["y"]>=0] for s in tr]); b = np.concatenate([s["y"][s["y"]>=0] for s in tr])
mu, sd = A.mean(0).astype(np.float32), (A.std(0)+1e-3).astype(np.float32)
rep = max(1, int((b==0).sum() / max((b==1).sum(),1) / 4))
clf = MLPClassifier(hidden_layer_sizes=(64,), alpha=1e-2, max_iter=200, early_stopping=True, random_state=0).fit(
    (np.concatenate([A]+[A[b==1]]*rep)-mu)/sd, np.concatenate([b]+[b[b==1]]*rep))
W1, b1 = clf.coefs_[0].astype(np.float32), clf.intercepts_[0].astype(np.float32)
W2, b2 = clf.coefs_[1][:,0].astype(np.float32), np.float32(clf.intercepts_[1][0])
rng = np.random.default_rng(3)
ip = rng.choice(np.where(b==1)[0], 300, replace=False); ineg = rng.choice(np.where(b==0)[0], 300, replace=False)
idx = np.concatenate([ip, ineg])
Hanc = np.maximum(((A[idx]-mu)/sd) @ W1 + b1, 0).astype(np.float32); yanc = b[idx].astype(np.float32)
with open(SAIDA, "wb") as f:
    f.write(b"PRUMOUV1"); f.write(struct.pack("<iiif", W, 64, len(idx), LIMITE))
    for arr in (mu, sd, W1.reshape(-1), b1, W2, np.array([b2], np.float32), Hanc.reshape(-1), yanc):
        f.write(np.ascontiguousarray(arr, dtype="<f4").tobytes())
np.savez(SAIDA + ".npz", mu=mu, sd=sd, W1=W1, b1=b1, W2=W2, b2=b2, limite=LIMITE)
print("exportado", SAIDA, "fora:", FORA, "janelas de treino", len(A))
