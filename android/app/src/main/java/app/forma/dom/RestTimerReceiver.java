package app.forma.dom;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Приёмник нажатий на кнопки шторки уведомлений («+15 сек», «Сброс»)
 * и будильника завершения отдыха в Doze-режиме.
 */
public class RestTimerReceiver extends BroadcastReceiver {

    public static final String ACTION_ADD_15 = "app.forma.dom.ACTION_REST_ADD_15";
    public static final String ACTION_STOP = "app.forma.dom.ACTION_REST_STOP";
    public static final String ACTION_FINISH = "app.forma.dom.ACTION_REST_FINISH";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (action == null) return;

        if (ACTION_ADD_15.equals(action)) {
            RestTimerService.addTimeDelta(context, 15, "added");
        } else if (ACTION_STOP.equals(action)) {
            RestTimerService.stopTimer(context, "stopped");
        } else if (ACTION_FINISH.equals(action)) {
            RestTimerService.completeFromReceiver(context);
        }
    }
}
