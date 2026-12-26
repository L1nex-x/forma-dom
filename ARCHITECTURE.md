# Архитектура приложения «Форма» v6.2

«Форма» — персональное мобильное приложение для домашних тренировок, питания и восстановления, рассчитывающее нагрузку и суточные нормы от реальных данных пользователя:
- **Авторская нативная дизайн-система v6.2 (120 Гц + OKLCH-гармония):**
  - Типографическая пара (100% офлайн `.woff2`, 0 внешних CDN): **`Geologica Variable`** (заголовки и Hero) + **`Onest Variable`** (основной интерфейс, кнопки, списки и честные табличные цифры `.metric-display`/`.metric-inline`).
  - Нативная иерархия кнопок и вкладок без шаблонных однотипных рамок: уверенный тактильный `.btn-primary` (OKLCH-контраст WCAG AA+ под любую тему и цвет RGB-круга), чистые тональные поверхности `.btn-secondary`/`.surface-card`, обновлённая нижняя навигация `BottomNav` (скользящая капсула на GPU `translateX`) и утопленный `SegmentedControl` с приподнятым бегунком.
  - **Перцептивная адаптация всех цветов (`colorMath.ts`):** единый OKLCH/OKLab-гармонизатор динамически адаптирует семантические цвета (`water`, `sage`, `terracotta`, `sleep`, `creatine`, `steel`) и **16 благородных оттенков добавок** (`--supp-*`) под каждую из 8 тем (тёмные, OLED, цветные `ocean`/`matcha`/`twilight`/`sakura` и светлые `light`/`paper`) с гарантированным контрастом ≥ WCAG AA.
  - Строгий технический предохранитель 120 Гц: ноль `backdrop-filter: blur` / `filter: blur`, ноль `transition: all`, ноль анимаций `height`/`width`, `0 Long Tasks`.
- **Новый быстрый трекер сна и «Поспал ещё» (`schemaVersion: 18`):**
  - Убрана круглая диаграмма (`SleepRadialClock`); вместо неё — встроенный 120 Гц барабан-пикер «Лёг / Встал» (`SleepTimeWheelPicker` + `SleepTrackerModal`) с точными степперами `−15м / −5м / Сейчас / +5м / +15м` (жёсткий упор `30 мин – 16 ч` без сдвига противоположного края) и пресетами длительности.
  - Добавлен режим **«Поспал ещё»** (дневной сон / досып): кнопка `+ Доспал` на главном экране и отдельная вкладка в шторке сна с быстрыми чипами (`20м`, `30м`, `45м`, `1ч`, `1ч 30м`), точным вводом часов/минут, поддержкой нескольких досыпов за день, редактированием, удалением и честным суммированием в общий сон (`7ч 15м + 45м`) во всех метриках и статистике.
- **Тренировки, односторонние схемы («одной рукой») и векторная графика:**
  - Полный аудит всех 85+ упражнений: 45 анатомических SVG-сцен, включая 15 специализированных односторонних сцен (`one-arm-floor-press`, `one-arm-floor-fly`, `one-arm-overhead-press`, `one-arm-lateral-raise`, `leaning-lateral-raise`, `one-arm-rear-delt-fly`, `one-arm-upright-row`, `one-arm-hammer-curl`, `concentration-curl`, `seated-wrist-curl`, `one-arm-overhead-ext`, `tricep-kickback`, `archer-pushup`, `single-leg-rdl`, `single-leg-calf-raise`) + автоматическая страховка для пользовательских упражнений.
  - Визуальный апгрейд всех SVG-схем (`ExerciseTechniqueSchematic`): чистая студийная сцена без шумовой сетки, явное визуальное разделение рабочей и опорной руки (`activeArm`), чёткие векторные стрелки и полная адаптация к светлым и тёмным темам через CSS-переменные.
- **Ускоренная и надёжная ИИ-камера питания (`foodVision.ts`, `FoodPhotoScannerModal.tsx`):**
  - Основная модель **`gemini-3.5-flash-lite`** с `thinkingConfig: { thinkingLevel: 'minimal' }`, `mediaResolution` (`MEDIUM` для блюд, `HIGH` для этикеток OCR), ограниченным `maxOutputTokens` и автоматическим резервом **`gemini-3.1-flash-lite`** при 429/5xx.
  - Клиентское сжатие с учётом EXIF-ориентации через `createImageBitmap(..., { imageOrientation: 'from-image' })` до `896px` (`0.78` JPEG) для блюд и `1024px` (`0.82`) для OCR-этикеток, валидация кадра камеры, отмена по `AbortController` и понятные русские сообщения об ошибках (`FoodAiError`) с повтором без пересъёмки.

Работает в двух форматах из одной кодовой базы:
- **Android-приложение (`.apk`)** через Capacitor 9 (`pnpm build:android` → `dist/` с `base: '/'`) с постоянной v1+v2+v3 подписью, `dependenciesInfo = false`, CI-валидацией (`unzip -t`, `zipalign`, `apksigner`, `aapt2`) и прямыми **OTA-обновлениями** (`@capgo/capacitor-updater@9`, проверка `SHA-256`, GitHub Pages);
- **Веб-PWA** на GitHub Pages (`pnpm build` → `dist/` с `base: '/forma-dom/'` и Service Worker).

---

## 1. Структура папок (`src/` и `android/`)

```text
src/
├── design-system/      # 8 тем × 12 акцентов + 120 Гц Canvas RGB ColorWheelPicker, ActivityRings, ParticleLayer, RollingNumber, BrandMark, BottomNav, SegmentedControl, ModalDialog
├── data/               # Типизированные данные отдельно от UI (85+ упражнений, граф ступеней, 45 анатомических SVG-сцен техники, 7-дневные рационы Пн–Вс, 80 рецептов, 125+ офлайн-продуктов, 9 базовых добавок + 16 цветов)
├── storage/            # Хранилище, миграции и нативные мосты
│   ├── storage.ts      # schemaVersion: 18 (SleepNapEntry[] досыпы сна, 16 цветов добавок + миграции v1–v17 → v18 без потерь)
│   ├── photoDb.ts      # Локальная IndexedDB (forma_private_photos_v1) для сжатых JPEG-фото «До / После»
│   ├── native.ts       # Capacitor StatusBar, Haptics, KeepAwake, кнопка «Назад» Android
│   └── updater.ts      # Прямой OTA-канал https://l1nex-x.github.io/forma-dom/ota/manifest.json + SHA-256
├── context/
│   ├── AppContext.tsx  # Состояние приложения, OKLCH-синхронизация темы/цветов, учёт ночного сна и досыпов
│   └── TimerContext.tsx# Изолированный контекст таймера + синхронизация с нативным RestTimerPlugin в шторке Android
├── features/
│   ├── today/          # Hero (кольцо 108px с воздухом) + Вода + 16-цветные добавки, SleepTimeWheelPicker + SleepTrackerModal («Ночной сон» + «Поспал ещё»), ReadinessSheet
│   ├── workouts/       # WorkoutPage, ExerciseCard, ExerciseTechniqueSchematic, EquipmentInventorySheet, EquipmentCameraModal, ProgramGeneratorSheet, ExerciseHistorySheet, TempoStaticTimer
│   ├── nutrition/      # NutritionPage, FreeFoodSection, FoodClarificationSheet, FoodPhotoScannerModal (Блюдо/Чек + Этикетка OCR + AbortController), MealComboModal, EveningTopUpSheet, RecipesSection
│   ├── profile/        # BodyProfileSheet (быстрый 1-тап профиль тела, цели, спортивный опыт, суставы и инвентарь)
│   ├── calendar/       # ProgressPage, ProfilePassportCard, WeeklyReviewSheet, DayDetailModal (с досыпами), RecommendationsCard, MuscleMapCard, BodyMeasurementsCard, ProgressPhotosSheet, WeightChart, BodyDevelopmentCard
│   └── settings/       # Вид · Режим · Данные, 120 Гц RGB-круг, OTA
└── utils/              # colorMath (OKLCH/OKLab гармонизатор), sleep (ночной сон + досыпы), foodVision (Gemini 3.5/3.1 Flash-Lite), athleticBackgroundEngine, autoNorms, programBuilder, aiProgramCoach, progressionEngine, gearAdvisor, supplementAdvisor, weeklyReviewEngine, readinessEngine, eveningTopUp, muscleMapStats, dislikedFoodsMatcher, nativeRestTimer, onlineFoodSearch, calorieCoach, smartWarmup, milestones, weeklyAnalytics, foodParser, recipeMatcher, workoutStats, dates, feedback
```

---

## 2. Безопасность ключа ИИ и приватность фото
- Системная модель `gemini-3.5-flash-lite` (с резервом `gemini-3.1-flash-lite`) читает ключ исключительно из `import.meta.env.VITE_GEMINI_API_KEY` (локально `.env.local` в `.gitignore`, в CI — GitHub Secret `VITE_GEMINI_API_KEY`). Настройки ИИ полностью скрыты из UI.
- Фото «До / После» хранятся **только** в IndexedDB (`forma_private_photos_v1`), никогда не записываются в `localStorage` и не отправляются в сеть.

---

## 3. Версионирование, тесты и релиз
- Версия: `6.2.0` (`versionCode 60200`), `schemaVersion: 18`, ключ `forma_pwa_state_v1`, 100% обратная совместимость `v1–v18`.
- Автотесты: `pnpm test:weekday` (`tests/weekday-selection.test.ts`) и `pnpm test:migration` (`tests/migration-v17.test.ts`).
- Проверка перед пушем: `pnpm test:weekday && pnpm test:migration && pnpm exec tsc -b && pnpm exec biome check . && pnpm build:android && pnpm exec cap sync android && pnpm build`.
