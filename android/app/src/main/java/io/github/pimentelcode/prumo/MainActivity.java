package io.github.pimentelcode.prumo;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    /** Ações vindas do widget e dos atalhos do ícone. */
    static final String ACAO_FALAR = "io.github.pimentelcode.prumo.FALAR";
    static final String ACAO_ANOTAR = "io.github.pimentelcode.prumo.ANOTAR";
    /** "Ei Prumo" (1.40): a fala ouvida chega para conferir e guardar (texto em prefs "pendente"). */
    static final String ACAO_TEXTO = "io.github.pimentelcode.prumo.TEXTO";
    /** Notificação do "Ei Prumo": abre os Ajustes do assunto. */
    static final String ACAO_AJUSTES_OUVIDO = "io.github.pimentelcode.prumo.AJUSTES_OUVIDO";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PrumoPlugin.class);   // alarme, voz e widget (código nativo do Prumo)
        super.onCreate(savedInstanceState);
        guardarPedido(getIntent());
    }

    /** O app já estava aberto (launchMode singleTask): o pedido chega aqui. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        guardarPedido(intent);
    }

    /** Fica guardado até o JavaScript buscar (acaoPendente), na abertura ou ao voltar do fundo. */
    private void guardarPedido(Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        if (ACAO_FALAR.equals(intent.getAction())) PrumoPlugin.pedido = "falar";
        else if (ACAO_ANOTAR.equals(intent.getAction())) PrumoPlugin.pedido = "anotar";
        else if (ACAO_TEXTO.equals(intent.getAction())) PrumoPlugin.pedido = "texto";
        else if (ACAO_AJUSTES_OUVIDO.equals(intent.getAction())) PrumoPlugin.pedido = "ajustes-ouvido";
    }

    /** "Ei Prumo": depois de reiniciar o celular, volta a ouvir assim que o Prumo é aberto. */
    @Override
    public void onResume() {
        super.onResume();
        OuvidoService.religarSePreciso(this);
    }
}
