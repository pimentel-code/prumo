package io.github.pimentelcode.prumo;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Hora de perguntar "Precisa anotar alguma coisa?" e a resposta escrita na notificação. */
public class PerguntaReceiver extends BroadcastReceiver {
    static final String PERGUNTAR = "io.github.pimentelcode.prumo.PERGUNTAR";
    static final String RESPONDER = "io.github.pimentelcode.prumo.PERGUNTA_RESPONDER";

    @Override
    public void onReceive(Context c, Intent i) {
        String acao = i.getAction();
        if (PERGUNTAR.equals(acao)) Perguntas.tocou(c);
        else if (RESPONDER.equals(acao)) Perguntas.respondeu(c, i);
    }
}
