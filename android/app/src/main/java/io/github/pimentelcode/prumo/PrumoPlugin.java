package io.github.pimentelcode.prumo;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.view.inputmethod.InputMethodManager;
import android.webkit.WebView;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import org.json.JSONArray;
import org.json.JSONException;

/** Ponte entre o app (JavaScript) e as partes nativas do Prumo: alarme, voz e widget. */
@CapacitorPlugin(name = "Prumo", permissions = {
    @Permission(alias = "microfone", strings = { Manifest.permission.RECORD_AUDIO })
})
public class PrumoPlugin extends Plugin {

    /** Pedido vindo do widget ou de um atalho do ícone: "falar" ou "anotar". */
    static volatile String pedido = null;

    @PluginMethod
    public void acaoPendente(PluginCall call) {
        JSObject r = new JSObject();
        // "Ei Prumo": a fala que chegou com o celular bloqueado (ou o app fechado) espera aqui, por até 12 h
        android.content.SharedPreferences op = OuvidoService.prefs(getContext());
        String texto = op.getString("pendente", null);
        boolean fresco = texto != null && System.currentTimeMillis() - op.getLong("pendenteQuando", 0) < 12 * 3600_000L;
        if (fresco && (pedido == null || "texto".equals(pedido))) {
            pedido = "texto";
            r.put("texto", texto);
            op.edit().remove("pendente").remove("pendenteQuando").apply();
        } else {
            if (texto != null && !fresco) op.edit().remove("pendente").remove("pendenteQuando").apply();
            if ("texto".equals(pedido)) pedido = null;
        }
        r.put("acao", pedido);
        pedido = null;
        call.resolve(r);
    }

    /** O foco na caixa de texto não abre o teclado sozinho no Android: pede aqui. */
    @PluginMethod
    public void mostrarTeclado(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            WebView w = getBridge().getWebView();
            w.requestFocus();
            InputMethodManager imm = (InputMethodManager) getContext().getSystemService(android.content.Context.INPUT_METHOD_SERVICE);
            if (imm != null) w.postDelayed(() -> imm.showSoftInput(w, InputMethodManager.SHOW_IMPLICIT), 150);
            call.resolve();
        });
    }

    /** Recebe o resumo (JSON) do app e redesenha o widget da tela principal. */
    @PluginMethod
    public void atualizarWidget(PluginCall call) {
        String dados = call.getString("dados", "{}");
        getContext().getSharedPreferences(PrumoWidget.PREFS, android.content.Context.MODE_PRIVATE)
            .edit().putString(PrumoWidget.CHAVE, dados).apply();
        PrumoWidget.atualizarTodos(getContext());
        call.resolve();
    }

    /** Recebe a lista completa de alarmes: [{id, at (ms), titulo, texto}]. */
    @PluginMethod
    public void definirAlarmes(PluginCall call) {
        JSArray lista = call.getArray("alarmes", new JSArray());
        Alarmes.definir(getContext(), lista);
        call.resolve();
    }

    /** Lembretes que se repetem ("a cada 20 min"): um substitui o outro e some na metade do intervalo. */
    @PluginMethod
    public void definirLembretes(PluginCall call) {
        Lembretes.definir(getContext(), call.getArray("lembretes", new JSArray()));
        call.resolve();
    }

    /** "Parar"/"Feito" tocados com o app fechado — o app aplica e a lista é zerada. */
    @PluginMethod
    public void acoesLembrete(PluginCall call) {
        JSObject r = new JSObject();
        try { r.put("acoes", new JSArray(Lembretes.pegarAcoes(getContext()).toString())); }
        catch (org.json.JSONException e) { r.put("acoes", new JSArray()); }
        call.resolve(r);
    }

    /** "Precisa anotar alguma coisa?": horários, pergunta fixa na barra e último registro. */
    @PluginMethod
    public void definirPerguntas(PluginCall call) {
        Perguntas.definir(getContext(), call.getData());
        call.resolve();
    }

    /** Respostas escritas na notificação com o app fechado (a lista é zerada). */
    @PluginMethod
    public void respostasPerguntas(PluginCall call) {
        JSObject r = new JSObject();
        try { r.put("respostas", new JSArray(Perguntas.pegarRespostas(getContext()).toString())); }
        catch (org.json.JSONException e) { r.put("respostas", new JSArray()); }
        call.resolve(r);
    }

    /** Mostra a pergunta agora (botão "Testar" nos Ajustes). */
    @PluginMethod
    public void testarPergunta(PluginCall call) {
        Perguntas.mostrar(getContext());
        call.resolve();
    }

    @PluginMethod
    public void testarAlarme(PluginCall call) {
        int segundos = call.getInt("segundos", 10);
        Alarmes.adiar(getContext(), 1, "Teste do Prumo", "Se está tocando, o alarme funciona.",
            System.currentTimeMillis() + segundos * 1000L);
        call.resolve();
    }

    /** O Android 14+ pode bloquear a tela cheia do alarme; diz se está liberada. */
    @PluginMethod
    public void estadoAlarme(PluginCall call) {
        JSObject r = new JSObject();
        boolean telaCheia = true;
        if (Build.VERSION.SDK_INT >= 34) {
            telaCheia = getContext().getSystemService(NotificationManager.class).canUseFullScreenIntent();
        }
        r.put("telaCheia", telaCheia);
        // Celular desbloqueado: o Android só deixa a tela do alarme abrir por cima
        // se o app puder "aparecer sobre outros apps".
        r.put("sobrepor", Build.VERSION.SDK_INT < 29 || Settings.canDrawOverlays(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void abrirAjustesTelaCheia(PluginCall call) {
        Intent i;
        if (Build.VERSION.SDK_INT >= 34) {
            i = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                Uri.parse("package:" + getContext().getPackageName()));
        } else {
            i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + getContext().getPackageName()));
        }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { getContext().startActivity(i); } catch (Exception e) { /* tela inexistente */ }
        call.resolve();
    }

    @PluginMethod
    public void abrirAjustesSobrepor(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { getContext().startActivity(i); }
        catch (Exception e) {
            try {
                getContext().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:" + getContext().getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Exception ignorado) {}
        }
        call.resolve();
    }

    /* ---------- versão nova do app ---------- */

    /** O Android só deixa um app instalar outro (aqui: a versão nova dele mesmo)
     *  depois que a pessoa liga "Permitir desta fonte" uma vez. */
    @PluginMethod
    public void podeInstalar(PluginCall call) {
        JSObject r = new JSObject();
        r.put("pode", Build.VERSION.SDK_INT < 26 || getContext().getPackageManager().canRequestPackageInstalls());
        call.resolve(r);
    }

    @PluginMethod
    public void abrirPermissaoInstalar(PluginCall call) {
        Intent i = Build.VERSION.SDK_INT >= 26
            ? new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()))
            : new Intent(Settings.ACTION_SECURITY_SETTINGS);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { getContext().startActivity(i); } catch (Exception e) { /* tela inexistente */ }
        call.resolve();
    }

    /** Baixa o APK da versão nova (só do repositório do Prumo) e abre o
     *  instalador do Android. O Android confere a assinatura: só aceita se
     *  o APK foi assinado com a mesma chave do app instalado. */
    @PluginMethod
    public void instalarAtualizacao(PluginCall call) {
        String url = call.getString("url", "");
        if (!url.startsWith("https://github.com/pimentel-code/prumo/releases/download/")) {
            call.reject("Endereço de atualização estranho; nada foi baixado.", "URL");
            return;
        }
        new Thread(() -> {
            File destino = new File(getContext().getCacheDir(), "prumo-atualizacao.apk");
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                c.setInstanceFollowRedirects(true);
                c.setConnectTimeout(20000);
                c.setReadTimeout(60000);
                if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(destino)) {
                    byte[] buf = new byte[64 * 1024];
                    for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                }
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", destino);
                Intent i = new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(i);
                call.resolve();
            } catch (Exception e) {
                call.reject("Não consegui baixar a versão nova. Confira a internet e tente de novo.", "DOWNLOAD");
            }
        }).start();
    }

    /** Abre o reconhecimento de voz do próprio Android e devolve o texto falado. */
    @PluginMethod
    public void ouvir(PluginCall call) {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR")
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "pt-BR")
            .putExtra(RecognizerIntent.EXTRA_PROMPT, "Fale o que quer anotar")
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        try {
            startActivityForResult(call, i, "aoOuvir");
        } catch (ActivityNotFoundException e) {
            call.reject("Este celular não tem reconhecimento de voz instalado.", "SEM_VOZ");
        }
    }

    @ActivityCallback
    private void aoOuvir(PluginCall call, ActivityResult resultado) {
        if (call == null) return;
        JSObject r = new JSObject();
        String texto = "";
        if (resultado.getResultCode() == Activity.RESULT_OK && resultado.getData() != null) {
            ArrayList<String> ditos = resultado.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (ditos != null && !ditos.isEmpty()) texto = ditos.get(0);
        }
        r.put("texto", texto);
        call.resolve(r);
    }

    /* ---------- Escuta direta (esfera): microfone sem a janelinha do Google ---------- */

    private SpeechRecognizer reconhecedor;

    /** Ouve pelo microfone, avisando o volume ("vozVolume") e o texto parcial ("vozParcial"). */
    @PluginMethod
    public void escutar(PluginCall call) {
        if (getPermissionState("microfone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microfone", call, "aoPermitirMicrofone");
            return;
        }
        comecarEscuta(call);
    }

    @PermissionCallback
    private void aoPermitirMicrofone(PluginCall call) {
        if (getPermissionState("microfone") == PermissionState.GRANTED) comecarEscuta(call);
        else call.reject("Sem permissão do microfone.", "SEM_PERMISSAO");
    }

    private void comecarEscuta(final PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                call.reject("Reconhecimento de voz indisponível.", "SEM_VOZ");
                return;
            }
            destruirReconhecedor();
            reconhecedor = SpeechRecognizer.createSpeechRecognizer(getContext());
            final boolean[] respondido = { false };
            reconhecedor.setRecognitionListener(new RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle b) {}
                @Override public void onBeginningOfSpeech() {}
                @Override public void onBufferReceived(byte[] b) {}
                @Override public void onEndOfSpeech() {}
                @Override public void onEvent(int tipo, Bundle b) {}

                @Override public void onRmsChanged(float rms) {
                    JSObject d = new JSObject();
                    d.put("rms", rms);
                    notifyListeners("vozVolume", d);
                }

                @Override public void onPartialResults(Bundle b) {
                    ArrayList<String> t = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if (t == null || t.isEmpty()) return;
                    JSObject d = new JSObject();
                    d.put("texto", t.get(0));
                    notifyListeners("vozParcial", d);
                }

                @Override public void onResults(Bundle b) {
                    if (respondido[0]) return;
                    respondido[0] = true;
                    ArrayList<String> t = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    JSObject r = new JSObject();
                    r.put("texto", (t != null && !t.isEmpty()) ? t.get(0) : "");
                    call.resolve(r);
                    destruirReconhecedor();
                }

                @Override public void onError(int erro) {
                    if (respondido[0]) return;
                    respondido[0] = true;
                    if (erro == SpeechRecognizer.ERROR_NO_MATCH || erro == SpeechRecognizer.ERROR_SPEECH_TIMEOUT
                            || erro == SpeechRecognizer.ERROR_CLIENT) {
                        JSObject r = new JSObject();
                        r.put("texto", "");
                        call.resolve(r);
                    } else if (erro == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                        call.reject("Sem permissão do microfone.", "SEM_PERMISSAO");
                    } else {
                        call.reject("Não consegui ouvir (erro " + erro + ").", "ERRO_VOZ");
                    }
                    destruirReconhecedor();
                }
            });
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR")
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "pt-BR")
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            reconhecedor.startListening(i);
        });
    }

    /** Toque no microfone de novo: para de ouvir e entrega o que já ouviu. */
    @PluginMethod
    public void pararEscuta(PluginCall call) {
        getActivity().runOnUiThread(() -> { if (reconhecedor != null) reconhecedor.stopListening(); });
        call.resolve();
    }

    private void destruirReconhecedor() {
        if (reconhecedor != null) {
            try { reconhecedor.destroy(); } catch (Exception e) {}
            reconhecedor = null;
        }
    }


    /* ---------- "Ei Prumo" (1.40): chamar pela voz ---------- */

    private Chamada chamadaAjuste;                        // motor só para o "ajustar à sua voz"
    private final java.util.List<float[]> ajusteExemplos = new ArrayList<>();
    private final java.util.List<float[]> ajusteParecidas = new ArrayList<>();
    private final java.util.List<Float> ajusteChances = new ArrayList<>();

    private static String hhmm(int min) { return min < 0 ? "" : String.format(java.util.Locale.ROOT, "%02d:%02d", min / 60, min % 60); }
    private static int minutos(String t) {
        if (t == null || !t.matches("\\d{1,2}:\\d{2}")) return -1;
        String[] p = t.split(":");
        return Integer.parseInt(p[0]) * 60 + Integer.parseInt(p[1]);
    }

    @PluginMethod
    public void ouvidoEstado(PluginCall call) {
        android.content.SharedPreferences p = OuvidoService.prefs(getContext());
        Ouvido.Pessoal pes = Chamada.lerPessoal(getContext());
        JSObject r = new JSObject();
        r.put("existe", Chamada.existe(getContext()));
        r.put("ligado", p.getBoolean("ligado", false));
        r.put("rodando", OuvidoService.rodando);
        r.put("situacao", OuvidoService.situacao);
        r.put("microfone", getPermissionState("microfone") == PermissionState.GRANTED);
        r.put("sobrepor", Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(getContext()));
        r.put("sensibilidade", pes.sensibilidade);
        r.put("exemplos", pes.exemplos.size());
        r.put("parecidas", pes.parecidas.size());
        r.put("enganos", pes.enganos.size());
        r.put("silencioDe", hhmm(p.getInt("silencioDe", -1)));
        r.put("silencioAte", hhmm(p.getInt("silencioAte", -1)));
        r.put("bateriaMin", p.getInt("bateriaMin", 15));
        r.put("som", p.getBoolean("som", true));
        try { r.put("estatistica", new JSObject(Estatistica.tudo(getContext()).toString())); } catch (JSONException e) { r.put("estatistica", new JSObject()); }
        call.resolve(r);
    }

    @PluginMethod
    public void ouvidoLigar(PluginCall call) {
        if (!call.getBoolean("ligar", true)) {
            OuvidoService.desligar(getContext());
            OuvidoService.prefs(getContext()).edit().putBoolean("ligado", false).apply();
            call.resolve();
            return;
        }
        if (getPermissionState("microfone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microfone", call, "aoPermitirOuvido");
            return;
        }
        ligarOuvido(call);
    }

    @PermissionCallback
    private void aoPermitirOuvido(PluginCall call) {
        if (getPermissionState("microfone") == PermissionState.GRANTED) ligarOuvido(call);
        else call.reject("Sem permissão do microfone.", "SEM_PERMISSAO");
    }

    private void ligarOuvido(PluginCall call) {
        if (!Chamada.existe(getContext())) { call.reject("O ouvido não veio nesta versão.", "SEM_OUVIDO"); return; }
        OuvidoService.prefs(getContext()).edit().putBoolean("ligado", true).putLong("pausaAte", 0).apply();
        try {
            Intent i = new Intent(getContext(), OuvidoService.class).setAction(OuvidoService.LIGAR);
            if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(i); else getContext().startService(i);
            call.resolve();
        } catch (Exception e) {
            call.reject("O Android não deixou ligar agora: " + e.getMessage(), "RECUSADO");
        }
    }

    private void avisarServico() {
        if (!OuvidoService.rodando) return;
        try { getContext().startService(new Intent(getContext(), OuvidoService.class).setAction(OuvidoService.RECARREGAR)); }
        catch (Exception ignorado) {}
    }

    @PluginMethod
    public void ouvidoAjustar(PluginCall call) {
        android.content.SharedPreferences.Editor e = OuvidoService.prefs(getContext()).edit();
        if (call.hasOption("silencioDe")) e.putInt("silencioDe", minutos(call.getString("silencioDe")));
        if (call.hasOption("silencioAte")) e.putInt("silencioAte", minutos(call.getString("silencioAte")));
        if (call.hasOption("bateriaMin")) e.putInt("bateriaMin", call.getInt("bateriaMin", 15));
        if (call.hasOption("som")) e.putBoolean("som", call.getBoolean("som", true));
        e.apply();
        if (call.hasOption("sensibilidade")) {
            Ouvido.Pessoal pes = Chamada.lerPessoal(getContext());
            pes.sensibilidade = Math.max(0f, Math.min(1f, call.getFloat("sensibilidade", 0.5f)));
            try { Chamada.salvarPessoal(getContext(), pes); } catch (Exception ex) { call.reject("Não gravou."); return; }
        }
        avisarServico();
        call.resolve();
    }

    /** Começa o "ajustar à sua voz": zera o que foi gravado nesta rodada. */
    @PluginMethod
    public void ouvidoAjusteComecar(PluginCall call) {
        ajusteExemplos.clear(); ajusteParecidas.clear(); ajusteChances.clear();
        call.resolve();
    }

    /**
     * Grava uma fala do ajuste (tipo "exemplo" = "Ei Prumo"; "parecida" = frase que NÃO é chamada).
     * Avisa o volume ("ouvidoVolume") enquanto grava. O som não é guardado: só a "impressão" (números).
     */
    @PluginMethod
    public void ouvidoGravar(PluginCall call) {
        if (getPermissionState("microfone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microfone", call, "aoPermitirGravar");
            return;
        }
        gravar(call);
    }

    @PermissionCallback
    private void aoPermitirGravar(PluginCall call) {
        if (getPermissionState("microfone") == PermissionState.GRANTED) gravar(call);
        else call.reject("Sem permissão do microfone.", "SEM_PERMISSAO");
    }

    private void gravar(PluginCall call) {
        final String tipo = call.getString("tipo", "exemplo");
        final double segundos = Math.max(1.0, Math.min(5.0, call.getDouble("segundos", 2.5)));
        new Thread(() -> {
            OuvidoService.microfoneEmprestado = true;
            EscutaActivity.emprestimo = System.currentTimeMillis();
            android.media.AudioRecord rec = null;
            try {
                Thread.sleep(OuvidoService.rodando ? 450 : 50);   // o serviço solta o microfone
                if (chamadaAjuste == null) chamadaAjuste = Chamada.carregar(getContext());
                if (chamadaAjuste == null) { call.reject("O ouvido não abriu neste celular.", "SEM_OUVIDO"); return; }
                int taxa = Ouvido.TAXA, total = (int) (taxa * segundos);
                int minBuf = android.media.AudioRecord.getMinBufferSize(taxa, android.media.AudioFormat.CHANNEL_IN_MONO, android.media.AudioFormat.ENCODING_PCM_16BIT);
                rec = new android.media.AudioRecord(android.media.MediaRecorder.AudioSource.VOICE_RECOGNITION, taxa,
                    android.media.AudioFormat.CHANNEL_IN_MONO, android.media.AudioFormat.ENCODING_PCM_16BIT, Math.max(minBuf, taxa));
                if (rec.getState() != android.media.AudioRecord.STATE_INITIALIZED) throw new IllegalStateException("microfone ocupado");
                short[] som = new short[total];
                rec.startRecording();
                int lidos = 0, maior = 0;
                while (lidos < total) {
                    int n = rec.read(som, lidos, Math.min(800, total - lidos));
                    if (n <= 0) break;
                    double e = 0;
                    for (int i = lidos; i < lidos + n; i++) { e += som[i] * (double) som[i]; maior = Math.max(maior, Math.abs(som[i])); }
                    JSObject d = new JSObject();
                    d.put("nivel", Math.min(1.0, Math.sqrt(e / n) / 6000.0));
                    notifyListeners("ouvidoVolume", d);
                    lidos += n;
                }
                rec.stop();
                Object[] res = chamadaAjuste.analisar(java.util.Arrays.copyOf(som, lidos));
                float chance = (Float) res[0];
                float[] janela = (float[]) res[1];
                JSObject r = new JSObject();
                if (janela == null || maior < 800) {
                    r.put("ok", false);
                    r.put("motivo", "baixo");
                } else if (!"parecida".equals(tipo) && chance < 0.1f) {
                    // não soou como "Ei Prumo" (outra palavra, barulho): não entra no ajuste
                    r.put("ok", false);
                    r.put("motivo", "naoReconheci");
                    r.put("chance", chance);
                } else {
                    if ("parecida".equals(tipo)) ajusteParecidas.add(janela);
                    else { ajusteExemplos.add(janela); ajusteChances.add(chance); }
                    r.put("ok", true);
                    r.put("chance", chance);
                }
                call.resolve(r);
            } catch (Exception e) {
                call.reject("Não consegui gravar: " + e.getMessage(), "ERRO_GRAVAR");
            } finally {
                if (rec != null) rec.release();
                OuvidoService.microfoneEmprestado = false;
            }
        }, "prumo-ajuste").start();
    }

    /** Fim do ajuste: guarda os "Ei Prumo" e as frases parecidas (as enganos e a sensibilidade ficam). */
    @PluginMethod
    public void ouvidoAjusteConcluir(PluginCall call) {
        if (ajusteExemplos.size() < 3) { call.reject("Faltam gravações do \"Ei Prumo\".", "POUCOS"); return; }
        Ouvido.Pessoal pes = Chamada.lerPessoal(getContext());
        pes.exemplos.clear(); pes.exemplos.addAll(ajusteExemplos);
        pes.parecidas.clear(); pes.parecidas.addAll(ajusteParecidas);
        try { Chamada.salvarPessoal(getContext(), pes); } catch (Exception e) { call.reject("Não gravou."); return; }
        float menor = 1f;
        for (float c : ajusteChances) menor = Math.min(menor, c);
        JSObject r = new JSObject();
        r.put("menor", menor);
        r.put("limite", chamadaAjuste != null ? pes.limite(chamadaAjuste.cls) : 0.75f);
        avisarServico();
        call.resolve(r);
    }

    @PluginMethod
    public void ouvidoEsquecerEnganos(PluginCall call) {
        Ouvido.Pessoal pes = Chamada.lerPessoal(getContext());
        pes.enganos.clear();
        try { Chamada.salvarPessoal(getContext(), pes); } catch (Exception e) { call.reject("Não gravou."); return; }
        avisarServico();
        call.resolve();
    }

    /** Apaga tudo o que o "Ei Prumo" guardou (ajuste à voz, enganos, números do dia). */
    @PluginMethod
    public void ouvidoApagar(PluginCall call) {
        Chamada.apagarPessoal(getContext());
        Estatistica.zerar(getContext());
        avisarServico();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        destruirReconhecedor();
    }
}
