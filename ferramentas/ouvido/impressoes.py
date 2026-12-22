# Calcula as impressões (embeddings) de todas as gravações, com variações de ruído e volume.
import sys, wave, numpy as np, onnxruntime as ort, glob, os
OWW, DADOS, SAIDA = sys.argv[1], sys.argv[2], sys.argv[3]
mel = ort.InferenceSession(os.path.join(OWW,"melspectrogram.onnx"))
emb = ort.InferenceSession(os.path.join(OWW,"embedding_model.onnx"))
rng = np.random.default_rng(5)
def ler(p):
    with wave.open(p) as w: return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32)
def embeds(x):
    m = mel.run(None, {mel.get_inputs()[0].name: x[None,:].astype(np.float32)})[0].squeeze()
    m = m/10 + 2
    win = [m[i:i+76] for i in range(0, m.shape[0]-76+1, 8)]
    e = emb.run(None, {emb.get_inputs()[0].name: np.stack(win)[...,None].astype(np.float32)})[0]
    return e.reshape(len(win), -1).astype(np.float32)
def fim_fala(s):
    # último ponto com energia de fala (janelas de 10 ms)
    f = s[:len(s)//160*160].reshape(-1,160); e = 10*np.log10((f**2).mean(1)+1e-9)
    idx = np.where(e > e.max()-35)[0]
    return (idx[-1]+1)*160 if len(idx) else len(s)
X, meta = [], []
for pasta in ("pos","neg"):
    for p in sorted(glob.glob(f"{DADOS}/{pasta}/*.wav")):
        s = ler(p); fim = fim_fala(s)
        for v in range(3):          # 3 versões: limpa · ruído/volume · tom mudado ("outra pessoa") + ruído
            if v == 2:
                f = rng.uniform(0.84, 1.2)              # >1 = mais agudo e mais rápido
                n2 = int(len(s) / f)
                s2 = np.interp(np.arange(n2) * f, np.arange(len(s)), s).astype(np.float32)
                fim2 = int(fim / f)
            else:
                s2, fim2 = s, fim
            antes = int(rng.uniform(0.5, 1.2)*16000)
            x = np.zeros(antes + len(s2) + 16000, np.float32)
            g = 1.0 if v == 0 else rng.uniform(0.25, 1.0)
            x[antes:antes+len(s2)] = s2*g
            ruido = -75 if v == 0 else rng.uniform(-60, -38)
            x += rng.normal(0, 32768*10**(ruido/20), len(x))
            E = embeds(x)
            # quadro (de 80 ms) em que a fala termina: a impressão i cobre o som até (i*8+76)*10 ms + 12,5 ms
            fim_q = int(np.ceil(((antes + fim2)/160 - 76) / 8))
            X.append(E); meta.append((pasta, os.path.basename(p).split("_")[0], fim_q, v))
np.save(f"{SAIDA}/X.npy", np.array(X, dtype=object), allow_pickle=True)
import json; json.dump(meta, open(f"{SAIDA}/meta.json","w"))
print(len(X), "sequências")
