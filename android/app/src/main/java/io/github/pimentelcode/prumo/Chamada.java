package io.github.pimentelcode.prumo;

import android.content.Context;

import org.tensorflow.lite.Interpreter;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;

/**
 * "Ei Prumo" (1.40): liga o motor (Ouvido) às duas redes do ouvido base, que vêm dentro do
 * app (assets/ouvido) e rodam no próprio celular com o TensorFlow Lite — sem internet, sem
 * conta e sem chave. O que é do dono (sensibilidade, frases parecidas, enganos, exemplos)
 * fica em files/ouvido-pessoal.bin.
 */
public final class Chamada {

    static final String PASTA = "ouvido/";
    static final String ARQ_PESSOAL = "ouvido-pessoal.bin";

    final Ouvido.Classificador cls;
    Ouvido.Pessoal pessoal;
    final Ouvido.Detector detector;
    private final RedeTflite rede;

    private Chamada(RedeTflite rede, Ouvido.Classificador cls, Ouvido.Pessoal pessoal) {
        this.rede = rede;
        this.cls = cls;
        this.pessoal = pessoal;
        cls.prepararDono(pessoal.exemplos, pessoal.negativos());
        detector = new Ouvido.Detector(rede, cls, pessoal.limite(cls), true);
    }

    /** O app tem o ouvido (os três arquivos)? */
    public static boolean existe(Context c) {
        try {
            for (String a : new String[] { "classificador.bin", "melspectrogram.tflite", "embedding_model.tflite" }) {
                c.getAssets().open(PASTA + a).close();
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** Abre tudo; null se faltar algo (o app segue sem a chamada por voz). */
    public static Chamada carregar(Context c) {
        try {
            RedeTflite rede = new RedeTflite(ler(c, "melspectrogram.tflite"), ler(c, "embedding_model.tflite"));
            Ouvido.Classificador cls;
            try (InputStream in = c.getAssets().open(PASTA + "classificador.bin")) {
                cls = Ouvido.Classificador.ler(in);
            }
            return new Chamada(rede, cls, lerPessoal(c));
        } catch (Throwable e) {
            return null;
        }
    }

    private static ByteBuffer ler(Context c, String nome) throws Exception {
        try (InputStream in = c.getAssets().open(PASTA + nome)) {
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] b = new byte[65536];
            int n;
            while ((n = in.read(b)) > 0) bo.write(b, 0, n);
            byte[] tudo = bo.toByteArray();
            ByteBuffer bb = ByteBuffer.allocateDirect(tudo.length).order(ByteOrder.nativeOrder());
            bb.put(tudo);
            bb.rewind();
            return bb;
        }
    }

    static Ouvido.Pessoal lerPessoal(Context c) {
        File f = new File(c.getFilesDir(), ARQ_PESSOAL);
        if (!f.exists()) return new Ouvido.Pessoal();
        try (InputStream in = new FileInputStream(f)) {
            return Ouvido.Pessoal.ler(in);
        } catch (Exception e) {
            return new Ouvido.Pessoal();
        }
    }

    static void salvarPessoal(Context c, Ouvido.Pessoal p) throws Exception {
        File tmp = new File(c.getFilesDir(), ARQ_PESSOAL + ".novo");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            p.salvar(out);
        }
        if (!tmp.renameTo(new File(c.getFilesDir(), ARQ_PESSOAL))) throw new Exception("não gravou");
    }

    static void apagarPessoal(Context c) {
        new File(c.getFilesDir(), ARQ_PESSOAL).delete();
    }

    /** Som do microfone (16 kHz). true = ouviu "Ei Prumo". */
    public synchronized boolean ouvir(short[] som, int n) {
        return detector.alimentar(som, n);
    }

    public synchronized void recomecar() {
        detector.recomecar();
    }

    /** "Não chamei": guarda o último disparo como exemplo do que NÃO é chamada. */
    public synchronized void aprenderEngano(Context c) {
        if (detector.ultimaJanela == null) return;
        pessoal.aprenderEngano(detector.ultimaJanela);
        detector.ultimaJanela = null;
        cls.prepararDono(pessoal.exemplos, pessoal.negativos());
        try { salvarPessoal(c, pessoal); } catch (Exception ignorado) {}
    }

    /** Relê o arquivo do dono (depois de mudar nos Ajustes). */
    public synchronized void recarregarPessoal(Context c) {
        pessoal = lerPessoal(c);
        cls.prepararDono(pessoal.exemplos, pessoal.negativos());
        detector.mudarLimite(pessoal.limite(cls));
    }

    /** Uma gravação inteira (ajuste à voz) → maior chance e a janela dela. */
    public synchronized Object[] analisar(short[] gravacao) {
        return Ouvido.analisar(rede, cls, gravacao, false);
    }

    public synchronized void fechar() {
        rede.fechar();
    }

    /* ---------------------------------------------------------------------- */

    /** As duas redes do ouvido base no TensorFlow Lite. */
    static final class RedeTflite implements Ouvido.Rede {
        private final Interpreter mel, emb;
        private final ByteBuffer melIn, melOut, embIn, embOut;

        RedeTflite(ByteBuffer modeloMel, ByteBuffer modeloEmb) {
            Interpreter.Options op = new Interpreter.Options().setNumThreads(1);
            mel = new Interpreter(modeloMel, op);
            mel.resizeInput(0, new int[] { 1, Ouvido.PEDACO + Ouvido.CONTEXTO });
            mel.allocateTensors();
            emb = new Interpreter(modeloEmb, op);
            emb.resizeInput(0, new int[] { 1, Ouvido.JMEL, Ouvido.NMEL, 1 });
            emb.allocateTensors();
            melIn = direto(mel.getInputTensor(0).numBytes());
            melOut = direto(mel.getOutputTensor(0).numBytes());
            embIn = direto(emb.getInputTensor(0).numBytes());
            embOut = direto(emb.getOutputTensor(0).numBytes());
        }

        private static ByteBuffer direto(int n) {
            return ByteBuffer.allocateDirect(n).order(ByteOrder.nativeOrder());
        }

        @Override
        public float[][] mel(float[] som) {
            melIn.rewind();
            melIn.asFloatBuffer().put(som);
            melOut.rewind();
            mel.run(melIn, melOut);
            melOut.rewind();
            FloatBuffer fb = melOut.asFloatBuffer();
            float[][] r = new float[fb.remaining() / Ouvido.NMEL][Ouvido.NMEL];
            for (float[] q : r) {
                fb.get(q);
                for (int j = 0; j < q.length; j++) q[j] = q[j] / 10f + 2f;   // a mesma escala do openWakeWord
            }
            return r;
        }

        @Override
        public float[] impressao(float[][] mel76) {
            embIn.rewind();
            FloatBuffer fb = embIn.asFloatBuffer();
            for (float[] q : mel76) fb.put(q);
            embOut.rewind();
            emb.run(embIn, embOut);
            embOut.rewind();
            float[] r = new float[Ouvido.DIM];
            embOut.asFloatBuffer().get(r);
            return r;
        }

        void fechar() {
            mel.close();
            emb.close();
        }
    }
}
