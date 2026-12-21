package io.github.pimentelcode.prumo;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import androidx.core.app.NotificationCompat;
import androidx.core.app.RemoteInput;
import java.util.Calendar;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** "Precisa anotar alguma coisa?" (1.34, pedido dele em 20/12/2026: "tenho dificuldade de
 *  até abrir o aplicativo para anotar, principalmente logo depois de um gasto").
 *
 *  Duas formas, que podem andar juntas:
 *   - PERGUNTA nos horários escolhidos (ex.: 12:30 e 20:00). Não pergunta se ele anotou
 *     alguma coisa pouco antes (o app manda a hora do último registro).
 *   - BARRA: a mesma pergunta fica sempre na barra de notificações, em silêncio.
 *
 *  Em ambas dá para ESCREVER A RESPOSTA NA PRÓPRIA NOTIFICAÇÃO ("uber 25"), sem abrir o
 *  app. O Android não roda o JavaScript com o app fechado, então a resposta fica guardada
 *  aqui (com a hora em que foi escrita) e o app a transforma em lançamento ao abrir
 *  (pegarRespostas). Há também o botão "Falar", que abre o app já ouvindo. */
public final class Perguntas {
    static final String CANAL = "perguntas", CANAL_BARRA = "anotar_rapido";
    static final int ID = 7301, ID_BARRA = 7302;
    static final String CHAVE_TEXTO = "texto";
    private static final String PREFS = "prumo_perguntas", CFG = "config", RESPOSTAS = "respostas";

    private Perguntas() {}

    private static JSONObject config(Context c) {
        try { return new JSONObject(c.getSharedPreferences(PREFS, 0).getString(CFG, "{}")); }
        catch (JSONException e) { return new JSONObject(); }
    }

    private static JSONArray respostas(Context c) {
        try { return new JSONArray(c.getSharedPreferences(PREFS, 0).getString(RESPOSTAS, "[]")); }
        catch (JSONException e) { return new JSONArray(); }
    }

    /** O app manda a configuração inteira: { ligado, horas: ["12:30"], barra, ultimo, pular }. */
    static synchronized void definir(Context c, JSONObject cfg) {
        c.getSharedPreferences(PREFS, 0).edit().putString(CFG, cfg.toString()).apply();
        agendarProxima(c);
        atualizarBarra(c, null);
    }

    /** O app abriu: entrega o que foi respondido e tira a pergunta da barra (já está no app). */
    static synchronized JSONArray pegarRespostas(Context c) {
        JSONArray r = respostas(c);
        c.getSharedPreferences(PREFS, 0).edit().putString(RESPOSTAS, "[]").apply();
        c.getSystemService(NotificationManager.class).cancel(ID);
        return r;
    }

    private static PendingIntent disparo(Context c) {
        Intent i = new Intent(c, PerguntaReceiver.class).setAction(PerguntaReceiver.PERGUNTAR);
        return PendingIntent.getBroadcast(c, ID, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Marca a próxima pergunta (só uma de cada vez; ao tocar, marca a seguinte). */
    static synchronized void agendarProxima(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        am.cancel(disparo(c));
        JSONObject cfg = config(c);
        JSONArray horas = cfg.optJSONArray("horas");
        if (!cfg.optBoolean("ligado") || horas == null || horas.length() == 0) return;
        long agora = System.currentTimeMillis(), melhor = Long.MAX_VALUE;
        for (int d = 0; d <= 1; d++) {
            for (int k = 0; k < horas.length(); k++) {
                String[] hm = horas.optString(k, "").split(":");
                if (hm.length != 2) continue;
                Calendar cal = Calendar.getInstance();
                cal.add(Calendar.DAY_OF_MONTH, d);
                try {
                    cal.set(Calendar.HOUR_OF_DAY, Integer.parseInt(hm[0]));
                    cal.set(Calendar.MINUTE, Integer.parseInt(hm[1]));
                } catch (NumberFormatException e) { continue; }
                cal.set(Calendar.SECOND, 0);
                cal.set(Calendar.MILLISECOND, 0);
                long t = cal.getTimeInMillis();
                if (t > agora + 5000 && t < melhor) melhor = t;
            }
        }
        if (melhor == Long.MAX_VALUE) return;
        try {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, melhor, disparo(c));
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, melhor, disparo(c));
        }
    }

    /** Chegou um dos horários. */
    static synchronized void tocou(Context c) {
        JSONObject cfg = config(c);
        long agora = System.currentTimeMillis();
        boolean anotouHaPouco = agora - cfg.optLong("ultimo", 0) < cfg.optLong("pular", 0);
        if (cfg.optBoolean("ligado") && !anotouHaPouco) mostrar(c);
        agendarProxima(c);
    }

    private static void canais(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CANAL) == null) {
            NotificationChannel ch = new NotificationChannel(CANAL, "Perguntar se precisa anotar", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("Nos horários escolhidos, pergunta se você gastou ou precisa anotar algo");
            nm.createNotificationChannel(ch);
        }
        if (nm.getNotificationChannel(CANAL_BARRA) == null) {
            NotificationChannel ch = new NotificationChannel(CANAL_BARRA, "Anotar rápido (fica na barra)", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Deixa a pergunta sempre na barra, sem som");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
    }

    /** A notificação com "Responder" (campo de texto) e "Falar". */
    private static NotificationCompat.Builder montar(Context c, String canal, int id, boolean barra) {
        canais(c);
        Intent responder = new Intent(c, PerguntaReceiver.class).setAction(PerguntaReceiver.RESPONDER).putExtra("barra", barra);
        // MUTABLE é obrigatório aqui: o Android escreve o texto digitado dentro deste pedido.
        PendingIntent piResp = PendingIntent.getBroadcast(c, id, responder,
            PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0));
        RemoteInput campo = new RemoteInput.Builder(CHAVE_TEXTO).setLabel("Ex.: uber 25 · almoço 30 no ifood").build();
        NotificationCompat.Action acaoResp = new NotificationCompat.Action.Builder(0, "Responder", piResp)
            .addRemoteInput(campo).setAllowGeneratedReplies(false).build();

        Intent falar = new Intent(c, MainActivity.class).setAction(MainActivity.ACAO_FALAR)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Intent anotar = new Intent(c, MainActivity.class).setAction(MainActivity.ACAO_ANOTAR)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);

        return new NotificationCompat.Builder(c, canal)
            .setSmallIcon(R.drawable.ic_stat_prumo)
            .setContentTitle("Precisa anotar alguma coisa?")
            .setContentText("Gastou com algo? Responda aqui mesmo.")
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setContentIntent(PendingIntent.getActivity(c, id * 10 + 1, anotar, PendingIntent.FLAG_IMMUTABLE))
            .addAction(acaoResp)
            .addAction(0, "Falar", PendingIntent.getActivity(c, id * 10 + 2, falar, PendingIntent.FLAG_IMMUTABLE));
    }

    static void mostrar(Context c) {
        NotificationCompat.Builder b = montar(c, CANAL, ID, false)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .setTimeoutAfter(2 * 60 * 60 * 1000L);                 // some sozinha em 2 horas
        c.getSystemService(NotificationManager.class).notify(ID, b.build());
    }

    /** Liga/desliga a pergunta fixa na barra. "recado" = o que acabou de ser anotado. */
    static synchronized void atualizarBarra(Context c, String recado) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (!config(c).optBoolean("barra")) { nm.cancel(ID_BARRA); return; }
        NotificationCompat.Builder b = montar(c, CANAL_BARRA, ID_BARRA, true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setOngoing(true)
            .setSilent(true)
            .setShowWhen(false);
        if (recado != null) b.setContentText("✓ Anotado: " + recado);
        nm.notify(ID_BARRA, b.build());
    }

    /** Ele escreveu na notificação: guarda para o app e mostra que anotou. */
    static synchronized void respondeu(Context c, Intent i) {
        Bundle r = RemoteInput.getResultsFromIntent(i);
        CharSequence cs = r == null ? null : r.getCharSequence(CHAVE_TEXTO);
        String texto = cs == null ? "" : cs.toString().trim();
        boolean barra = i.getBooleanExtra("barra", false);
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (texto.isEmpty()) {                                     // nada escrito: só tira o "carregando"
            if (barra) atualizarBarra(c, null); else nm.cancel(ID);
            return;
        }
        long agora = System.currentTimeMillis();
        JSONArray lista = respostas(c);
        try { lista.put(new JSONObject().put("texto", texto).put("quando", agora)); } catch (JSONException ignorado) {}
        JSONObject cfg = config(c);
        try { cfg.put("ultimo", agora); } catch (JSONException ignorado) {}
        c.getSharedPreferences(PREFS, 0).edit()
            .putString(RESPOSTAS, lista.toString()).putString(CFG, cfg.toString()).apply();

        if (barra) { atualizarBarra(c, texto); return; }
        // O Android exige atualizar a notificação depois da resposta (senão fica "carregando").
        canais(c);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CANAL)
            .setSmallIcon(R.drawable.ic_stat_prumo)
            .setContentTitle("✓ Anotado: " + texto)
            .setContentText("Entra no Prumo quando você abrir")
            .setSilent(true)
            .setOnlyAlertOnce(true)
            .setAutoCancel(true)
            .setTimeoutAfter(6000);
        nm.notify(ID, b.build());
    }

    /** Depois de reiniciar o celular o Android esquece: marca de novo e repõe a da barra. */
    static void reagendar(Context c) {
        agendarProxima(c);
        atualizarBarra(c, null);
    }
}
