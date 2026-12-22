import sys, wave, subprocess, os, random, io
from piper import PiperVoice
from piper.config import SynthesisConfig
VOZES, SAIDA = sys.argv[1], sys.argv[2]
R = random.Random(23)
PT = {"faber":"pt_BR-faber-medium","cadu":"pt_BR-cadu-medium","jeff":"pt_BR-jeff-medium","tugao":"pt_PT-tugão-medium"}
OUT = {"davefx":"es_ES-davefx-medium","claudemx":"es_MX-claude-high","riccardo":"it_IT-riccardo-x_low"}
POS_PT = ["Ei Prumo", "Ei, Prumo", "Ei Prumo!", "Ei, Prumo.", "ei prumo", "Ei... Prumo"]
PAREC2 = ["ei, pronto", "ei, primo", "ei, Bruno", "ei, rumo", "ei, Bruna", "ei, puro", "ei, pra mim", "ei, preto", "ei, prova",
  "ei, prima", "ei, prumada", "ei, promo", "ei, pruma", "ei, Plínio", "ei, Breno", "ei, Pedro", "ei, Paulo", "ei, Bruninho",
  "ei, trouxe", "ei, problema", "ei, prometo", "ei, Rômulo", "ei, primeiro", "ei, pronto já", "ai, prumo", "eu, prumo",
  "e o prumo", "o prumo", "a prumo", "ei, punho", "ei, fumo", "ei, sumo", "ei, rumo certo", "ei, pluma", "ei, prato",
  "ei, Prudente", "ei, Promoção", "ei, Brumado", "ei, pró", "hey, Bruno"]
EN_POS = ["Ay proomoo", "Ay, proomo", "Hey proomoo", "Ay pruumu", "Eh proomo", "Ay, proo moo"]
EN_PAR = ["Ay pronto", "Ay bruno", "Ay preemo", "Ay roomo", "Ay promo", "Ay proto", "Ay plumo", "Ay boo moo", "Ay brew no", "Hey Bruno"]
cont = [100000]
def salvar(voz, texto, pasta, tag, spk=None, ls=(0.75, 1.45)):
    cfg = SynthesisConfig(length_scale=R.uniform(*ls), noise_scale=R.uniform(0.4, 0.95), noise_w_scale=R.uniform(0.5, 1.1), speaker_id=spk)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w: voz.synthesize_wav(texto, w, syn_config=cfg)
    cont[0] += 1
    subprocess.run(["ffmpeg","-loglevel","error","-y","-f","wav","-i","pipe:0","-ar","16000","-ac","1","-sample_fmt","s16",
                    f"{SAIDA}/{pasta}/{tag}_{cont[0]:06d}.wav"], input=buf.getvalue(), check=True)
for tag, arq in list(PT.items()) + list(OUT.items()):
    v = PiperVoice.load(os.path.join(VOZES, arq + ".onnx"))
    n_pos = 100 if tag in PT else 40
    for i in range(n_pos): salvar(v, R.choice(POS_PT), "pos", tag)
    reps = 5 if tag in PT else 2
    for f in PAREC2:
        for _ in range(reps): salvar(v, f, "neg", tag + "-par2")
    print("ok", tag, flush=True)
v = PiperVoice.load(os.path.join(VOZES, "en_US-libritts_r-medium.onnx"))
for s in R.sample(range(904), 450):
    salvar(v, R.choice(EN_POS), "pos", f"en{s}", spk=s)
    salvar(v, R.choice(EN_PAR), "neg", f"en{s}-par2", spk=s)
print("ok en", flush=True)
