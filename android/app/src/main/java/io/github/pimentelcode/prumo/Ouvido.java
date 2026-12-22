package io.github.pimentelcode.prumo;

import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Ouvido do Prumo — motor próprio da palavra de chamada "Ei Prumo" (1.40).
 *
 * Faz o que o Porcupine faz, do nosso jeito:
 *   1. OUVIDO BASE: uma rede pequena e aberta (Google speech_embedding, licença Apache 2.0,
 *      a mesma peça usada pelo openWakeWord) transforma cada 80 ms de som numa "impressão"
 *      de 96 números que descreve as sílabas, não o timbre de quem fala.
 *   2. CLASSIFICADOR "Ei Prumo": treinado NO PC DE CASA com milhares de exemplos falados por
 *      vozes sintéticas (Piper: português do Brasil e de Portugal, espanhol, italiano e ~800
 *      falantes de inglês) contra frases comuns e frases quase iguais ("ei, pronto").
 *      É uma rede de 1 camada (768 → 64 → 1): roda aqui, em Java puro.
 *   3. PORTEIRO DE SILÊNCIO: só roda as redes quando há voz; em silêncio custa quase nada.
 *   4. APRENDE COM O DONO (no próprio celular, sem internet):
 *      - VETO: as frases parecidas que ele grava e cada "Não chamei" viram exemplos do que
 *        NÃO é chamada; um som quase idêntico a eles (semelhança ≥ 0,85) não dispara.
 *      - SEGUNDA OPINIÃO: na dúvida (chance entre 0,3 e o limite), se o som se parece com os
 *        "Ei Prumo" que ele gravou, aceita.
 *
 * Este arquivo não usa nada do Android: as redes entram pela interface Rede (no celular,
 * TensorFlow Lite; nas provas do PC, as saídas gravadas da mesma rede).
 */
public final class Ouvido {

    public static final int TAXA = 16000;
    public static final int PEDACO = 1280;            // 80 ms: a cada pedaço sai 1 impressão
    static final int CONTEXTO = 480;                  // o mel precisa de 30 ms do pedaço anterior
    static final int NMEL = 32, JMEL = 76, DIM = 96;
    /** Quantos pedaços de som ficam guardados para "aquecer" quando a voz começa (1,6 s). */
    static final int HISTORICO = 20;

    /** As duas redes do ouvido base. */
    public interface Rede {
        /** Som (1760 amostras, valores de -32768 a 32767) → 8 quadros de 32 bandas (já em escala da rede). */
        float[][] mel(float[] som);
        /** 76 quadros de 32 bandas → impressão de 96 números. */
        float[] impressao(float[][] mel76);
    }

    /* ====================================================================== */
    /* Classificador "Ei Prumo"                                               */
    /* ====================================================================== */

    public static final class Classificador {
        public int W, H;                 // W impressões seguidas (8 = 640 ms), H neurônios
        float[] mu, sd, W1, b1, W2;      // W1: [entrada][neurônio]
        float b2;
        public float limitePadrao;

        public static Classificador ler(InputStream in) throws IOException {
            DataInputStream d = new DataInputStream(in);
            byte[] magica = new byte[8];
            d.readFully(magica);
            if (!new String(magica, "ASCII").equals("PRUMOUV1")) throw new IOException("arquivo do ouvido inválido");
            ByteBuffer cab = lerLE(d, 4 * 4);
            Classificador c = new Classificador();
            c.W = cab.getInt(); c.H = cab.getInt();
            int nAnc = cab.getInt();
            c.limitePadrao = cab.getFloat();
            int n = c.W * DIM;
            c.mu = floats(d, n); c.sd = floats(d, n);
            c.W1 = floats(d, n * c.H); c.b1 = floats(d, c.H);
            c.W2 = floats(d, c.H); c.b2 = floats(d, 1)[0];
            // (a âncora do treino, gravada depois, não é usada: o ajuste fino da última camada foi
            //  testado no PC e desequilibrava o modelo — ficou o veto por semelhança)
            return c;
        }

        private static ByteBuffer lerLE(DataInputStream d, int bytes) throws IOException {
            byte[] b = new byte[bytes];
            d.readFully(b);
            return ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN);
        }

        private static float[] floats(DataInputStream d, int n) throws IOException {
            ByteBuffer b = lerLE(d, n * 4);
            float[] r = new float[n];
            b.asFloatBuffer().get(r);
            return r;
        }

        /** Camada oculta (ReLU) da janela de W impressões. */
        public float[] oculta(float[] x) {
            float[] h = b1.clone();
            for (int i = 0; i < x.length; i++) {
                float v = (x[i] - mu[i]) / sd[i];
                if (v == 0) continue;
                int base = i * H;
                for (int j = 0; j < H; j++) h[j] += v * W1[base + j];
            }
            for (int j = 0; j < H; j++) if (h[j] < 0) h[j] = 0;
            return h;
        }

        static float sig(double z) { return (float) (1 / (1 + Math.exp(-z))); }

        /** Chance (0 a 1) de a janela terminar em "Ei Prumo". */
        public float prob(float[] x) {
            float[] h = oculta(x);
            double z = b2;
            for (int j = 0; j < H; j++) z += h[j] * W2[j];
            return sig(z);
        }

        /* ---- Segunda opinião pela voz do dono ---- */
        float[][] exUnit, negUnit;
        float tau = 2f;                  // 2 = desligada

        static float[] unitario(float[] h) {
            double n = 0;
            for (float v : h) n += v * v;
            n = Math.sqrt(n) + 1e-9;
            float[] r = new float[h.length];
            for (int i = 0; i < h.length; i++) r[i] = (float) (h[i] / n);
            return r;
        }

        static float dot(float[] a, float[] b) { double s = 0; for (int i = 0; i < a.length; i++) s += a[i] * b[i]; return (float) s; }

        /**
         * Prepara a segunda opinião com os "Ei Prumo" do dono (pelo menos 3) e o que não é
         * chamada (frases parecidas e enganos). "Parecido o bastante" = o quanto os exemplos
         * dele se parecem entre si (o menos parecido, com uma folga), nunca abaixo de 0,55.
         */
        public void prepararDono(List<float[]> exemplos, List<float[]> negativos) {
            exUnit = null; tau = 2f;
            negUnit = new float[negativos.size()][];
            for (int i = 0; i < negUnit.length; i++) negUnit[i] = unitario(oculta(negativos.get(i)));
            if (exemplos.size() < 3) return;
            exUnit = new float[exemplos.size()][];
            for (int i = 0; i < exUnit.length; i++) exUnit[i] = unitario(oculta(exemplos.get(i)));
            float menor = 1f;
            for (int i = 0; i < exUnit.length; i++) {
                float melhor = -1f;
                for (int j = 0; j < exUnit.length; j++) if (j != i) melhor = Math.max(melhor, dot(exUnit[i], exUnit[j]));
                menor = Math.min(menor, melhor);
            }
            tau = Math.max(0.55f, menor - 0.02f);
        }

        /** Semelhança a partir da qual um trecho é "o mesmo som" de um engano já marcado.
         *  Medido no PC: o mesmo engano falado de novo dá ~0,96; chamadas verdadeiras, no máximo ~0,72. */
        static final float VETO = 0.85f;

        /**
         * Veto: o trecho é quase o mesmo som de um engano marcado ("Não chamei") ou de uma
         * frase parecida gravada — e mais parecido com ele do que com os "Ei Prumo" do dono?
         */
        public boolean vetado(float[] x) {
            if (negUnit == null || negUnit.length == 0) return false;
            float[] h = unitario(oculta(x));
            float sn = -1f, se = -1f;
            for (float[] n : negUnit) sn = Math.max(sn, dot(h, n));
            if (exUnit != null) for (float[] e : exUnit) se = Math.max(se, dot(h, e));
            return sn >= VETO && sn > se;
        }

        /** Na dúvida (chance entre 0,3 e o limite): parece com o dono e não com o que não é chamada? */
        public boolean segundaOpiniao(float[] x, float chance) {
            if (exUnit == null || chance < 0.3f) return false;
            float[] h = unitario(oculta(x));
            float se = -1f, sp = -1f;
            for (float[] e : exUnit) se = Math.max(se, dot(h, e));
            for (float[] n : negUnit) sp = Math.max(sp, dot(h, n));
            return se >= tau && se > sp;
        }

    }

    /* ====================================================================== */
    /* O que é do dono: sensibilidade, frases parecidas, enganos e exemplos   */
    /* ====================================================================== */

    public static final class Pessoal {
        /** 0 = dispara menos à toa · 0,5 = equilibrado · 1 = atende mais fácil */
        public float sensibilidade = 0.5f;
        public final List<float[]> parecidas = new ArrayList<>();   // gravadas no "ajustar à sua voz"
        public final List<float[]> enganos = new ArrayList<>();     // cada "Não chamei"
        public final List<float[]> exemplos = new ArrayList<>();    // os "Ei Prumo" do dono
        public static final int MAX_ENGANOS = 20;

        public float limite(Classificador c) {
            // equilibrado = limite do treino; os extremos andam 0,15 para cada lado
            float l = c.limitePadrao + (0.5f - sensibilidade) * 0.3f;
            return Math.max(0.3f, Math.min(0.97f, l));
        }

        public List<float[]> negativos() {
            List<float[]> n = new ArrayList<>(parecidas);
            n.addAll(enganos);
            return n;
        }

        public void aprenderEngano(float[] janela) {
            if (janela == null) return;
            enganos.add(janela.clone());
            while (enganos.size() > MAX_ENGANOS) enganos.remove(0);
        }

        public void salvar(OutputStream out) throws IOException {
            DataOutputStream d = new DataOutputStream(out);
            d.writeBytes("PRUMOPE1");
            d.writeFloat(sensibilidade);
            for (List<float[]> l : Arrays.asList(parecidas, enganos, exemplos)) {
                d.writeInt(l.size());
                for (float[] x : l) { d.writeInt(x.length); for (float v : x) d.writeFloat(v); }
            }
            d.flush();
        }

        public static Pessoal ler(InputStream in) throws IOException {
            DataInputStream d = new DataInputStream(in);
            byte[] m = new byte[8];
            d.readFully(m);
            if (!new String(m, "ASCII").equals("PRUMOPE1")) throw new IOException("arquivo pessoal inválido");
            Pessoal p = new Pessoal();
            p.sensibilidade = d.readFloat();
            for (List<float[]> l : Arrays.asList(p.parecidas, p.enganos, p.exemplos)) {
                int n = d.readInt();
                for (int i = 0; i < n; i++) {
                    float[] x = new float[d.readInt()];
                    for (int k = 0; k < x.length; k++) x[k] = d.readFloat();
                    l.add(x);
                }
            }
            return p;
        }
    }

    /* ====================================================================== */
    /* Detector ao vivo                                                       */
    /* ====================================================================== */

    public static final class Detector {
        private final Rede rede;
        private final Classificador cls;
        private float limite;
        private final boolean pessoal;
        /** Os últimos pedaços de som (para o contexto do mel e para aquecer). */
        private final float[][] pedacos = new float[HISTORICO + 2][];
        private long nPedacos = 0;
        private final ArrayList<float[]> mel = new ArrayList<>();
        final ArrayList<float[]> imp = new ArrayList<>();
        private final float[] acumulado = new float[PEDACO];
        private int cheio = 0;
        private int semente = 0x2545F491;
        // porteiro de silêncio
        private double ruido = -60;
        private long ultimoComVoz = -1000, ultimoDisparo = -1000;
        private boolean ativo = false;

        /** Números para os Ajustes. */
        public long pedacosOuvidos = 0, pedacosComRede = 0, vetados = 0;
        public float ultimaChance = 0, maiorChance = 0;
        /** A janela que disparou por último (para "Não chamei"). */
        public float[] ultimaJanela;

        public Detector(Rede rede, Classificador cls, float limite, boolean pessoal) {
            this.rede = rede; this.cls = cls; this.limite = limite; this.pessoal = pessoal;
        }

        public void mudarLimite(float l) { limite = l; }

        /** Esquece o que estava ouvindo (ex.: o microfone foi solto e voltou). */
        public void recomecar() {
            Arrays.fill(pedacos, null);
            nPedacos = 0; cheio = 0; mel.clear(); imp.clear(); ativo = false; ultimoComVoz = -1000; ultimoDisparo = -1000;
        }

        /** Som do microfone: devolve true se ouviu "Ei Prumo". */
        public boolean alimentar(short[] som, int qtd) {
            boolean ouviu = false;
            for (int i = 0; i < qtd; i++) {
                // chiado mínimo (±1): o microfone nunca entrega silêncio digital, e a rede estranha zeros puros
                semente ^= semente << 13; semente ^= semente >>> 17; semente ^= semente << 5;
                acumulado[cheio++] = som[i] + ((semente & 3) - 1.5f) * 0.67f;
                if (cheio == PEDACO) {
                    if (pedaco(acumulado.clone())) ouviu = true;
                    cheio = 0;
                }
            }
            return ouviu;
        }

        /** Processa 80 ms de som. */
        boolean pedaco(float[] p) {
            long n = nPedacos++;
            pedacos[(int) (n % pedacos.length)] = p;
            pedacosOuvidos++;
            double e = 0;
            for (float v : p) e += v * v;
            double db = 10 * Math.log10(e / p.length / (32768.0 * 32768.0) + 1e-12);
            if (n < 5) ruido = Math.min(ruido, db);
            if (db < ruido) ruido = 0.7 * ruido + 0.3 * db; else ruido += 0.05;   // sobe ~0,6 dB/s
            boolean voz = db > ruido + 9 && db > -65;
            if (voz) ultimoComVoz = n;
            boolean deveAtivar = n - ultimoComVoz <= 19;                          // voz há até 1,5 s
            if (!deveAtivar) {
                if (ativo) { ativo = false; mel.clear(); imp.clear(); }
                return false;
            }
            if (!ativo) {
                // A voz começou agora: "aquece" com o som guardado, para a palavra não chegar pela metade.
                ativo = true;
                mel.clear(); imp.clear();
                long ini = Math.max(1, n - HISTORICO);
                for (long k = ini; k < n; k++) processar(k, false);
            }
            return processar(n, true);
        }

        private boolean processar(long k, boolean decidir) {
            float[] atual = pedacos[(int) (k % pedacos.length)];
            float[] antes = k > 0 ? pedacos[(int) ((k - 1) % pedacos.length)] : null;
            if (atual == null || antes == null) return false;
            float[] som = new float[PEDACO + CONTEXTO];
            System.arraycopy(antes, PEDACO - CONTEXTO, som, 0, CONTEXTO);
            System.arraycopy(atual, 0, som, CONTEXTO, PEDACO);
            pedacosComRede++;
            for (float[] q : rede.mel(som)) mel.add(q);
            while (mel.size() > JMEL) mel.remove(0);
            if (mel.size() < JMEL) return false;
            imp.add(rede.impressao(mel.toArray(new float[0][])));
            while (imp.size() > cls.W) imp.remove(0);
            if (imp.size() < cls.W || !decidir) return false;
            float[] x = new float[cls.W * DIM];
            for (int i = 0; i < cls.W; i++) System.arraycopy(imp.get(i), 0, x, i * DIM, DIM);
            float c = cls.prob(x);
            ultimaChance = c;
            if (c > maiorChance) maiorChance = c;
            boolean ok = c >= limite || (pessoal && cls.segundaOpiniao(x, c));
            if (!ok || k - ultimoDisparo < 25) return false;                      // 2 s entre disparos
            if (pessoal && cls.vetado(x)) {
                // é o som de um engano conhecido: "consome" o evento (os 2 s seguintes também não disparam)
                vetados++;
                ultimoDisparo = k;
                return false;
            }
            ultimoDisparo = k;
            ultimaJanela = x;
            return true;
        }
    }

    /**
     * Analisa uma gravação inteira (treino e provas): devolve a maior chance e a janela dela.
     * Põe silêncio antes e depois, para a palavra caber inteira na janela.
     */
    public static Object[] analisar(Rede rede, Classificador cls, short[] gravacao, boolean pessoal) {
        Detector d = new Detector(rede, cls, 2f, pessoal);   // limite impossível: só mede
        float melhor = 0;
        float[] janela = null;
        // 1,6 s de silêncio antes (a janela precisa de ~1,4 s de som) e 0,5 s depois
        int antes = HISTORICO * PEDACO;
        short[] tudo = new short[antes + gravacao.length + TAXA / 2];
        System.arraycopy(gravacao, 0, tudo, antes, gravacao.length);
        for (int i = 0; i + PEDACO <= tudo.length; i += PEDACO) {
            d.ultimaChance = 0;
            d.alimentar(Arrays.copyOfRange(tudo, i, i + PEDACO), PEDACO);
            if (d.ultimaChance > melhor && d.imp.size() >= cls.W) {
                melhor = d.ultimaChance;
                janela = new float[cls.W * DIM];
                for (int k = 0; k < cls.W; k++) System.arraycopy(d.imp.get(k), 0, janela, k * DIM, DIM);
            }
        }
        return new Object[] { melhor, janela };
    }
}
