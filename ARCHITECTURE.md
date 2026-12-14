# Архитектура приложения «Форма» v4.3

«Форма» — персональное мобильное приложение для домашних тренировок с 4-ступенчатым движком прогрессии и адаптации тела, точного учёта питания (гибридный интернет-поисковик брендов и этикеток, встроенная камера блюд + живой сканер штрихкодов, 80 рецептов без блендера, адаптивный коуч калорий), трекера сна, воды, добавок и аналитики прогресса. Работает в двух форматах из одной кодовой базы:
- **Android-приложение (`.apk`)** через Capacitor 9 (`pnpm build:android` → `dist/` с `base: '/'`) с постоянной v1+v2+v3 подписью, обязательной CI-валидацией (`zipalign`, `apksigner`, `aapt2`) и прямыми **OTA-обновлениями интерфейса** (`@capgo/capacitor-updater@9`, проверка `SHA-256`, без 302-редиректов через GitHub Pages);
- **Веб-PWA** на GitHub Pages (`pnpm build` → `dist/` с `base: '/forma-dom/'` и Service Worker).

---

## 1. Структура папок (`src/`)

```text
src/
├── design-system/      # 8 тем × 12 акцентов + 120 Гц Canvas RGB ColorWheelPicker (0 ре-рендеров), ActivityRings, ParticleLayer, RollingNumber, BrandMark, BottomNav, ModalDialog (enter+exit)
├── data/               # Чистые типизированные данные отдельно от UI
│   ├── exercises.ts    # Библиотека домашних упражнений (85 шт. по 7 мышечным группам + фильтры инвентаря)
│   ├── exercisesExtra.ts # Расширенная база домашних упражнений
│   ├── exerciseProgressions.ts # Граф ступеней сложности по всем 7 группам для авто-перехода на новый уровень
│   ├── workouts.ts     # Недельное расписание (Пн–Вс), План Б, 4 ступени прогрессии
│   ├── supplements.ts  # Встроенный каталог из 9 добавок (Креатин 5 г + Витамин D3, Омега-3, Магний и др.)
│   ├── recipes.ts      # 80 домашних рецептов без блендера + масштабирование порций и граммов
│   ├── recipesExtra.ts # Расширенная база домашних рецептов
│   ├── foodDatabase.ts # Офлайн-база ~125 повседневных продуктов/блюд/напитков с синонимами и порциями
│   └── nutrition.ts    # Ориентиры КБЖУ, 4 конструктора рациона, расчёт реальных БЖУ дня
├── storage/            # Локальное хранилище, версионирование схемы, нативный мост и OTA-обновлятор
│   ├── storage.ts      # schemaVersion: 11 (RPE, levelUpHistory, deload, calorieCoachHistory, миграции v1–v10 → v11 без потерь)
│   ├── native.ts       # Capacitor StatusBar, Haptics, KeepAwake, кнопка «Назад» Android
│   └── updater.ts      # Проверка https://l1nex-x.github.io/forma-dom/ota/manifest.json + SHA-256 checksum для @capgo/capacitor-updater@9
├── context/
│   ├── AppContext.tsx  # Основное состояние приложения (тренировки, прогрессия, питание, коуч калорий, сон, вода, добавки, темы)
│   └── TimerContext.tsx# Изолированный контекст таймера отдыха/планки/разминки/готовки (для стабильных 120 Гц)
├── features/           # Экраны и компоненты по доменам
│   ├── today/          # Атмосферный Hero, вода (+150/+250/+500 мл, -250), адаптивный блок добавок + SupplementsCatalogModal, трекер сна + SleepTrackerModal
│   ├── workouts/       # Чистые дни недели Пн–Вс + План Б + конструктор шаблонов, живые бейджи 4-ступенчатой прогрессии, 4-кнопочный RPE, 1-тап переход на новый уровень, авто-разгрузка, умная разминка с 30с-таймером
│   ├── nutrition/      # Гибридный интернет-поиск брендов (кэш 250 SKU + Open Food Facts + Gemini), встроенная камера с режимами «Блюдо | Штрихкод», адаптивный коуч калорий и правка цели в 1 тап, 80 рецептов
│   ├── calendar/       # 3 раздела Прогресса: Обзор (WeeklyRecapCard + BodyDevelopmentCard + MuscleVolumeCard + MilestonesCard), Динамика (WeightChart + CalorieCoachBanner + Замеры), Календарь (DayDetailModal)
│   └── settings/       # 3 чистых раздела (Вид · Режим · Данные), 120 Гц RGB-круг, таймер отдыха, нелюбимые продукты, OTA (без настроек ИИ)
├── hooks/              # useWakeLock (Capacitor KeepAwake + Web Wake Lock API)
├── types/              # Строгие TypeScript-интерфейсы (src/types/app.ts)
└── utils/              # progressionEngine, onlineFoodSearch, calorieCoach, smartWarmup, milestones, colorMath, foodVision, sleep, weeklyAnalytics, foodParser, recipeMatcher, workoutStats, dates, sound
```

---

## 2. Системный ИИ, онлайн-поиск продуктов и безопасность ключа (`v4.3`)
- Модель `gemini-3.5-flash-lite` вшита на системном уровне в `src/utils/foodVision.ts` и `src/utils/onlineFoodSearch.ts`, пользовательские настройки ИИ полностью скрыты из UI.
- Ключ **никогда** не хранится в Git: локально читается из `.env.local` (в `.gitignore`), а в CI/CD передаётся через GitHub Secret `VITE_GEMINI_API_KEY` на этапе сборки.
- Гибридный поиск брендов (`src/utils/onlineFoodSearch.ts`) работает в 3 уровня: локальный кэш (`forma_online_food_cache_v1`, до 250 SKU, работает офлайн) → Open Food Facts RU/v2 (таймаут 3.5–4 с) → `gemini-3.5-flash-lite` с Google Search Grounding и автоматическим мгновенным фолбэком на структурированный JSON при исчерпании квоты Grounding.
- Встроенная камера (`FoodPhotoScannerModal.tsx`) делит один `MediaStream` между режимами «Блюдо» и «Штрихкод» (`BarcodeDetector` ~280 мс + фолбэк по фото + ручной ввод цифр).

---

## 3. Версионирование данных и миграции
- Основное состояние: `localStorage` под ключом `forma_pwa_state_v1`, `schemaVersion: 11`.
- Все старые сохранения и JSON-бэкапы `v1–v10` мигрируются без потерь: добавляются `levelUpHistory`, `deloadActive`, `deloadDismissedDateKey`, `calorieCoachDismissedDateKey`, `calorieCoachHistory`, а также опциональные поля `exerciseEffort`, `isDeload` в тренировках и `brand`, `barcode`, `source: 'online' | 'barcode'` в дневнике питания.

---

## 4. Релиз, APK-валидация и OTA
- Обнови версию в `package.json`, `android/app/build.gradle` и `src/storage/updater.ts`.
- Проверь `pnpm exec tsc -b && pnpm exec biome check . && pnpm build:android && pnpm exec cap sync android && pnpm build`.
- Запушь в `main` → GitHub Actions соберёт подписанный (v1+v2+v3) `Forma-vX.Y.Z.apk`, прогонит обязательную проверку (`unzip -t`, `zipalign -c -p -v 4`, `apksigner verify`, `aapt2 dump badging`) и опубликует прямой OTA-канал (`ota/manifest.json` + `ota/forma-bundle.zip` с проверкой `SHA-256`) на GitHub Pages.
