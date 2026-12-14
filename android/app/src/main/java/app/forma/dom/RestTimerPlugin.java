package app.forma.dom;

import android.Manifest;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Нативный Capacitor-плагин «RestTimer» для управления системным таймером отдыха в шторке Android.
 */
@CapacitorPlugin(
    name = "RestTimer",
    permissions = {
        @Permission(
            alias = "notifications",
            strings = { Manifest.permission.POST_NOTIFICATIONS }
        )
    }
)
public class RestTimerPlugin extends Plugin {

    private long pendingEndTimeMs = 0L;
    private int pendingDurationSec = 0;
    private String pendingExerciseName = "";
    private String pendingNextSetLabel = "";
    private boolean hasPendingStart = false;

    @Override
    public void load() {
        super.load();
        RestTimerService.setStateListener((reason, running, endTimeMs, durationSec, exerciseName, nextSetLabel, finished) -> {
            JSObject payload = buildStatePayload(reason, running, endTimeMs, durationSec, exerciseName, nextSetLabel, finished);
            notifyListeners("timerStateChange", payload);
        });
    }

    @Override
    protected void handleOnDestroy() {
        RestTimerService.setStateListener(null);
        super.handleOnDestroy();
    }

    private JSObject buildStatePayload(
        String reason,
        boolean running,
        long endTimeMs,
        int durationSec,
        String exerciseName,
        String nextSetLabel,
        boolean finished
    ) {
        long now = System.currentTimeMillis();
        int remainingSec = running && endTimeMs > now
            ? (int) Math.ceil((endTimeMs - now) / 1000.0)
            : 0;
        JSObject obj = new JSObject();
        obj.put("reason", reason);
        obj.put("running", running);
        obj.put("endTimeMs", endTimeMs);
        obj.put("remainingSec", remainingSec);
        obj.put("durationSec", durationSec);
        obj.put("exerciseName", exerciseName != null ? exerciseName : "");
        obj.put("nextSetLabel", nextSetLabel != null ? nextSetLabel : "");
        obj.put("finished", finished);
        return obj;
    }

    @PluginMethod
    public void ensurePermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        hasPendingStart = false;
        requestPermissionForAlias("notifications", call, "notificationsPermsCallback");
    }

    @PluginMethod
    public void start(PluginCall call) {
        Long endTimeObj = call.getLong("endTimeMs");
        int durationSec = call.getInt("durationSec", 60);
        long endTimeMs = (endTimeObj != null && endTimeObj > 0L)
            ? endTimeObj
            : (System.currentTimeMillis() + (durationSec * 1000L));
        String exerciseName = call.getString("exerciseName", "");
        String nextSetLabel = call.getString("nextSetLabel", "");

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && getPermissionState("notifications") != PermissionState.GRANTED) {
            // Запрашиваем разрешение аккуратно один раз; если отклонят — JS таймер продолжит работать без ошибок
            pendingEndTimeMs = endTimeMs;
            pendingDurationSec = durationSec;
            pendingExerciseName = exerciseName;
            pendingNextSetLabel = nextSetLabel;
            hasPendingStart = true;
            requestPermissionForAlias("notifications", call, "notificationsPermsCallback");
            return;
        }

        RestTimerService.startTimer(getContext(), endTimeMs, durationSec, exerciseName, nextSetLabel);
        JSObject ret = new JSObject();
        ret.put("started", true);
        ret.put("endTimeMs", endTimeMs);
        call.resolve(ret);
    }

    @PermissionCallback
    private void notificationsPermsCallback(PluginCall call) {
        boolean granted = getPermissionState("notifications") == PermissionState.GRANTED;
        if (granted && hasPendingStart && pendingEndTimeMs > System.currentTimeMillis()) {
            RestTimerService.startTimer(
                getContext(),
                pendingEndTimeMs,
                pendingDurationSec,
                pendingExerciseName,
                pendingNextSetLabel
            );
        }
        hasPendingStart = false;
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        ret.put("started", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void addTime(PluginCall call) {
        int deltaSec = call.getInt("deltaSec", 15);
        long nextEnd = RestTimerService.addTimeDelta(getContext(), deltaSec, "js-added");
        JSObject ret = new JSObject();
        ret.put("endTimeMs", nextEnd);
        call.resolve(ret);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        RestTimerService.stopTimer(getContext(), "js-stopped");
        JSObject ret = new JSObject();
        ret.put("stopped", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void getState(PluginCall call) {
        JSObject ret = buildStatePayload(
            "poll",
            RestTimerService.isRunning(),
            RestTimerService.getEndTimeMs(),
            RestTimerService.getDurationSec(),
            RestTimerService.getExerciseName(),
            RestTimerService.getNextSetLabel(),
            RestTimerService.isFinished()
        );
        call.resolve(ret);
    }
}
