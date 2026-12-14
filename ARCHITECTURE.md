# Архитектура приложения «Форма» v4.5

«Форма» — персональное мобильное приложение для домашних тренировок, питания и восстановления:
- **Тренировки:** двусторонняя адаптация вверх/вниз (`progressionEngine`), 1-тап история упражнения с PR и SVG-трендом (`ExerciseHistorySheet`), встроенный 120 Гц таймер статики и метроном темпа (`TempoStaticTimer`), нативный таймер отдыха в шторке уведомлений Android (`RestTimerPlugin` + `RestTimerService`).
- **Питание:** свои «комбо-блюда» в 1 тап (`mealCombos`), умный офлайн-алгоритм «Добор дня» (`eveningTopUp`), гибридный интернет-поиск брендов, встроенная камера блюд, 80 рецептов без блендера с морфологическим фильтром нелюбимых продуктов (`dislikedFoodsMatcher`), адаптивный коуч калорий.
- **Прогресс и восстановление:** индекс готовности дня (`readinessEngine`), интерактивная SVG-карта 10 анатомических зон мышц (`MuscleMapCard`, режимы «Объём · 7 дн» и «Восстановление»), 6 замеров тела в см с мини-графиками (`BodyMeasurementsCard`) и 100% приватное «До / После» на локальной IndexedDB (`photoDb` + `ProgressPhotosSheet` с Ghost-силуэтом, автоспуском и 120 Гц слайдером).

Работает в двух форматах из одной кодовой базы:
- **Android-приложение (`.apk`)** через Capacitor 9 (`pnpm build:android` → `dist/` с `base: '/'`) с постоянной v1+v2+v3 подписью, `dependenciesInfo = false`, CI-валидацией (`unzip -t`, `zipalign`, `apksigner`, `aapt2`) и прямыми **OTA-обновлениями** (`@capgo/capacitor-updater@9`, проверка `SHA-256`, GitHub Pages);
- **Веб-PWA** на GitHub Pages (`pnpm build` → `dist/` с `base: '/forma-dom/'` и Service Worker).

---

## 1. Структура папок (`src/` и `android/`)

```text
src/
├── design-system/      # 8 тем × 12 акцентов + 120 Гц Canvas RGB ColorWheelPicker, ActivityRings, ParticleLayer, RollingNumber, BrandMark, BottomNav, ModalDialog
├── data/               # Чистые типизированные данные отдельно от UI (85 упражнений, граф ступеней, 80 рецептов, 125+ офлайн-продуктов, 9 добавок)
├── storage/            # Хранилище, миграции и нативные мосты
│   ├── storage.ts      # schemaVersion: 13 (mealCombos, bodyMeasurements.calfCm, source: 'combo'|'topup', миграции v1–v12 → v13 без потерь)
│   ├── photoDb.ts      # Локальная IndexedDB (forma_private_photos_v1) для сжатых JPEG-фото «До / После» (вне localStorage и вне сети)
│   ├── native.ts       # Capacitor StatusBar, Haptics, KeepAwake, кнопка «Назад» Android
│   └── updater.ts      # Прямой OTA-канал https://l1nex-x.github.io/forma-dom/ota/manifest.json + SHA-256
├── context/
│   ├── AppContext.tsx  # Основное состояние приложения (тренировки, адаптация, питание, комбо, сон, вода, добавки, замеры, темы)
│   └── TimerContext.tsx# Изолированный контекст таймера + синхронизация с нативным RestTimerPlugin в шторке Android
├── features/
│   ├── today/          # Hero + капсула готовности дня (ReadinessSheet), вода, добавки, сон
│   ├── workouts/       # WorkoutPage, ExerciseCard, ExerciseHistorySheet, TempoStaticTimer, WorkoutSummaryModal, CustomWorkoutModal
│   ├── nutrition/      # NutritionPage, FreeFoodSection, MealComboModal, EveningTopUpSheet, FoodPhotoScannerModal, RecipesSection
│   ├── calendar/       # ProgressPage, MuscleMapCard, BodyMeasurementsCard, ProgressPhotosSheet, WeightChart, BodyDevelopmentCard
│   └── settings/       # 3 чистых раздела (Вид · Режим · Данные), 120 Гц RGB-круг, OTA (без настроек ИИ)
└── utils/              # progressionEngine, readinessEngine, eveningTopUp, muscleMapStats, dislikedFoodsMatcher, nativeRestTimer, onlineFoodSearch, foodVision, calorieCoach, smartWarmup, milestones, colorMath, sleep, weeklyAnalytics, foodParser, recipeMatcher, workoutStats, dates, feedback

android/app/src/main/java/app/forma/dom/
├── MainActivity.java       # Регистрация RestTimerPlugin до super.onCreate + очистка уведомления «Отдых завершён» при возврате
├── RestTimerPlugin.java    # Capacitor-плагин: start, addTime, stop, getState, ensurePermission (Android 13+ POST_NOTIFICATIONS)
├── RestTimerService.java   # specialUse Foreground Service (Android 14–16+ / targetSdk 37), системный ChronometerCountDown, каналы ongoing & done
└── RestTimerReceiver.java  # Обработка кнопок шторки «+15 сек», «Сброс» и будильника завершения отдыха
```

---

## 2. Безопасность ключа ИИ и приватность фото
- Системная модель `gemini-3.5-flash-lite` читает ключ исключительно из `import.meta.env.VITE_GEMINI_API_KEY` (локально `.env.local` в `.gitignore`, в CI — GitHub Secret `VITE_GEMINI_API_KEY`). Настройки ИИ полностью скрыты из UI.
- Фото «До / После» хранятся **только** в IndexedDB (`forma_private_photos_v1`), никогда не записываются в `localStorage` и не отправляются в сеть.

---

## 3. Версионирование и релиз
- `schemaVersion: 13`, ключ `forma_pwa_state_v1`, 100% обратная совместимость `v1–v12 → v13`.
- Проверка перед пушем: `pnpm exec tsc -b && pnpm exec biome check . && pnpm build:android && pnpm exec cap sync android && pnpm build`.
