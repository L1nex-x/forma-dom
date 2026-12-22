# Архитектура приложения «Форма» v6.1

«Форма» — персональное мобильное приложение для домашних тренировок, питания и восстановления, рассчитывающее нагрузку и суточные нормы от реальных данных пользователя:
- **Бархатная студийная дизайн-система v6.1 (100% без ИИ-шаблонов, без `#000000` и без белых кнопок):** холст `#0E1014` (`amoled` → «Глубокая ночь» `#0B0D11`), трёхуровневые поверхности с тонкими границами `rgba(255,255,255,0.06)` и верхним ребром `rgba(255,255,255,0.08)`, матовые акценты и 12 пресетов + RGB-круг, спокойные матовые кнопки в `@layer components` (`.btn-primary` на базе `--btn-primary-bg`/`--btn-primary-border` с контрастом WCAG AA+ во всех 8 темах и RGB-круге, `.btn-secondary`, `.btn-ghost`, `.btn-destructive`, семантические `water`/`sage`/`creatine`), 120 Гц микровзаимодействия (`--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, тактильный `:active` `scale(0.97)`, hover строго под `@media (hover: hover) and (pointer: fine)`), воздушная закреплённая нижняя навигация (`BottomNav`) и `env(safe-area-inset-bottom)`. Ноль `.btn-contrast`, ноль `Sparkles`, ноль `.hero-aura-*`, ноль `backdrop-filter: blur` и ноль глянцевых градиентов.
- **Типографическая система (100% офлайн, без CDN):** студийная кириллическая пара **`Wix Madefor Display Variable`** (Dalton Maag — заголовки, Hero и экраны с адаптивным `clamp` без переносов названий дней недели) + **`Golos Text Variable`** (ParaType — основной интерфейс, описания, кнопки и все числовые метрики `.metric-display`/`.metric-inline` с честными табличными цифрами `tnum`/`lnum`, `font-kerning: none`).
- **Собственные 120 Гц часы и барабан сна (ноль системных `<input type="time">`):** `SleepRadialClock` (24-часовая SVG-дуга на Pointer Events, `setPointerCapture`, `rAF`, прямые DOM refs без ре-рендеров React при перетаскивании, шаг 5 мин, переход через полночь, ограничение 30 мин – 16 ч, безопасная виброотдача) + `SleepTimeWheelPicker` (плавный `scroll-snap` барабан с `scrollsnapchange` и `scroll`+`rAF` fallback).
- **Быстрый «Профиль тела» в 1 тап, спортивный опыт и добавки по времени дня:** вынесенная шторка `BodyProfileSheet` (1 тап из верхней шапки, с Паспорта в «Прогрессе» и по ссылке из Настроек) с 3 сегментами (`Тело и цель`, `Опыт и тело`, `Инвентарь`); структурированный учёт спортивного опыта и чувствительных суставов (`athleticBackgroundEngine`); автоматический расчёт норм воды, креатина и КБЖУ (`autoNorms`); 5 хронологических слотов времени приёма добавок (`Утром → Днём → После тренировки → Вечером → В любое время`) прямо в списке на «Сегодня» и в каталоге.
- **Тренировки, точный день недели и объёмная анатомическая графика:** строго локальное определение дня недели (`dates.ts` + `resolveWorkoutTabTarget`) без UTC-сдвигов; защита активной сессии действует **только для сессии, начатой сегодня**, а зависшие вчерашние сессии автоматически архивируются в `workoutHistory` или очищаются при старте и смене суток (`archiveStaleActiveSession`); двусторонняя адаптация (`progressionEngine`) со строгими здоровыми лимитами отдыха; анатомические 120 Гц векторные иллюстрации техники (`ExerciseTechniqueSchematic` + `exerciseSchematics`); умная разминка (`smartWarmup`) и нативный таймер отдыха в шторке уведомлений Android (`RestTimerPlugin` + `RestTimerService`).
- **Двухшаговый ИИ-контур питания и прозрачный разбор состава:** чистая 7-дневная сетка рационов по дням недели (`Пн–Вс` с автовыбором текущего дня и проверкой `dislikedFoodsMatcher`), встроенная камера (`dish_photo` + скриншоты заказов/чеков `order_screenshot` + режим «Состав / Этикетка» OCR). Для фото и текстовых блюд автоматически запускается **двухшаговый сценарий** (`analyzeFoodPhotoInitial` / `analyzeFoodTextInitial` → `FoodClarificationSheet`): 2–4 конкретных вопроса-чипа именно про это блюдо + заметка → пересчёт `refineFoodWithClarifications` (с автоматическим локальным fallback `buildLocalFallbackBreakdown` при ошибке сети) и поэлементный редактор ингредиентов (`±10 г`, ручной ввод, удаление, добавление, сохранение `ingredientsBreakdown` / `clarifications` / `clarificationNote`).
- **Прогресс, советники и «Итог недели»:** подробный «Итог недели» (без усечения подзаголовка) с архивом недель, 4 кольцами метрик, предметным блоком **«Что стоит предпринять»** и личным разбором от ИИ-тренера (`weeklyReviewEngine` + `WeeklyReviewSheet`), советники инвентаря (`gearAdvisor`) и добавок (`supplementAdvisor`), индекс готовности дня (`readinessEngine`), анатомическая SVG-карта 10 мышечных зон (`MuscleMapCard`), 6 замеров тела и приватное «До / После» на IndexedDB (`photoDb`).

Работает в двух форматах из одной кодовой базы:
- **Android-приложение (`.apk`)** через Capacitor 9 (`pnpm build:android` → `dist/` с `base: '/'`) с постоянной v1+v2+v3 подписью, `dependenciesInfo = false`, CI-валидацией (`unzip -t`, `zipalign`, `apksigner`, `aapt2`) и прямыми **OTA-обновлениями** (`@capgo/capacitor-updater@9`, проверка `SHA-256`, GitHub Pages);
- **Веб-PWA** на GitHub Pages (`pnpm build` → `dist/` с `base: '/forma-dom/'` и Service Worker).

---

## 1. Структура папок (`src/` и `android/`)

```text
src/
├── design-system/      # 8 тем × 12 акцентов + 120 Гц Canvas RGB ColorWheelPicker, ActivityRings, ParticleLayer, RollingNumber, BrandMark, BottomNav, ModalDialog
├── data/               # Типизированные данные отдельно от UI (85+ упражнений, граф ступеней, 30 объёмных анатомических SVG-сцен техники, 7-дневные рационы Пн–Вс, 80 рецептов, 125+ офлайн-продуктов, 9 добавок)
├── storage/            # Хранилище, миграции и нативные мосты
│   ├── storage.ts      # schemaVersion: 17 (ingredientsBreakdown/clarifications/clarificationNote, SleepLog targetMinutes/inputMethod + миграции v1–v16 → v17 без потерь)
│   ├── photoDb.ts      # Локальная IndexedDB (forma_private_photos_v1) для сжатых JPEG-фото «До / После»
│   ├── native.ts       # Capacitor StatusBar, Haptics, KeepAwake, кнопка «Назад» Android
│   └── updater.ts      # Прямой OTA-канал https://l1nex-x.github.io/forma-dom/ota/manifest.json + SHA-256
├── context/
│   ├── AppContext.tsx  # Основное состояние приложения и автопересчёт суточных норм при обновлении профиля/веса
│   └── TimerContext.tsx# Изолированный контекст таймера + синхронизация с нативным RestTimerPlugin в шторке Android
├── features/
│   ├── today/          # Hero + плоская карта Воды + добавки (SupplementProtocolSheet), SleepRadialClock + SleepTimeWheelPicker + SleepTrackerModal, ReadinessSheet, баннер «Итог недели»
│   ├── workouts/       # WorkoutPage, ExerciseCard, ExerciseTechniqueSchematic, EquipmentInventorySheet, EquipmentCameraModal, ProgramGeneratorSheet, ExerciseHistorySheet, TempoStaticTimer
│   ├── nutrition/      # NutritionPage, FreeFoodSection (раскрывающийся состав + 2-шаговый разбор), FoodClarificationSheet, FoodPhotoScannerModal (Блюдо + Состав/Этикетка OCR), MealComboModal, EveningTopUpSheet, RecipesSection
│   ├── profile/        # BodyProfileSheet (быстрый 1-тап профиль тела, цели, спортивный опыт, суставы и инвентарь)
│   ├── calendar/       # ProgressPage, ProfilePassportCard (1-тап профиль + бейдж опыта), WeeklyReviewSheet, RecommendationsCard, MuscleMapCard, BodyMeasurementsCard, ProgressPhotosSheet, WeightChart, BodyDevelopmentCard
│   └── settings/       # Вид · Режим (ссылка в Профиль тела, таймер, нелюбимые) · Данные, 120 Гц RGB-круг, OTA
└── utils/              # athleticBackgroundEngine, autoNorms, programBuilder, aiProgramCoach, progressionEngine, gearAdvisor, supplementAdvisor, weeklyReviewEngine, readinessEngine, eveningTopUp, muscleMapStats, dislikedFoodsMatcher, nativeRestTimer, onlineFoodSearch, foodVision, calorieCoach, smartWarmup, milestones, colorMath, sleep, weeklyAnalytics, foodParser, recipeMatcher, workoutStats, dates, feedback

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

## 3. Версионирование, тесты и релиз
- `schemaVersion: 17`, ключ `forma_pwa_state_v1`, 100% обратная совместимость `v1–v17`.
- Примечание: Supabase SDK / облачная синхронизация в текущем репозитории отсутствуют — все данные хранятся локально (`localStorage` + `IndexedDB`) с полным JSON-бэкапом.
- Автотесты: `pnpm test:weekday` (`tests/weekday-selection.test.ts`) и `pnpm test:migration` (`tests/migration-v17.test.ts`).
- Проверка перед пушем: `pnpm test:weekday && pnpm test:migration && pnpm exec tsc -b && pnpm exec biome check . && pnpm build:android && pnpm exec cap sync android && pnpm build`.
