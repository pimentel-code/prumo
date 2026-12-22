package io.github.pimentelcode.prumo;

import java.io.*;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.*;
import java.util.*;

/**
 * Provas do motor "Ei Prumo" (Ouvido.java) no PC, sem Android.
 *
 *   1. O classificador do app (assets/ouvido/classificador.bin) abre e tem o formato esperado.
 *   2. O arquivo do dono (Pessoal) grava e volta igual.
 *   3. Veto e segunda opinião se comportam como o combinado (vetores de exemplo).
 *   4. IGUALDADE com a referência do PC: o mesmo som, com as saídas gravadas das redes,
 *      dá a mesma chance em cada pedaço de 80 ms e os mesmos disparos.
 *      (testes/ouvido/paridade.bin — fica fora do GitHub porque tem voz sintética de
 *       licença não conferida; sem ele, esta prova é pulada e diz isso.)
 *
 * Sai com código 1 se qualquer prova falhar.
 */
public class ProvaOuvido {
    static int falhas = 0;
    static void conferir(boolean ok, String o) {
        System.out.println((ok ? "  ok  " : "  FALHOU  ") + o);
        if (!ok) falhas++;
    }

    public static void main(String[] a) throws Exception {
        String raiz = a.length > 0 ? a[0] : ".";
        Ouvido.Classificador cls;
        try (InputStream in = new BufferedInputStream(new FileInputStream(raiz + "/android/app/src/main/assets/ouvido/classificador.bin"))) {
            cls = Ouvido.Classificador.ler(in);
        }
        conferir(cls.W == 8 && cls.H == 64, "classificador abre: janela de " + cls.W + " impressões, " + cls.H + " neurônios");
        conferir(cls.limitePadrao > 0.5f && cls.limitePadrao < 0.99f, "limite padrão " + cls.limitePadrao);

        // 2. Pessoal: gravar e ler
        Ouvido.Pessoal p = new Ouvido.Pessoal();
        p.sensibilidade = 0.8f;
        Random r = new Random(1);
        for (int i = 0; i < 3; i++) p.exemplos.add(aleatorio(r, cls.W * Ouvido.DIM));
        p.parecidas.add(aleatorio(r, cls.W * Ouvido.DIM));
        for (int i = 0; i < 25; i++) p.aprenderEngano(aleatorio(r, cls.W * Ouvido.DIM));
        conferir(p.enganos.size() == Ouvido.Pessoal.MAX_ENGANOS, "enganos guardados no máximo " + Ouvido.Pessoal.MAX_ENGANOS);
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        p.salvar(bo);
        Ouvido.Pessoal q = Ouvido.Pessoal.ler(new ByteArrayInputStream(bo.toByteArray()));
        conferir(q.sensibilidade == 0.8f && q.exemplos.size() == 3 && q.parecidas.size() == 1 && q.enganos.size() == 20
                && Arrays.equals(q.exemplos.get(2), p.exemplos.get(2)), "arquivo do dono grava e volta igual");
        float l0 = new Ouvido.Pessoal().limite(cls), lmais = q.limite(cls);
        conferir(lmais < l0, "sensibilidade alta baixa o limite (" + l0 + " → " + lmais + ")");

        // 3. Veto e segunda opinião
        float[] eng = aleatorio(r, cls.W * Ouvido.DIM);
        List<float[]> exs = new ArrayList<>();
        for (int i = 0; i < 3; i++) exs.add(aleatorio(r, cls.W * Ouvido.DIM));
        cls.prepararDono(exs, Collections.singletonList(eng));
        conferir(cls.vetado(eng), "o próprio engano é vetado");
        conferir(!cls.vetado(exs.get(0)), "um \"Ei Prumo\" do dono não é vetado");
        cls.prepararDono(new ArrayList<>(), Collections.singletonList(eng));
        conferir(cls.vetado(eng) && !cls.segundaOpiniao(eng, 0.6f), "sem exemplos: veto vale, segunda opinião desligada");

        // 4. Igualdade com a referência
        File f = new File(raiz + "/testes/ouvido/paridade.bin");
        if (!f.exists()) {
            System.out.println("  (pulada) prova de igualdade: falta testes/ouvido/paridade.bin — gere com tts/scripts/gravar_paridade.py");
        } else {
            paridade(f, cls);
        }
        System.out.println(falhas == 0 ? "OUVIDO: todas as provas passaram" : "OUVIDO: " + falhas + " prova(s) falharam");
        if (falhas > 0) System.exit(1);
    }

    static float[] aleatorio(Random r, int n) {
        float[] x = new float[n];
        for (int i = 0; i < n; i++) x[i] = (float) (r.nextGaussian() * 2);
        return x;
    }

    static void paridade(File f, Ouvido.Classificador cls) throws IOException {
        ByteBuffer b = ByteBuffer.wrap(Files.readAllBytes(f.toPath())).order(ByteOrder.LITTLE_ENDIAN);
        byte[] m = new byte[8]; b.get(m);
        if (!new String(m, "ASCII").equals("PARIDAD1")) throw new IOException("paridade.bin inválido");
        int nSom = b.getInt(), nLog = b.getInt(), nEx = b.getInt();
        short[] som = new short[nSom];
        for (int i = 0; i < nSom; i++) som[i] = b.getShort();
        int D = cls.W * Ouvido.DIM;
        List<float[]> exs = new ArrayList<>(), negs = new ArrayList<>();
        List<float[]> todos = new ArrayList<>();
        // exemplos e negativos vêm juntos; o número de negativos vem depois
        int pos0 = b.position();
        int nNeg = 0;
        // procura: exemplos (nEx) + negativos (?) + int nNeg — os negativos são 2 no gerador
        for (int tentativa = 0; tentativa <= 20; tentativa++) {
            int p = pos0 + (nEx + tentativa) * D * 4;
            if (p + 4 <= b.limit() && b.getInt(p) == tentativa) { nNeg = tentativa; break; }
        }
        for (int i = 0; i < nEx + nNeg; i++) { float[] x = new float[D]; for (int k = 0; k < D; k++) x[k] = b.getFloat(); todos.add(x); }
        b.getInt();
        exs.addAll(todos.subList(0, nEx)); negs.addAll(todos.subList(nEx, nEx + nNeg));
        final List<Object[]> log = new ArrayList<>();
        for (int i = 0; i < nLog; i++) {
            char tipo = (char) b.get();
            double soma = b.getDouble();
            int n = b.getInt();
            float[] out = new float[n];
            for (int k = 0; k < n; k++) out[k] = b.getFloat();
            log.add(new Object[] { tipo, soma, out });
        }
        int nCh = b.getInt();
        float[] chances = new float[nCh];
        for (int i = 0; i < nCh; i++) chances[i] = b.getFloat();
        int nD = b.getInt();
        int[] disp = new int[nD];
        for (int i = 0; i < nD; i++) disp[i] = b.getInt();

        final int[] idx = { 0 };
        final double[] piorSoma = { 0 };
        final boolean[] fora = { false };
        Ouvido.Rede rede = new Ouvido.Rede() {
            Object[] proximo(char tipo, double soma) {
                if (idx[0] >= log.size()) { fora[0] = true; return null; }
                Object[] e = log.get(idx[0]++);
                if ((char) e[0] != tipo) fora[0] = true;
                double dif = Math.abs((double) e[1] - soma) / (Math.abs((double) e[1]) + 1);
                piorSoma[0] = Math.max(piorSoma[0], dif);
                return e;
            }
            public float[][] mel(float[] s) {
                double t = 0; for (float v : s) t += v;
                Object[] e = proximo('M', t);
                if (e == null) return new float[8][32];
                float[] o = (float[]) e[2];
                float[][] r = new float[o.length / 32][32];
                for (int i = 0; i < r.length; i++) System.arraycopy(o, i * 32, r[i], 0, 32);
                return r;
            }
            public float[] impressao(float[][] m76) {
                double t = 0; for (float[] q : m76) for (float v : q) t += v;
                Object[] e = proximo('E', t);
                return e == null ? new float[96] : (float[]) e[2];
            }
        };
        cls.prepararDono(exs, negs);
        Ouvido.Detector d = new Ouvido.Detector(rede, cls, cls.limitePadrao, true);
        List<Integer> meus = new ArrayList<>();
        float piorChance = 0;
        int k = 0;
        for (int i = 0; i + Ouvido.PEDACO <= nSom; i += Ouvido.PEDACO, k++) {
            d.ultimaChance = -1f;
            float antes = d.ultimaChance;
            if (d.alimentar(Arrays.copyOfRange(som, i, i + Ouvido.PEDACO), Ouvido.PEDACO)) meus.add(k);
            float c = d.ultimaChance == antes ? -1f : d.ultimaChance;
            piorChance = Math.max(piorChance, Math.abs(c - chances[k]));
        }
        conferir(!fora[0] && idx[0] == log.size(), "as redes foram chamadas na mesma ordem e quantidade (" + idx[0] + " de " + log.size() + ")");
        conferir(piorSoma[0] < 1e-4, String.format("o som entregue às redes é o mesmo (maior diferença relativa %.2g)", piorSoma[0]));
        conferir(piorChance < 1e-3, String.format("a chance em cada pedaço é a mesma (maior diferença %.2g, em %d pedaços)", piorChance, k));
        int[] meusA = meus.stream().mapToInt(Integer::intValue).toArray();
        conferir(Arrays.equals(meusA, disp), "disparos iguais: Java " + meus + " × referência " + Arrays.toString(disp));
    }
}
