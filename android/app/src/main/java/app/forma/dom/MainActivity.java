package app.forma.dom;

import android.os.Bundle;
import android.webkit.WebSettings;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Обязательно регистрируем кастомные Capacitor-плагины ДО super.onCreate(...)
        registerPlugin(RestTimerPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    @Override
    public void onStart() {
        super.onStart();
        // Разрешаем мгновенный запуск <video autoPlay playsInline muted> для встроенной камеры getUserMedia
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebSettings settings = getBridge().getWebView().getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setJavaScriptCanOpenWindowsAutomatically(true);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        // Когда пользователь вернулся в «Форму», автоматически убираем уведомление «Отдых завершён»
        RestTimerService.clearDoneNotification(this);
    }
}
