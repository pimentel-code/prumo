import sys, wave, subprocess, os, random
from piper import PiperVoice
from piper.config import SynthesisConfig
VOZES = sys.argv[1]; SAIDA = sys.argv[2]
random.seed(7)
frases_neg = ["ei, pronto", "e o primo", "rumo certo", "ei, Bruno", "meu primo chegou", "ei prumo não",
  "prumo", "ei", "o prumo da parede", "hoje eu vou ao mercado", "ei, tudo bem?", "eu prometo",
  "está pronto o almoço", "aperta o botão", "vamos embora logo", "ligue a televisão",
  "o preço subiu de novo", "amanhã tem reunião", "ei, Pedro", "um pouco de café"]
def falar(voz, texto, nome, ls, ns, nw):
    v = vozes[voz]
    tmp = os.path.join(SAIDA, "_t.wav")
    with wave.open(tmp, "wb") as w:
        v.synthesize_wav(texto, w, syn_config=SynthesisConfig(length_scale=ls, noise_scale=ns, noise_w_scale=nw))
    subprocess.run(["ffmpeg","-loglevel","error","-y","-i",tmp,"-ar","16000","-ac","1","-sample_fmt","s16",os.path.join(SAIDA,nome)],check=True)
vozes = {n: PiperVoice.load(os.path.join(VOZES, f"pt_BR-{n}-medium.onnx")) for n in ["faber","cadu","jeff"]}
for voz in vozes:
    for i in range(12):
        ls = random.uniform(0.8, 1.35); ns = random.uniform(0.5, 0.9); nw = random.uniform(0.6, 1.0)
        txt = random.choice(["Ei Prumo", "Ei, Prumo", "Ei Prumo!", "Ei, Prumo."])
        falar(voz, txt, f"pos_{voz}_{i:02d}.wav", ls, ns, nw)
    for j, f in enumerate(frases_neg):
        falar(voz, f, f"neg_{voz}_{j:02d}.wav", random.uniform(0.85,1.25), 0.667, 0.8)
os.remove(os.path.join(SAIDA, "_t.wav"))
print("ok")
