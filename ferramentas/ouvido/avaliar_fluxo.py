# Sistema completo em fluxo contínuo, numa voz que o modelo NUNCA ouviu.
import sys, glob, numpy as np
sys.path.insert(0, sys.argv[4]); from ref import *
OWW, DADOS, MODELO, _, VOZ = sys.argv[1:6]
rng = np.random.default_rng(9)
cls = Classificador(MODELO); rede = Rede(OWW)
pos = sorted(glob.glob(f"{DADOS}/pos/{VOZ}_*.wav"))
par1 = sorted(glob.glob(f"{DADOS}/neg/{VOZ}-par_*.wav"))          # 1ª leva: 3 de cada frase, na ordem
comuns = sorted(glob.glob(f"{DADOS}/neg/{VOZ}_*.wav"))
# conversa extra: frases em inglês de 150 falantes (também fora do treino do "sem-<voz>"? não: estão no treino) — só para volume
comuns_extra = []
par2 = sorted(glob.glob(f"{DADOS}/neg/{VOZ}-par2_*.wav"))
AMB = {"ai, prumo", "eu, prumo", "ei, pruma"}
PAREC2 = ["ei, pronto", "ei, primo", "ei, Bruno", "ei, rumo", "ei, Bruna", "ei, puro", "ei, pra mim", "ei, preto", "ei, prova",
  "ei, prima", "ei, prumada", "ei, promo", "ei, pruma", "ei, Plínio", "ei, Breno", "ei, Pedro", "ei, Paulo", "ei, Bruninho",
  "ei, trouxe", "ei, problema", "ei, prometo", "ei, Rômulo", "ei, primeiro", "ei, pronto já", "ai, prumo", "eu, prumo",
  "e o prumo", "o prumo", "a prumo", "ei, punho", "ei, fumo", "ei, sumo", "ei, rumo certo", "ei, pluma", "ei, prato",
  "ei, Prudente", "ei, Promoção", "ei, Brumado", "ei, pró", "hey, Bruno"]
par2 = [p for i, p in enumerate(par2) if PAREC2[i // 5] not in AMB]
# "Ajustar à sua voz": 3 "Ei Prumo" + "ei, pronto" (par1[0]) e "e o primo" (par1[3])
treino_pos, teste_pos = pos[:3], pos[3:]
treino_par = [par1[0], par1[3]]
teste_par = [p for i, p in enumerate(par1) if i not in (0, 3)] + par2
def ruido(n, db): return rng.normal(0, 32768*10**(db/20), n)
def fluxo(pedacos_fala, intervalo, db=-55):
    partes = [ruido(16000, db)]; marcas = []
    pos_ = 16000
    for f in pedacos_fala:
        s = ler_wav(f).astype(np.float64); g = int(rng.uniform(*intervalo)*16000)
        partes.append(s + ruido(len(s), db)); marcas.append((pos_, pos_+len(s))); pos_ += len(s)
        partes.append(ruido(g, db)); pos_ += g
    return np.clip(np.concatenate(partes), -32768, 32767).astype(np.int16), marcas
def rodar(som, pessoal, limite):
    d = Detector(rede, cls, 2.0, pessoal); seg = []
    for i in range(0, len(som) - PEDACO + 1, PEDACO):
        d.ultimaChance = 0.0; d.alimentar(som[i:i+PEDACO])
        x = d.imp and len(d.imp) >= cls.W
        xx = np.concatenate(d.imp) if x else None
        sg = pessoal and x and cls.segunda(xx, d.ultimaChance)
        vt = pessoal and x and cls.vetado(xx)
        seg.append((i + PEDACO, d.ultimaChance, bool(sg), bool(vt)))
    return seg
def eventos(seg, thr):
    out = []; ult = -10**9
    for pos, c, sg, vt in seg:
        if (c >= thr or sg) and pos - ult >= 25*PEDACO:
            ult = pos
            if not vt: out.append(pos)
    return out
for modo in ("geral", "pessoal"):
    if modo == "pessoal":
        exs = [analisar(rede, cls, ler_wav(f), False)[1] for f in treino_pos]
        negs = [analisar(rede, cls, ler_wav(f), False)[1] for f in treino_par]
        cls.preparar_dono(exs, negs); print(f"  dono preparado: tau {cls.tau:.2f}")
    pes = modo == "pessoal"
    # 1) chamadas: cada "Ei Prumo" com 1,5–3 s de pausa
    rng = np.random.default_rng(9)
    som, marcas = fluxo(teste_pos, (1.5, 3.0)); s1 = rodar(som, pes, 0)
    somc, _ = fluxo(comuns + comuns_extra, (0.2, 0.8)); s2 = rodar(somc, pes, 0)
    somp, _ = fluxo(teste_par, (0.3, 1.0)); s3 = rodar(somp, pes, 0)
    min_c = len(somc)/16000/60
    for thr in (0.75, 0.85, 0.9, 0.95):
        d = eventos(s1, thr); acertos = sum(any(a <= x <= b + 1.2*16000 for x in d) for a, b in marcas)
        dc = eventos(s2, thr); dp = eventos(s3, thr)
        print(f"[{VOZ}, {modo}, limite {thr}] chamadas {acertos/len(marcas):.0%} | conversa: {len(dc)} disparos em {min_c:.1f} min | parecidas: {len(dp)}/{len(teste_par)}")
