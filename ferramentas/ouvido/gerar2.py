import sys, wave, subprocess, os, random, io, json
from piper import PiperVoice
from piper.config import SynthesisConfig
VOZES, SAIDA = sys.argv[1], sys.argv[2]
os.makedirs(SAIDA+"/pos", exist_ok=True); os.makedirs(SAIDA+"/neg", exist_ok=True)
R = random.Random(11)
def carregar(n): return PiperVoice.load(os.path.join(VOZES, n + ".onnx"))
PT = {"faber":"pt_BR-faber-medium","cadu":"pt_BR-cadu-medium","jeff":"pt_BR-jeff-medium","tugao":"pt_PT-tugão-medium"}
OUT = {"davefx":"es_ES-davefx-medium","claudemx":"es_MX-claude-high","riccardo":"it_IT-riccardo-x_low"}
EN = "en_US-libritts_r-medium"
POS_PT = ["Ei Prumo", "Ei, Prumo", "Ei Prumo!", "Ei, Prumo.", "Ei Prumo,", "ei prumo"]
POS_ES = ["Ei Prumo", "Ey Prumo", "Ei, Prumo"]
POS_EN = ["Ay proomoo", "Ay, proomo", "Hey proomoo", "Ay pruumu"]
PAREC = ["ei, pronto", "e o primo", "ei, primo", "ei, Bruno", "ei, rumo", "ei, Bruna", "ei, prumo não", "o prumo", "prumo",
  "ei, puro", "ei, Plínio", "eu pronto", "ei, pra mim", "ei, preto", "ei, prova", "e o rumo", "ei, Bruno, vem cá", "hei, prima",
  "ei, uno", "a prumo"]
# "ei, prumo não" CONTÉM a chamada: vai para os positivos
PAREC_POS = {"ei, prumo não"}
SUJ = ["eu", "a gente", "ela", "ele", "meu filho", "o rapaz", "a moça", "você", "o pessoal", "minha mãe"]
VERB = ["vai comprar", "precisa pagar", "quer ver", "esqueceu", "deixou", "trouxe", "pediu", "achou", "vendeu", "levou"]
OBJ = ["o pão", "a conta de luz", "um presente", "o carro", "a chave de casa", "o remédio", "café", "as compras", "o boleto", "a pizza"]
TEMPO = ["hoje", "amanhã", "agora", "depois do almoço", "na sexta", "de manhã", "à noite", "semana que vem", "mais tarde", "ontem"]
CMD = ["cinquenta reais de gasolina", "dentista amanhã às três", "me lembra de pagar a luz", "alarme às seis", "gastei vinte no mercado",
  "reunião segunda às dez", "comprar leite", "paguei o aluguel", "ligar para o banco", "almoço quarenta reais"]
TV = ["e agora vamos para a previsão do tempo", "o jogo terminou empatado", "confira as notícias de hoje", "a novela começa às nove",
  "chuva forte no litoral", "o presidente falou nesta manhã", "aproveite as ofertas", "o trânsito está lento", "gol do time da casa",
  "fique ligado que já voltamos"]
EN_NEG = ["The weather is nice today", "Please call me later", "I will be there in five minutes", "Turn off the lights",
  "What time is the meeting", "She bought a new car", "Promote the product", "A prime number", "Hey Bruno", "Pay the bill tomorrow",
  "The promo ends tonight", "Hey, prom night", "I am proud of you", "Remove the room", "Ready to go"]
def frases_pt(n):
    out = []
    for _ in range(n):
        k = R.random()
        if k < .4: out.append(f"{R.choice(SUJ)} {R.choice(VERB)} {R.choice(OBJ)} {R.choice(TEMPO)}")
        elif k < .6: out.append(R.choice(CMD))
        elif k < .8: out.append(R.choice(TV))
        else: out.append(f"{R.choice(['ei','olha','escuta','oi','ô'])}, {R.choice(SUJ)} {R.choice(VERB)} {R.choice(OBJ)}")
    return out
cont = [0]
def salvar(voz, texto, pasta, tag, spk=None):
    cfg = SynthesisConfig(length_scale=R.uniform(0.8, 1.3), noise_scale=R.uniform(0.4, 0.9), noise_w_scale=R.uniform(0.5, 1.0), speaker_id=spk)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w: voz.synthesize_wav(texto, w, syn_config=cfg)
    cont[0] += 1
    nome = f"{SAIDA}/{pasta}/{tag}_{cont[0]:05d}.wav"
    subprocess.run(["ffmpeg","-loglevel","error","-y","-f","wav","-i","pipe:0","-ar","16000","-ac","1","-sample_fmt","s16",nome], input=buf.getvalue(), check=True)
meta = []
for tag, arq in PT.items():
    v = carregar(arq)
    for i in range(150): salvar(v, R.choice(POS_PT), "pos", tag)
    for f in PAREC:
        for _ in range(3): salvar(v, f, "pos" if f in PAREC_POS else "neg", tag + "-par")
    for f in frases_pt(110): salvar(v, f, "neg", tag)
    print("ok", tag, flush=True)
for tag, arq in OUT.items():
    v = carregar(arq)
    for i in range(60): salvar(v, R.choice(POS_ES), "pos", tag)
    for f in R.sample(PAREC, 10): salvar(v, f, "neg" if f not in PAREC_POS else "pos", tag + "-par")
    for f in frases_pt(30): salvar(v, f, "neg", tag)
    print("ok", tag, flush=True)
v = carregar(EN)
spks = R.sample(range(904), 400)
for i, s in enumerate(spks):
    salvar(v, R.choice(POS_EN), "pos", f"en{s}", spk=s)
    salvar(v, R.choice(EN_NEG), "neg", f"en{s}", spk=s)
print("ok en", flush=True)
