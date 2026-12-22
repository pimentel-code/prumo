package io.github.pimentelcode.prumo;

import android.content.Context;
import android.content.SharedPreferences;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Contas do "Ei Prumo" por dia, para a tela "O que ele ouviu" nos Ajustes:
 * disparos, falas entregues, "não chamei", sem fala, minutos ouvindo e a cobertura
 * (quanto do tempo o som chegou de verdade — prova de que ouve com a tela apagada).
 * Guarda só os últimos 7 dias. Nenhum som é guardado aqui: só números.
 */
final class Estatistica {
    private Estatistica() {}

    private static String hoje() { return new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date()); }

    private static synchronized JSONObject ler(Context c) {
        try { return new JSONObject(OuvidoService.prefs(c).getString("estatistica", "{}")); }
        catch (JSONException e) { return new JSONObject(); }
    }

    private static synchronized void gravar(Context c, JSONObject o) {
        // só os 7 dias mais recentes
        java.util.List<String> dias = new java.util.ArrayList<>();
        java.util.Iterator<String> it = o.keys();
        while (it.hasNext()) dias.add(it.next());
        java.util.Collections.sort(dias);
        while (dias.size() > 7) o.remove(dias.remove(0));
        OuvidoService.prefs(c).edit().putString("estatistica", o.toString()).apply();
    }

    static synchronized void anotar(Context c, String chave) {
        try {
            JSONObject o = ler(c);
            JSONObject d = o.optJSONObject(hoje());
            if (d == null) d = new JSONObject();
            d.put(chave, d.optInt(chave, 0) + 1);
            o.put(hoje(), d);
            gravar(c, o);
        } catch (JSONException ignorado) {}
    }

    /** Um minuto ouvindo: soma o minuto e quanto do som chegou (0 a 1). */
    static synchronized void minuto(Context c, double cobertura) {
        try {
            JSONObject o = ler(c);
            JSONObject d = o.optJSONObject(hoje());
            if (d == null) d = new JSONObject();
            d.put("minutos", d.optInt("minutos", 0) + 1);
            d.put("cobertura", d.optDouble("cobertura", 0) + Math.min(1, cobertura));
            o.put(hoje(), d);
            gravar(c, o);
        } catch (JSONException ignorado) {}
    }

    static JSONObject tudo(Context c) { return ler(c); }

    static void zerar(Context c) {
        SharedPreferences.Editor e = OuvidoService.prefs(c).edit();
        e.remove("estatistica").apply();
    }
}
