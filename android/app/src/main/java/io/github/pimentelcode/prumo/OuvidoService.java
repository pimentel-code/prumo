package io.github.pimentelcode.prumo;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.ToneGenerator;
import android.os.BatteryManager;
import android.os.Build;
import android.os.IBinder;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import java.util.Calendar;

/**
 * "Ei Prumo" (1.40): fica ouvindo o microfone e, quando o motor (Chamada) reconhece a
 * chamada, abre a tela de escuta (EscutaActivity) para a pessoa dizer o que quer anotar.
 *
 * Regras do Android que moldam este serviço:
 *  - tem de mostrar uma notificação fixa enquanto ouve (e o ícone do microfone fica aceso);
 *  - só pode ser LIGADO com o Prumo aberto na tela. Depois de reiniciar o celular, volta a
 *    ouvir quando a pessoa abrir o Prumo uma vez (MainActivity.onResume religa).
 *
 * Nada é gravado nem enviado: o som passa pelo motor em pedaços de 40 ms e é descartado.
 */
public class OuvidoService extends Service {
    static final String LIGAR = "io.github.pimentelcode.prumo.OUVIDO_LIGAR";
    static final String DESLIGAR = "io.github.pimentelcode.prumo.OUVIDO_DESLIGAR";
    static final String PAUSAR_1H = "io.github.pimentelcode.prumo.OUVIDO_PAUSAR";
    static final String RETOMAR = "io.github.pimentelcode.prumo.OUVIDO_RETOMAR";
    static final String ENGANO = "io.github.pimentelcode.prumo.OUVIDO_ENGANO";
    static final String RECARREGAR = "io.github.pimentelcode.prumo.OUVIDO_RECARREGAR";
    static final String CANAL = "ouvido", CANAL_CHAMADA = "ouvido_chamada";
    static final int ID = 7401;
    static final String PREFS = "prumo_ouvido";

    /** Outro pedaço do app está usando o microfone (escuta, treino): o serviço solta o microfone. */
    static volatile boolean microfoneEmprestado = false;
    static volatile boolean rodando = false;
    /** Situação atual, para os Ajustes: "ouvindo", "pausado", "bateria", "silencio", "ligacao", "sem-microfone", "sem-voz". */
    static volatile String situacao = "desligado";

    private Thread fio;
    private volatile boolean parar = false;
    private volatile Chamada chamada;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, 0); }

    /** Liga o serviço, se a pessoa deixou ligado e já ensinou a voz. Só funciona com o app na tela. */
    static void religarSePreciso(Context c) {
        if (!prefs(c).getBoolean("ligado", false) || rodando || !Chamada.existe(c)) return;
        try {
            Intent i = new Intent(c, OuvidoService.class).setAction(LIGAR);
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
        } catch (Exception e) {
            // Android recusou (app fora da tela): fica para a próxima abertura.
            Estatistica.anotar(c, "recusado");
        }
    }

    static void desligar(Context c) {
        try { c.startService(new Intent(c, OuvidoService.class).setAction(DESLIGAR)); } catch (Exception ignorado) {}
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String acao = intent == null ? LIGAR : String.valueOf(intent.getAction());
        if (DESLIGAR.equals(acao)) {
            prefs(this).edit().putBoolean("ligado", false).apply();
            pararTudo();
            return START_NOT_STICKY;
        }
        if (PAUSAR_1H.equals(acao)) {
            prefs(this).edit().putLong("pausaAte", System.currentTimeMillis() + 3600_000L).apply();
            mostrarNotificacao();
            return START_STICKY;
        }
        if (RETOMAR.equals(acao)) {
            prefs(this).edit().putLong("pausaAte", 0).apply();
            mostrarNotificacao();
            return START_STICKY;
        }
        if (ENGANO.equals(acao)) {
            if (chamada != null) chamada.aprenderEngano(this);
            Estatistica.anotar(this, "engano");
            return START_STICKY;
        }
        if (RECARREGAR.equals(acao)) {
            if (chamada != null) chamada.recarregarPessoal(this);
            return START_STICKY;
        }
        // LIGAR
        if (chamada == null) chamada = Chamada.carregar(this);
        else chamada.recarregarPessoal(this);
        if (chamada == null) { pararTudo(); return START_NOT_STICKY; }
        prefs(this).edit().putBoolean("ligado", true).apply();
        try {
            ServiceCompat.startForeground(this, ID, notificacao(),
                Build.VERSION.SDK_INT >= 30 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE : 0);
        } catch (Exception e) {
            // Sem permissão do microfone ou ligado com o app fora da tela.
            situacao = "sem-microfone";
            Estatistica.anotar(this, "recusado");
            pararTudo();
            return START_NOT_STICKY;
        }
        rodando = true;
        if (fio == null || !fio.isAlive()) {
            parar = false;
            fio = new Thread(this::ouvir, "prumo-ouvido");
            fio.setPriority(Thread.NORM_PRIORITY - 1);
            fio.start();
        }
        return START_STICKY;
    }

    private void pararTudo() {
        parar = true;
        rodando = false;
        situacao = "desligado";
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override public void onDestroy() {
        parar = true;
        rodando = false;
        if (!"sem-microfone".equals(situacao)) situacao = "desligado";
        super.onDestroy();
    }

    /* ------------------------------------------------------------------ */

    /** Por que não está ouvindo agora (ou null se está tudo certo para ouvir). */
    private String motivoPausa() {
        SharedPreferences p = prefs(this);
        if (p.getLong("pausaAte", 0) > System.currentTimeMillis()) return "pausado";
        if (microfoneEmprestado) {
            // segurança: se quem pegou o microfone sumiu sem devolver, retoma em 30 s
            if (!EscutaActivity.aberta && System.currentTimeMillis() - EscutaActivity.emprestimo > 30_000) microfoneEmprestado = false;
            else return "emprestado";
        }
        AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
        int modo = am.getMode();
        if (modo == AudioManager.MODE_IN_CALL || modo == AudioManager.MODE_IN_COMMUNICATION || modo == AudioManager.MODE_RINGTONE)
            return "ligacao";
        int minBateria = p.getInt("bateriaMin", 15);
        if (minBateria > 0) {
            Intent b = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (b != null) {
                int nivel = b.getIntExtra(BatteryManager.EXTRA_LEVEL, 100), escala = b.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
                boolean carregando = b.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0;
                if (!carregando && nivel * 100 / Math.max(escala, 1) < minBateria) return "bateria";
            }
        }
        int de = p.getInt("silencioDe", -1), ate = p.getInt("silencioAte", -1);   // minutos do dia
        if (de >= 0 && ate >= 0 && de != ate) {
            Calendar c = Calendar.getInstance();
            int agora = c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE);
            boolean dentro = de < ate ? (agora >= de && agora < ate) : (agora >= de || agora < ate);
            if (dentro) return "silencio";
        }
        return null;
    }

    private void ouvir() {
        final int taxa = Ouvido.TAXA;
        final int pedaco = 640;                                  // 40 ms
        int minBuf = AudioRecord.getMinBufferSize(taxa, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        short[] buf = new short[pedaco];
        AudioRecord rec = null;
        String ultimaSituacao = "";
        long ultimoConfere = 0, inicioMinuto = System.currentTimeMillis(), amostrasNoMinuto = 0;
        while (!parar) {
            long agora = System.currentTimeMillis();
            String pausa = null;
            if (agora - ultimoConfere > 5000 || microfoneEmprestado || rec == null) {
                pausa = motivoPausa();
                ultimoConfere = agora;
            }
            if (pausa != null) {
                if (rec != null) { try { rec.stop(); } catch (Exception ignorado) {} rec.release(); rec = null; }
                situacao = pausa;
                if (!pausa.equals(ultimaSituacao)) { ultimaSituacao = pausa; mostrarNotificacao(); }
                dormir(pausa.equals("emprestado") ? 300 : 3000);
                continue;
            }
            if (rec == null) {
                try {
                    rec = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, taxa,
                        AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(minBuf, taxa));
                    if (rec.getState() != AudioRecord.STATE_INITIALIZED) throw new IllegalStateException();
                    rec.startRecording();
                } catch (Exception e) {
                    if (rec != null) rec.release();
                    rec = null;
                    situacao = "sem-microfone";
                    if (!situacao.equals(ultimaSituacao)) { ultimaSituacao = situacao; mostrarNotificacao(); }
                    dormir(5000);
                    continue;
                }
                chamada.recomecar();
            }
            int n = rec.read(buf, 0, pedaco);
            if (n <= 0) { dormir(50); continue; }
            situacao = "ouvindo";
            if (!situacao.equals(ultimaSituacao)) { ultimaSituacao = situacao; mostrarNotificacao(); }
            amostrasNoMinuto += n;
            if (agora - inicioMinuto >= 60_000) {
                // Cobertura: quanto do tempo o som chegou de fato (prova de que ouve com a tela apagada).
                Estatistica.minuto(this, amostrasNoMinuto / (double) (taxa * 60));
                inicioMinuto = agora;
                amostrasNoMinuto = 0;
            }
            if (chamada.ouvir(buf, n)) {
                // Solta o microfone para a tela de escuta e chama a pessoa.
                try { rec.stop(); } catch (Exception ignorado) {}
                rec.release();
                rec = null;
                Estatistica.anotar(this, "disparo");
                avisarEAbrir();
            }
        }
        if (rec != null) { try { rec.stop(); } catch (Exception ignorado) {} rec.release(); }
    }

    private void avisarEAbrir() {
        microfoneEmprestado = true;           // a escuta devolve ao terminar (ou em 20 s, por segurança)
        EscutaActivity.emprestimo = System.currentTimeMillis();
        try {
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v != null) {
                if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(60, VibrationEffect.DEFAULT_AMPLITUDE));
                else v.vibrate(60);
            }
            if (prefs(this).getBoolean("som", true)) {
                ToneGenerator t = new ToneGenerator(AudioManager.STREAM_NOTIFICATION, 60);
                t.startTone(ToneGenerator.TONE_PROP_BEEP, 120);
                new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(t::release, 400);
            }
        } catch (Exception ignorado) {}
        Intent tela = new Intent(this, EscutaActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION);
        boolean abriu = false;
        // Com "aparecer sobre outros apps" liberado, o Android deixa abrir a tela de qualquer lugar.
        if (Build.VERSION.SDK_INT < 29 || Settings.canDrawOverlays(this)) {
            try { startActivity(tela); abriu = true; } catch (Exception ignorado) {}
        }
        if (!abriu) {
            // Reserva: notificação de tela cheia (abre sozinha com o celular bloqueado).
            PendingIntent pi = PendingIntent.getActivity(this, 2, tela, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CANAL_CHAMADA) == null) {
                NotificationChannel ch = new NotificationChannel(CANAL_CHAMADA, "Quando você chama “Ei Prumo”", NotificationManager.IMPORTANCE_HIGH);
                ch.setSound(null, null);
                nm.createNotificationChannel(ch);
            }
            Notification n = new NotificationCompat.Builder(this, CANAL_CHAMADA)
                .setSmallIcon(R.drawable.ic_stat_prumo)
                .setContentTitle("Ei Prumo! Toque para falar")
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setAutoCancel(true)
                .setTimeoutAfter(15000)
                .setContentIntent(pi)
                .setFullScreenIntent(pi, true)
                .build();
            nm.notify(ID + 1, n);
        }
    }

    private static void dormir(long ms) { try { Thread.sleep(ms); } catch (InterruptedException ignorado) {} }

    /* ------------------------------------------------------------------ */

    private void mostrarNotificacao() {
        try { getSystemService(NotificationManager.class).notify(ID, notificacao()); } catch (Exception ignorado) {}
    }

    private Notification notificacao() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CANAL) == null) {
            NotificationChannel ch = new NotificationChannel(CANAL, "Ouvindo “Ei Prumo”", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Aviso fixo exigido pelo Android enquanto o Prumo espera você chamar.");
            ch.setShowBadge(false);
            ch.setSound(null, null);
            nm.createNotificationChannel(ch);
        }
        String texto;
        switch (situacao) {
            case "pausado": texto = "Pausado por 1 hora"; break;
            case "bateria": texto = "Pausado: bateria fraca"; break;
            case "silencio": texto = "Pausado: horário de silêncio"; break;
            case "ligacao": texto = "Pausado durante a ligação"; break;
            case "sem-microfone": texto = "Sem acesso ao microfone"; break;
            case "emprestado": texto = "Ouvindo o que você quer anotar"; break;
            default: texto = "Diga “Ei Prumo” para anotar"; break;
        }
        Intent abrir = new Intent(this, MainActivity.class).setAction(MainActivity.ACAO_AJUSTES_OUVIDO)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent piAbrir = PendingIntent.getActivity(this, 0, abrir, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        boolean pausado = "pausado".equals(situacao);
        PendingIntent piPausa = PendingIntent.getService(this, 1,
            new Intent(this, OuvidoService.class).setAction(pausado ? RETOMAR : PAUSAR_1H),
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent piDesligar = PendingIntent.getService(this, 3,
            new Intent(this, OuvidoService.class).setAction(DESLIGAR), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new NotificationCompat.Builder(this, CANAL)
            .setSmallIcon(R.drawable.ic_stat_prumo)
            .setContentTitle("Prumo")
            .setContentText(texto)
            .setOngoing(true)
            .setSilent(true)
            .setShowWhen(false)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(piAbrir)
            .addAction(0, pausado ? "Voltar a ouvir" : "Pausar 1 hora", piPausa)
            .addAction(0, "Desligar", piDesligar)
            .build();
    }
}
