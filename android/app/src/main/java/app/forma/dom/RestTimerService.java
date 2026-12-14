package app.forma.dom;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

/**
 * Лёгкий Foreground Service таймера отдыха в системной шторке уведомлений Android:
 * — живой системный обратный отсчёт (setUsesChronometer + setChronometerCountDown + setWhen);
 * — 0% CPU-постоянного поллинга, 2 быстрые кнопки («+15 сек» и «Сброс»);
 * — отдельное высокоприоритетное уведомление с вибрацией по окончании отдыха;
 * — полностью безопасен на Android 13/14/15/16+ (targetSdk 37, specialUse FGS + try/catch).
 */
public class RestTimerService extends Service {

    public static final String CHANNEL_ONGOING_ID = "forma_rest_timer_ongoing";
    public static final String CHANNEL_DONE_ID = "forma_rest_timer_done";

    public static final int ONGOING_NOTIFICATION_ID = 4501;
    public static final int DONE_NOTIFICATION_ID = 4502;

    public static final String ACTION_START = "app.forma.dom.REST_TIMER_START";
    public static final String ACTION_UPDATE = "app.forma.dom.REST_TIMER_UPDATE";
    public static final String ACTION_STOP = "app.forma.dom.REST_TIMER_STOP";
    public static final String ACTION_COMPLETE = "app.forma.dom.REST_TIMER_COMPLETE";

    public static final String EXTRA_END_TIME_MS = "endTimeMs";
    public static final String EXTRA_DURATION_SEC = "durationSec";
    public static final String EXTRA_EXERCISE_NAME = "exerciseName";
    public static final String EXTRA_NEXT_SET_LABEL = "nextSetLabel";

    public interface StateListener {
        void onTimerStateChanged(
            String reason,
            boolean running,
            long endTimeMs,
            int durationSec,
            String exerciseName,
            String nextSetLabel,
            boolean finished
        );
    }

    private static final Object LOCK = new Object();
    private static volatile boolean sRunning = false;
    private static volatile boolean sFinished = false;
    private static volatile long sEndTimeMs = 0L;
    private static volatile int sDurationSec = 0;
    private static volatile String sExerciseName = "";
    private static volatile String sNextSetLabel = "";
    private static volatile StateListener sListener = null;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private Runnable finishRunnable = null;

    public static void setStateListener(@Nullable StateListener listener) {
        sListener = listener;
    }

    public static boolean isRunning() {
        synchronized (LOCK) {
            if (sRunning && System.currentTimeMillis() >= sEndTimeMs) {
                return false;
            }
            return sRunning;
        }
    }

    public static boolean isFinished() {
        synchronized (LOCK) {
            return sFinished;
        }
    }

    public static long getEndTimeMs() {
        synchronized (LOCK) {
            return sEndTimeMs;
        }
    }

    public static int getDurationSec() {
        synchronized (LOCK) {
            return sDurationSec;
        }
    }

    public static String getExerciseName() {
        synchronized (LOCK) {
            return sExerciseName;
        }
    }

    public static String getNextSetLabel() {
        synchronized (LOCK) {
            return sNextSetLabel;
        }
    }

    private static void emitListener(String reason) {
        StateListener listener = sListener;
        if (listener == null) return;
        boolean running;
        boolean finished;
        long endTimeMs;
        int durationSec;
        String exerciseName;
        String nextSetLabel;
        synchronized (LOCK) {
            running = sRunning;
            finished = sFinished;
            endTimeMs = sEndTimeMs;
            durationSec = sDurationSec;
            exerciseName = sExerciseName;
            nextSetLabel = sNextSetLabel;
        }
        listener.onTimerStateChanged(
            reason,
            running,
            endTimeMs,
            durationSec,
            exerciseName,
            nextSetLabel,
            finished
        );
    }

    public static boolean hasNotificationPermission(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true;
        }
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED;
    }

    public static void ensureChannels(Context context) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel ongoing = new NotificationChannel(
            CHANNEL_ONGOING_ID,
            "Таймер отдыха",
            NotificationManager.IMPORTANCE_LOW
        );
        ongoing.setDescription("Обратный отсчёт отдыха между подходами");
        ongoing.setShowBadge(false);
        ongoing.enableVibration(false);
        ongoing.setSound(null, null);
        nm.createNotificationChannel(ongoing);

        NotificationChannel done = new NotificationChannel(
            CHANNEL_DONE_ID,
            "Отдых завершён",
            NotificationManager.IMPORTANCE_HIGH
        );
        done.setDescription("Оповещение об окончании отдыха перед следующим подходом");
        done.enableVibration(true);
        done.setVibrationPattern(new long[]{0, 140, 80, 180});
        nm.createNotificationChannel(done);
    }

    public static void clearDoneNotification(Context context) {
        try {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(DONE_NOTIFICATION_ID);
            }
        } catch (RuntimeException ignored) {
            // Игнорируем системные ограничения
        }
    }

    public static void startTimer(
        Context context,
        long endTimeMs,
        int durationSec,
        String exerciseName,
        String nextSetLabel
    ) {
        synchronized (LOCK) {
            sRunning = true;
            sFinished = false;
            sEndTimeMs = endTimeMs;
            sDurationSec = Math.max(5, durationSec);
            sExerciseName = exerciseName != null ? exerciseName : "";
            sNextSetLabel = nextSetLabel != null ? nextSetLabel : "";
        }

        clearDoneNotification(context);
        if (!hasNotificationPermission(context)) {
            return;
        }

        Intent intent = new Intent(context, RestTimerService.class);
        intent.setAction(ACTION_START);
        intent.putExtra(EXTRA_END_TIME_MS, endTimeMs);
        intent.putExtra(EXTRA_DURATION_SEC, durationSec);
        intent.putExtra(EXTRA_EXERCISE_NAME, exerciseName);
        intent.putExtra(EXTRA_NEXT_SET_LABEL, nextSetLabel);

        try {
            ContextCompat.startForegroundService(context, intent);
        } catch (RuntimeException ignored) {
            // Android 12–16 может временно запретить старт FGS в фоне — внутренний таймер продолжит работу без краша
        }
    }

    public static long addTimeDelta(Context context, int deltaSec, String reason) {
        long nextEnd;
        int nextDur;
        String exName;
        String nextSet;
        synchronized (LOCK) {
            if (!sRunning) return 0L;
            long now = System.currentTimeMillis();
            long base = Math.max(now, sEndTimeMs);
            nextEnd = Math.max(now + 5000L, base + (deltaSec * 1000L));
            int remainSec = (int) Math.ceil((nextEnd - now) / 1000.0);
            nextDur = Math.max(sDurationSec, remainSec);
            sEndTimeMs = nextEnd;
            sDurationSec = nextDur;
            exName = sExerciseName;
            nextSet = sNextSetLabel;
        }

        emitListener(reason);

        if (hasNotificationPermission(context)) {
            Intent intent = new Intent(context, RestTimerService.class);
            intent.setAction(ACTION_UPDATE);
            intent.putExtra(EXTRA_END_TIME_MS, nextEnd);
            intent.putExtra(EXTRA_DURATION_SEC, nextDur);
            intent.putExtra(EXTRA_EXERCISE_NAME, exName);
            intent.putExtra(EXTRA_NEXT_SET_LABEL, nextSet);
            try {
                ContextCompat.startForegroundService(context, intent);
            } catch (RuntimeException ignored) {
                // Без краша при ограничениях FGS
            }
        }
        return nextEnd;
    }

    public static void stopTimer(Context context, String reason) {
        synchronized (LOCK) {
            sRunning = false;
            sFinished = false;
            sEndTimeMs = 0L;
        }
        cancelFinishAlarm(context);
        clearDoneNotification(context);

        try {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(ONGOING_NOTIFICATION_ID);
            }
        } catch (RuntimeException ignored) {
            // ignore
        }

        try {
            Intent stopIntent = new Intent(context, RestTimerService.class);
            stopIntent.setAction(ACTION_STOP);
            context.stopService(stopIntent);
        } catch (RuntimeException ignored) {
            // ignore
        }

        emitListener(reason);
    }

    public static void completeFromReceiver(Context context) {
        boolean shouldComplete;
        String exName;
        String nextSet;
        synchronized (LOCK) {
            shouldComplete = sRunning && System.currentTimeMillis() >= (sEndTimeMs - 500L);
            exName = sExerciseName;
            nextSet = sNextSetLabel;
            if (shouldComplete) {
                sRunning = false;
                sFinished = true;
            }
        }
        if (!shouldComplete) return;

        cancelFinishAlarm(context);
        try {
            context.stopService(new Intent(context, RestTimerService.class));
        } catch (RuntimeException ignored) {
            // ignore
        }

        showDoneNotification(context, exName, nextSet);
        emitListener("finished");
    }

    private static PendingIntent buildOpenAppIntent(Context context) {
        Intent launch = new Intent(context, MainActivity.class);
        launch.setAction(Intent.ACTION_MAIN);
        launch.addCategory(Intent.CATEGORY_LAUNCHER);
        launch.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
            context,
            4510,
            launch,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static PendingIntent buildReceiverActionIntent(Context context, String action, int requestCode) {
        Intent intent = new Intent(context, RestTimerReceiver.class);
        intent.setAction(action);
        return PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static void scheduleFinishAlarm(Context context, long endTimeMs) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = buildReceiverActionIntent(context, RestTimerReceiver.ACTION_FINISH, 4520);
        try {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endTimeMs, pi);
        } catch (RuntimeException ignored) {
            // fallback на Handler внутри активного Foreground Service
        }
    }

    private static void cancelFinishAlarm(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = buildReceiverActionIntent(context, RestTimerReceiver.ACTION_FINISH, 4520);
        try {
            am.cancel(pi);
        } catch (RuntimeException ignored) {
            // ignore
        }
    }

    private static Notification buildOngoingNotification(
        Context context,
        long endTimeMs,
        String exerciseName,
        String nextSetLabel
    ) {
        ensureChannels(context);

        String title = (exerciseName != null && !exerciseName.trim().isEmpty())
            ? "Отдых · " + exerciseName.trim()
            : "Отдых между подходами";
        String text = (nextSetLabel != null && !nextSetLabel.trim().isEmpty())
            ? nextSetLabel.trim()
            : "Нажми, чтобы вернуться в «Форму»";

        PendingIntent contentPi = buildOpenAppIntent(context);
        PendingIntent add15Pi = buildReceiverActionIntent(context, RestTimerReceiver.ACTION_ADD_15, 4521);
        PendingIntent stopPi = buildReceiverActionIntent(context, RestTimerReceiver.ACTION_STOP, 4522);

        return new NotificationCompat.Builder(context, CHANNEL_ONGOING_ID)
            .setSmallIcon(R.drawable.ic_stat_rest_timer)
            .setContentTitle(title)
            .setContentText(text)
            .setContentIntent(contentPi)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setShowWhen(true)
            .setWhen(endTimeMs)
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .addAction(0, "+15 сек", add15Pi)
            .addAction(0, "Сброс", stopPi)
            .build();
    }

    private static void showDoneNotification(Context context, String exerciseName, String nextSetLabel) {
        if (!hasNotificationPermission(context)) return;
        ensureChannels(context);

        String body;
        if (exerciseName != null && !exerciseName.trim().isEmpty()) {
            body = (nextSetLabel != null && !nextSetLabel.trim().isEmpty())
                ? exerciseName.trim() + " · " + nextSetLabel.trim()
                : exerciseName.trim() + " — пора следующий подход";
        } else {
            body = "Пора следующий подход";
        }

        Notification doneNotification = new NotificationCompat.Builder(context, CHANNEL_DONE_ID)
            .setSmallIcon(R.drawable.ic_stat_rest_timer)
            .setContentTitle("Отдых завершён — пора следующий подход")
            .setContentText(body)
            .setContentIntent(buildOpenAppIntent(context))
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setVibrate(new long[]{0, 140, 80, 180})
            .build();

        try {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(ONGOING_NOTIFICATION_ID);
                nm.notify(DONE_NOTIFICATION_ID, doneNotification);
            }
        } catch (RuntimeException ignored) {
            // ignore
        }
    }

    private void cancelHandlerCallback() {
        if (finishRunnable != null) {
            mainHandler.removeCallbacks(finishRunnable);
            finishRunnable = null;
        }
    }

    private void scheduleLocalCompletion(long endTimeMs) {
        cancelHandlerCallback();
        long delayMs = Math.max(0L, endTimeMs - System.currentTimeMillis());
        finishRunnable = () -> {
            boolean shouldFire;
            String exName;
            String nextSet;
            synchronized (LOCK) {
                shouldFire = sRunning && System.currentTimeMillis() >= (sEndTimeMs - 300L);
                exName = sExerciseName;
                nextSet = sNextSetLabel;
                if (shouldFire) {
                    sRunning = false;
                    sFinished = true;
                }
            }
            if (shouldFire) {
                cancelFinishAlarm(this);
                stopForeground(STOP_FOREGROUND_REMOVE);
                showDoneNotification(this, exName, nextSet);
                emitListener("finished");
                stopSelf();
            }
        };
        mainHandler.postDelayed(finishRunnable, delayMs);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            stopSelf();
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            cancelHandlerCallback();
            cancelFinishAlarm(this);
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }

        if (ACTION_COMPLETE.equals(action)) {
            cancelHandlerCallback();
            stopForeground(STOP_FOREGROUND_REMOVE);
            completeFromReceiver(this);
            stopSelf();
            return START_NOT_STICKY;
        }

        long endTimeMs = intent.getLongExtra(EXTRA_END_TIME_MS, sEndTimeMs);
        int durationSec = intent.getIntExtra(EXTRA_DURATION_SEC, sDurationSec);
        String exName = intent.getStringExtra(EXTRA_EXERCISE_NAME);
        String nextSet = intent.getStringExtra(EXTRA_NEXT_SET_LABEL);

        synchronized (LOCK) {
            sRunning = true;
            sFinished = false;
            sEndTimeMs = endTimeMs;
            sDurationSec = Math.max(5, durationSec);
            if (exName != null) sExerciseName = exName;
            if (nextSet != null) sNextSetLabel = nextSet;
            exName = sExerciseName;
            nextSet = sNextSetLabel;
        }

        if (endTimeMs <= System.currentTimeMillis()) {
            stopForeground(STOP_FOREGROUND_REMOVE);
            completeFromReceiver(this);
            stopSelf();
            return START_NOT_STICKY;
        }

        Notification notification = buildOngoingNotification(this, endTimeMs, exName, nextSet);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startForeground(
                    ONGOING_NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                );
            } else {
                startForeground(ONGOING_NOTIFICATION_ID, notification);
            }
        } catch (RuntimeException ignored) {
            // Защита от ForegroundServiceStartNotAllowedException / SecurityException
            stopSelf();
            return START_NOT_STICKY;
        }

        scheduleFinishAlarm(this, endTimeMs);
        scheduleLocalCompletion(endTimeMs);

        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        cancelHandlerCallback();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
