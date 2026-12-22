# Referência do motor do app (espelho do Ouvido.java), para medir o sistema inteiro e provar o Java.
import sys, struct, glob, os, wave, json, numpy as np
from ai_edge_litert.interpreter import Interpreter
PEDACO, CONTEXTO, JMEL, DIM, HIST = 1280, 480, 76, 96, 20
def ler_wav(p):
    with wave.open(p) as w: return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).copy()
class Classificador:
    def __init__(s, arq):
        b = open(arq, "rb").read(); assert b[:8] == b"PRUMOUV1"
        s.W, s.H, nanc, s.limite = struct.unpack("<iiif", b[8:24]); o = 24
        def f(n):
            nonlocal o; a = np.frombuffer(b[o:o+4*n], "<f4").copy(); o += 4*n; return a
        n = s.W*DIM
        s.mu, s.sd = f(n), f(n); s.W1 = f(n*s.H).reshape(n, s.H); s.b1 = f(s.H); s.W2 = f(s.H); s.b2 = f(1)[0]
        s.ancH = f(nanc*s.H).reshape(nanc, s.H); s.ancY = f(nanc)
        s.w2p, s.b2p = s.W2.copy(), s.b2; s.ex = None; s.neg = None; s.tau = 2.0
    def oculta(s, x): return np.maximum(((x - s.mu)/s.sd) @ s.W1 + s.b1, 0).astype(np.float32)
    def prob(s, x, pes):
        h = s.oculta(x); z = h @ (s.w2p if pes else s.W2) + (s.b2p if pes else s.b2); return float(1/(1+np.exp(-z)))
    def personalizar(s, negs, exs, lim):
        s.w2p, s.b2p = s.W2.copy(), s.b2
        if not negs: return 0
        hn = np.stack([s.oculta(x) for x in negs]); forca = 10.0
        antes = [s.prob(x, False) for x in exs]
        for _ in range(5):
            w = s.W2.astype(np.float64).copy(); c = float(s.b2)
            for it in range(300):
                for Hx, yx, peso in ((hn, np.zeros(len(hn)), forca), (s.ancH, s.ancY, 1.0)):
                    p = 1/(1+np.exp(-(Hx @ w + c))); e = (p - yx)*peso/len(yx)
                    w -= 0.05*(Hx.T @ e + 1e-2*(w - s.W2)); c -= 0.05*e.sum()
            if all(1/(1+np.exp(-(s.oculta(x) @ w + c))) >= min(lim, a - 0.1) for x, a in zip(exs, antes)):
                s.w2p, s.b2p = w.astype(np.float32), np.float32(c); return forca
            forca /= 2
        return 0
    def preparar_dono(s, exs, negs):
        s.ex = None; s.tau = 2.0
        un = lambda h: h/(np.linalg.norm(h)+1e-9)
        s.neg = np.stack([un(s.oculta(x)) for x in negs]) if negs else np.zeros((0, s.H))
        if len(exs) < 3: return
        s.ex = np.stack([un(s.oculta(x)) for x in exs])
        sims = [max(s.ex[i] @ s.ex[j] for j in range(len(s.ex)) if j != i) for i in range(len(s.ex))]
        s.tau = max(0.55, min(sims) - 0.02)
    def vetado(s, x):
        if s.neg is None or len(s.neg) == 0: return False
        h = s.oculta(x); h = h/(np.linalg.norm(h)+1e-9)
        sn = (s.neg @ h).max(); se = (s.ex @ h).max() if s.ex is not None else -1
        return sn >= 0.85 and sn > se
    def segunda(s, x, c):
        if s.ex is None or c < 0.3: return False
        h = s.oculta(x); h = h/(np.linalg.norm(h)+1e-9)
        se = (s.ex @ h).max(); sp = (s.neg @ h).max() if len(s.neg) else -1
        return se >= s.tau and se > sp
class Rede:
    def __init__(s, oww, log=None):
        s.m = Interpreter(model_path=f"{oww}/melspectrogram.tflite"); d = s.m.get_input_details()[0]
        s.m.resize_tensor_input(d["index"], [1, PEDACO+CONTEXTO]); s.m.allocate_tensors(); s.mi = d["index"]; s.mo = s.m.get_output_details()[0]["index"]
        s.e = Interpreter(model_path=f"{oww}/embedding_model.tflite"); d = s.e.get_input_details()[0]
        s.e.resize_tensor_input(d["index"], [1, 76, 32, 1]); s.e.allocate_tensors(); s.ei = d["index"]; s.eo = s.e.get_output_details()[0]["index"]
        s.log = log
    def mel(s, som):
        s.m.set_tensor(s.mi, som[None,:].astype(np.float32)); s.m.invoke()
        r = (s.m.get_tensor(s.mo).reshape(-1, 32)/10 + 2).astype(np.float32)
        if s.log is not None: s.log.append(("M", float(np.float64(som).sum()), r))
        return r
    def impressao(s, m76):
        s.e.set_tensor(s.ei, np.asarray(m76, np.float32).reshape(1,76,32,1)); s.e.invoke()
        r = s.e.get_tensor(s.eo).reshape(-1).astype(np.float32)
        if s.log is not None: s.log.append(("E", float(np.float64(np.asarray(m76)).sum()), r))
        return r
def i32(v): return ((v + 2**31) % 2**32) - 2**31
class Detector:
    def __init__(s, rede, cls, limite, pessoal):
        s.rede, s.cls, s.limite, s.pessoal = rede, cls, limite, pessoal
        s.ped = [None]*(HIST+2); s.n = 0; s.mel = []; s.imp = []; s.acc = []; s.semente = 0x2545F491
        s.ruido = -60.0; s.ultVoz = -1000; s.ultDisp = -1000; s.ativo = False; s.ultimaChance = 0.0; s.chances = []
    def alimentar(s, som):
        ouviu = False
        for v in som.astype(np.float32):
            x = s.semente; x = i32(x ^ i32(x << 13)); x = i32(x ^ ((x & 0xFFFFFFFF) >> 17)); x = i32(x ^ i32(x << 5)); s.semente = x
            s.acc.append(np.float32(v) + np.float32((np.float32(x & 3) - np.float32(1.5)) * np.float32(0.67)))
            if len(s.acc) == PEDACO:
                if s.pedaco(np.array(s.acc, np.float32)): ouviu = True
                s.acc = []
        return ouviu
    def pedaco(s, p):
        n = s.n; s.n += 1; s.ped[n % len(s.ped)] = p
        e = float(np.sum((p*p).astype(np.float64)))
        db = 10*np.log10(e/len(p)/(32768.0*32768.0) + 1e-12)
        if n < 5: s.ruido = min(s.ruido, db)
        if db < s.ruido: s.ruido = 0.7*s.ruido + 0.3*db
        else: s.ruido += 0.05
        voz = db > s.ruido + 9 and db > -65
        if voz: s.ultVoz = n
        if not (n - s.ultVoz <= 19):
            if s.ativo: s.ativo = False; s.mel = []; s.imp = []
            s.chances.append(None); return False
        if not s.ativo:
            s.ativo = True; s.mel = []; s.imp = []
            for k in range(max(1, n - HIST), n): s.processar(k, False)
        r = s.processar(n, True); return r
    def processar(s, k, decidir):
        atual = s.ped[k % len(s.ped)]; antes = s.ped[(k-1) % len(s.ped)] if k > 0 else None
        if atual is None or antes is None:
            if decidir: s.chances.append(None)
            return False
        som = np.concatenate([antes[PEDACO-CONTEXTO:], atual])
        s.mel.extend(list(s.rede.mel(som))); s.mel = s.mel[-JMEL:]
        if len(s.mel) < JMEL:
            if decidir: s.chances.append(None)
            return False
        s.imp.append(s.rede.impressao(np.stack(s.mel))); s.imp = s.imp[-s.cls.W:]
        if len(s.imp) < s.cls.W or not decidir:
            if decidir: s.chances.append(None)
            return False
        x = np.concatenate(s.imp); c = s.cls.prob(x, s.pessoal); s.ultimaChance = c; s.chances.append(c)
        ok = c >= s.limite or (s.pessoal and s.cls.segunda(x, c))
        if not ok or k - s.ultDisp < 25: return False
        if s.pessoal and s.cls.vetado(x): s.ultDisp = k; return False
        s.ultDisp = k; s.ultimaJanela = x; return True
def analisar(rede, cls, grav, pes):
    d = Detector(rede, cls, 2.0, pes); melhor = 0.0; jan = None
    tudo = np.concatenate([np.zeros(HIST*PEDACO, np.int16), grav, np.zeros(8000, np.int16)])
    for i in range(0, len(tudo) - PEDACO + 1, PEDACO):
        d.ultimaChance = 0.0; d.alimentar(tudo[i:i+PEDACO])
        if d.ultimaChance > melhor and len(d.imp) >= cls.W: melhor = d.ultimaChance; jan = np.concatenate(d.imp)
    return melhor, jan
