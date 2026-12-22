package io.github.pimentelcode.prumo;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.ArrayList;

/**
 * Tela de escuta do "Ei Prumo": aparece por cima de tudo (até do bloqueio), ouve o que a
 * pessoa quer anotar e entrega o texto ao Prumo.
 *
 * Privacidade com o celular BLOQUEADO: esta tela não mostra nada da agenda nem dos gastos.
 * Ela só ouve; para GUARDAR, o Android pede o desbloqueio, e só então o Prumo abre com a
 * confirmação de sempre. Se a pessoa não desbloquear, o texto espera a próxima abertura.
 */
public class EscutaActivity extends Activity {
    static volatile long emprestimo = 0;
    static volatile boolean aberta = false;

    private SpeechRecognizer reconhecedor;
    private TextView titulo, parcial, dica;
    private LinearLayout botoes;
    private final Handler h = new Handler(Looper.getMainLooper());
    private boolean entregue = false;

    @Override
    protected void onCreate(Bundle salvo) {
        super.onCreate(salvo);
        aberta = true;
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(0xFF5A74F8);
        getWindow().setNavigationBarColor(0xFFF98A4E);

        LinearLayout tela = new LinearLayout(this);
        tela.setOrientation(LinearLayout.VERTICAL);
        tela.setGravity(Gravity.CENTER);
        tela.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
            new int[] { 0xFF5A74F8, 0xFF8B5CF6, 0xFFEC4899, 0xFFF98A4E }));
        int m = dp(28);
        tela.setPadding(m, m, m, m);
        titulo = texto("Pode falar…", 32, true);
        parcial = texto("", 22, false);
        dica = texto("Ex.: dentista amanhã às 15h · gasolina 50", 15, false);
        dica.setAlpha(0.85f);
        tela.addView(titulo);
        tela.addView(parcial);
        tela.addView(dica);

        botoes = new LinearLayout(this);
        botoes.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(58));
        lp.topMargin = dp(14);
        Button naoChamei = botao("Não chamei", Color.TRANSPARENT, Color.WHITE);
        naoChamei.setOnClickListener(v -> naoChamei());
        Button cancelar = botao("Cancelar", Color.WHITE, 0xFFB83A8E);
        cancelar.setOnClickListener(v -> fechar());
        LinearLayout.LayoutParams lpTopo = new LinearLayout.LayoutParams(lp);
        lpTopo.topMargin = dp(48);
        botoes.addView(naoChamei, lpTopo);
        botoes.addView(cancelar, lp);
        tela.addView(botoes, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        setContentView(tela);

        // Espera o bipe terminar antes de abrir o microfone.
        h.postDelayed(this::escutar, 350);
    }

    private void escutar() {
        if (isFinishing()) return;
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            titulo.setText("Este celular não tem reconhecimento de voz");
            h.postDelayed(this::fechar, 2500);
            return;
        }
        reconhecedor = SpeechRecognizer.createSpeechRecognizer(this);
        reconhecedor.setRecognitionListener(new RecognitionListener() {
            @Override public void onReadyForSpeech(Bundle b) {}
            @Override public void onBeginningOfSpeech() { dica.setText(""); }
            @Override public void onRmsChanged(float rms) {
                float s = 1f + Math.max(0, Math.min(rms, 10)) / 60f;
                titulo.setScaleX(s); titulo.setScaleY(s);
            }
            @Override public void onBufferReceived(byte[] b) {}
            @Override public void onEndOfSpeech() { titulo.setText("Entendendo…"); }
            @Override public void onEvent(int t, Bundle b) {}
            @Override public void onPartialResults(Bundle b) {
                ArrayList<String> t = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (t != null && !t.isEmpty()) parcial.setText(t.get(0));
            }
            @Override public void onResults(Bundle b) {
                ArrayList<String> t = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                String texto = (t != null && !t.isEmpty()) ? t.get(0).trim() : "";
                if (texto.isEmpty()) semFala(); else entregar(texto);
            }
            @Override public void onError(int erro) {
                if (erro == SpeechRecognizer.ERROR_NO_MATCH || erro == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) semFala();
                else {
                    titulo.setText("Não consegui ouvir (erro " + erro + ")");
                    h.postDelayed(EscutaActivity.this::fechar, 2500);
                }
            }
        });
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR")
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "pt-BR")
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        try { reconhecedor.startListening(i); }
        catch (Exception e) { titulo.setText("Não consegui ouvir"); h.postDelayed(this::fechar, 2000); }
    }

    /** Ninguém falou depois do "Ei Prumo": talvez tenha disparado à toa. Some sem alarde. */
    private void semFala() {
        Estatistica.anotar(this, "semFala");
        titulo.setText("Não ouvi nada");
        dica.setText("Se o Prumo abriu sem você chamar, toque em “Não chamei”.");
        h.postDelayed(this::fechar, 4000);
    }

    private void entregar(String texto) {
        entregue = true;
        Estatistica.anotar(this, "fala");
        titulo.setScaleX(1); titulo.setScaleY(1);
        parcial.setText("“" + texto + "”");
        // Guarda primeiro: se a pessoa não desbloquear, o Prumo mostra na próxima abertura.
        OuvidoService.prefs(this).edit().putString("pendente", texto)
            .putLong("pendenteQuando", System.currentTimeMillis()).apply();
        KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
        if (km != null && km.isKeyguardLocked() && Build.VERSION.SDK_INT >= 26) {
            titulo.setText("Entendi");
            dica.setText("Desbloqueie o celular para conferir e guardar.");
            botoes.setVisibility(LinearLayout.GONE);
            km.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
                @Override public void onDismissSucceeded() { abrirPrumo(); }
                @Override public void onDismissCancelled() { fechar(); }
                @Override public void onDismissError() { fechar(); }
            });
        } else {
            abrirPrumo();
        }
    }

    private void abrirPrumo() {
        startActivity(new Intent(this, MainActivity.class).setAction(MainActivity.ACAO_TEXTO)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP));
        fechar();
    }

    private void naoChamei() {
        // O motor guarda aquele som como "não é chamada" e não dispara mais com ele.
        try { startService(new Intent(this, OuvidoService.class).setAction(OuvidoService.ENGANO)); } catch (Exception ignorado) {}
        fechar();
    }

    private void fechar() {
        if (reconhecedor != null) { try { reconhecedor.destroy(); } catch (Exception ignorado) {} reconhecedor = null; }
        aberta = false;
        OuvidoService.microfoneEmprestado = false;
        if (!isFinishing()) finish();
    }

    @Override protected void onDestroy() {
        h.removeCallbacksAndMessages(null);
        if (reconhecedor != null) { try { reconhecedor.destroy(); } catch (Exception ignorado) {} reconhecedor = null; }
        aberta = false;
        OuvidoService.microfoneEmprestado = false;
        super.onDestroy();
    }

    @Override public void onBackPressed() { fechar(); }

    private TextView texto(String s, int sp, boolean negrito) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextColor(Color.WHITE);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setGravity(Gravity.CENTER);
        if (negrito) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(0, dp(8), 0, dp(8));
        return t;
    }

    private Button botao(String s, int fundo, int cor) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 19);
        b.setTextColor(cor);
        GradientDrawable g = new GradientDrawable();
        g.setColor(fundo);
        g.setCornerRadius(dp(18));
        g.setStroke(dp(2), Color.WHITE);
        b.setBackground(g);
        return b;
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
}
