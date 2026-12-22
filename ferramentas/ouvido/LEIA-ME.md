# Ouvido do Prumo — como o "Ei Prumo" foi treinado (1.40, 21/12/2026)

Motor próprio de palavra de chamada, no lugar do Porcupine (que deixou de ter plano grátis
em 30/06/2026 e exige chave). Nada aqui roda no celular: são as ferramentas do PC que geram
`android/app/src/main/assets/ouvido/classificador.bin`.

## Como funciona (3 peças)
1. **Ouvido base** (`melspectrogram.tflite` + `embedding_model.tflite`): o "speech_embedding"
   do Google, licença Apache 2.0, na versão convertida pelo projeto openWakeWord. Cada 80 ms
   de som vira uma "impressão" de 96 números. ATENÇÃO: os modelos de palavra prontos do
   openWakeWord (hey_jarvis etc.) são CC BY-NC-SA e NÃO são usados.
2. **Classificador "Ei Prumo"** (`classificador.bin`, formato PRUMOUV1): rede 768 → 64 → 1
   treinada aqui com vozes sintéticas (Piper): pt-BR faber/cadu/jeff, pt-PT tugão, es,
   it e ~800 falantes de inglês, contra frases comuns e ~40 frases parecidas ("ei, pronto").
3. **O que é do dono** (no celular): veto por semelhança (frases parecidas gravadas e cada
   "Não chamei") + segunda opinião pelos "Ei Prumo" que ele gravou.

## Números medidos (voz que o modelo NUNCA ouviu, sistema completo em fluxo contínuo)
- voz "jeff" (a mais difícil): 81% das chamadas reconhecidas; 1 disparo à toa em 4,9 min de
  frases seguidas; 12 de 240 frases parecidas dispararam. Com o "Não chamei" daquele disparo,
  ele não voltou a disparar naquela frase.
- Prova "deixa uma voz de fora" (janelas): faber 85–89% / cadu 67–72% / jeff 64–73% /
  tugão 98%; frases comuns 0–2,7%; parecidas 0–27% (o português de Portugal confunde mais).
- NÃO medido: voz humana de verdade, barulho de casa/carro, bateria e calor no celular.

## Retreinar
```
cd ferramentas/ouvido
python3 -m venv local/venv && local/venv/bin/pip install piper-tts onnxruntime scikit-learn ai-edge-litert numpy
# vozes Piper em local/vozes (huggingface.co/rhasspy/piper-voices: pt_BR faber/cadu/jeff medium, pt_PT tugão,
#   es_ES davefx, es_MX claude, it_IT riccardo, en_US libritts_r) — licenças das vozes NÃO conferidas:
#   por isso nenhum áudio vai para o GitHub (local/ está no .gitignore)
local/venv/bin/python -I gerar2.py local/vozes local/dados      # 1ª leva  (gerar3.py = 2ª leva, frases difíceis)
local/venv/bin/python -I impressoes.py local/oww local/dados local/imp2
local/venv/bin/python -I treinar.py local/imp2 8 64             # prova "deixa uma voz de fora"
local/venv/bin/python -I final.py local/imp2 treinar.py local/modelos/classificador.bin
local/venv/bin/python -I avaliar_fluxo.py local/oww local/dados local/modelos/sem-jeff.bin . jeff   # (final.py ... sem-jeff.bin jeff)
local/venv/bin/python -I gravar_paridade.py local/oww local/dados local/modelos/classificador.bin . ../../testes/ouvido/paridade.bin
cp local/modelos/classificador.bin ../../android/app/src/main/assets/ouvido/
../../testes/rodar.sh rapido      # a prova do Java confere igualdade com a referência (ref.py)
```
`ref.py` é o espelho em Python do `Ouvido.java`: mudou um, mude o outro e regrave a paridade.

## O que foi tentado e NÃO funcionou (não repetir)
- MFCC + DTW (comparar com as gravações do dono, como os antigos "treine 3 vezes"): não separa
  "ei, pronto" de "Ei Prumo"; abandonado.
- Semelhança direta com as impressões do dono (sem classificador): ruim (AUC 0,4–0,95).
- Janela de 16 impressões: pior que 8.
- Ajuste fino da última camada no celular com as gravações do dono: reconhecia mais, mas
  disparava muito mais em frases parecidas (20–48%). Ficou o veto por semelhança.
- Versões com tom alterado ("outra pessoa"): pioraram a voz jeff; não usadas.
- O modelo geral aceita qualquer voz: "só a voz do dono" NÃO é prometido.

## Publicar um classificador novo
O `classificador.bin` vai DENTRO do APK (não no miolo silencioso), e o `publicar-apk.sh` não
conta a pasta assets como mudança nativa. Trocou só o classificador? Publique com
`FORCAR_NATIVO=1 prumo atualizar "…"`, senão os celulares não recebem.
