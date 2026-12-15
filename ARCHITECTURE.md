# Архитектура приложения «Форма» v5.0

«Форма» — персональное мобильное приложение для домашних тренировок, питания и восстановления, рассчитывающее нагрузку и суточные нормы от реальных данных пользователя:
- **Профиль, авто-нормы и умный инвентарь:** цель (`bulk | recomp | strength | cut | tone`), уровень подготовки, реальный домашний инвентарь (`equipmentInventory`) с ИИ-камерой распознавания снарядов и веса (`EquipmentCameraModal`), гибридный генератор программ тренировок (`programBuilder` + `aiProgramCoach` + `ProgramGeneratorSheet`), полностью автоматический расчёт норм воды (35 мл/кг + бонус в дни тренировок), креатина (3/4/5 г по весу) и КБЖУ (`autoNorms`) без ручных заглушек.
- **Тренировки и техника:** переработанная двусторонняя адаптация (`progressionEngine`) со строгими здоровыми лимитами отдыха (45–75с изоляция/кор, 75–120с база), биомеханической регрессией и шагами реального инвентаря, двухфазные векторные SVG-схемы техники (`ExerciseTechniqueSchematic` + `exerciseSchematics`), 1-тап замена упражнения на сегодня из инвентаря, умный разминочный подход, 120 Гц таймер статики/темпа и нативный таймер отдыха в шторке уведомлений Android (`RestTimerPlugin` + `RestTimerService`).
- **Питание:** встроенная камера с двумя режимами «Блюдо» и «Состав / Этикетка» (OCR с проверкой нелюбимых продуктов и автосохранением в локальный кэш), свои «комбо-блюда» в 1 тап (`mealCombos`), офлайн «Добор дня» (`eveningTopUp`), гибридный интернет-поиск брендов, 80 рецептов без блендера с морфологическим фильтром (`dislikedFoodsMatcher`), адаптивный коуч калорий.
- **Прогресс, советники и «Итог недели»:** подробный «Итог недели» с архивом недель, 4 кольцами метрик и личным разбором от ИИ-тренера (`weeklyReviewEngine` + `WeeklyReviewSheet`), советники инвентаря (`gearAdvisor`) и добавок (`supplementAdvisor`) с полным протоколом «Как правильно пить» и строгой защитой возраста `< 18` лет, индекс готовности дня (`readinessEngine`), анатомическая SVG-карта 10 мышечных зон (`MuscleMapCard`), 6 замеров тела и приватное «До / После» на IndexedDB (`photoDb`).

Работает в двух форматах из одной кодовой базы:
- **Android-приложение (`.apk`)** через Capacitor 9 (`pnpm build:android` → `dist/` с `base: '/'`) с постоянной v1+v2+v3 подписью, `dependenciesInfo = false`, CI-валидацией (`unzip -t`, `zipalign`, `apksigner`, `aapt2`) и прямыми **OTA-обновлениями** (`@capgo/capacitor-updater@9`, проверка `SHA-256`, GitHub Pages);
- **Веб-PWA** на GitHub Pages (`pnpm build` → `dist/` с `base: '/forma-dom/'` и Service Worker).

---

## 1. Структура папок (`src/` и `android/`)

```text
src/
├── design-system/      # 8 тем × 12 акцентов + 120 Гц Canvas RGB ColorWheelPicker, ActivityRings, ParticleLayer, RollingNumber, BrandMark, BottomNav, ModalDialog
├── data/               # Типизированные данные отдельно от UI (85+ упражнений, граф ступеней, 29 двухфазных SVG-схем техники, 80 рецептов, 125+ офлайн-продуктов, 9 добавок)
├── storage/            # Хранилище, миграции и нативные мосты
│   ├── storage.ts      # schemaVersion: 14 (userProfile v5, equipmentInventory, generatedProgram, lastViewedWeeklyReviewKey, warmupSetsDone, source: 'label', миграции v1–v13 → v14 без потерь)
│   ├── photoDb.ts      # Локальная IndexedDB (forma_private_photos_v1) для сжатых JPEG-фото «До / После»
│   ├── native.ts       # Capacitor StatusBar, Haptics, KeepAwake, кнопка «Назад» Android
│   └── updater.ts      # Прямой OTA-канал https://l1nex-x.github.io/forma-dom/ota/manifest.json + SHA-256
├── context/
│   ├── AppContext.tsx  # Основное состояние приложения и автопересчёт суточных норм при обновлении профиля/веса
│   └── TimerContext.tsx# Изолированный контекст таймера + синхронизация с нативным RestTimerPlugin в шторке Android
├── features/
│   ├── today/          # Hero + авто-вода + добавки с протоколом «Как правильно пить» (SupplementProtocolSheet), ReadinessSheet, баннер «Итог недели»
│   ├── workouts/       # WorkoutPage, ExerciseCard, ExerciseTechniqueSchematic, EquipmentInventorySheet, EquipmentCameraModal, ProgramGeneratorSheet, ExerciseHistorySheet, TempoStaticTimer
│   ├── nutrition/      # NutritionPage, FreeFoodSection, FoodPhotoScannerModal (Блюдо + Состав/Этикетка OCR), MealComboModal, EveningTopUpSheet, RecipesSection
│   ├── calendar/       # ProgressPage, WeeklyReviewSheet, RecommendationsCard, MuscleMapCard, BodyMeasurementsCard, ProgressPhotosSheet, WeightChart, BodyDevelopmentCard
│   └── settings/       # Вид · Режим (профиль тела, авто-нормы, инвентарь, генератор плана) · Данные, 120 Гц RGB-круг, OTA
└── utils/              # autoNorms, programBuilder, aiProgramCoach, progressionEngine, gearAdvisor, supplementAdvisor, weeklyReviewEngine, readinessEngine, eveningTopUp, muscleMapStats, dislikedFoodsMatcher, nativeRestTimer, onlineFoodSearch, foodVision, calorieCoach, smartWarmup, milestones, colorMath, sleep, weeklyAnalytics, foodParser, recipeMatcher, workoutStats, dates, feedback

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
- `schemaVersion: 14`, ключ `forma_pwa_state_v1`, 100% обратная совместимость `v1–v13 → v14`.
- Проверка перед пушем: `pnpm exec tsc -b && pnpm exec biome check . && pnpm build:android && pnpm exec cap sync android && pnpm build`.
