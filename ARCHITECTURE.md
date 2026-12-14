# Архитектура приложения «Форма» v4.2

«Форма» — персональное мобильное приложение для домашних тренировок, учёта питания (текстом, встроенной камерой с разбором КБЖУ и проверкой съедобности, генерацией рецептов из ингредиентов, 80 готовыми рецептами без блендера), трекера сна, воды, добавок и аналитики прогресса. Работает в двух форматах из одной кодовой базы:
- **Android-приложение (`.apk`)** через Capacitor 9 (`pnpm build:android` → `dist/` с `base: '/'`) с прямыми **OTA-обновлениями интерфейса** (`@capgo/capacitor-updater@9`, проверка `SHA-256`, без 302-редиректов через GitHub Pages);
- **Веб-PWA** на GitHub Pages (`pnpm build` → `dist/` с `base: '/forma-dom/'` и Service Worker).

---

## 1. Структура папок (`src/`)

```text
src/
├── design-system/      # 8 тем × 12 акцентов + 120 Гц Canvas RGB ColorWheelPicker (0 ре-рендеров), ActivityRings, ParticleLayer, RollingNumber, BrandMark, BottomNav, ModalDialog (enter+exit)
├── data/               # Чистые типизированные данные отдельно от UI
│   ├── exercises.ts    # Библиотека домашних упражнений (85 шт. по 7 мышечным группам + фильтры инвентаря)
│   ├── exercisesExtra.ts # Расширенная база домашних упражнений
│   ├── workouts.ts     # Недельное расписание по чистым дням недели (Пн–Вс, без «Верх/Низ»), разминки, 4 ступени прогрессии
│   ├── supplements.ts  # Встроенный каталог из 9 добавок (Креатин 5 г + Витамин D3, Омега-3, Магний и др.) + цвета
│   ├── recipes.ts      # 80 домашних рецептов без блендера + масштабирование порций и граммов
│   ├── recipesExtra.ts # Расширенная база домашних рецептов
│   ├── foodDatabase.ts # Офлайн-база ~125 повседневных продуктов/блюд/напитков с синонимами и порциями
│   └── nutrition.ts    # Ориентиры КБЖУ, 4 конструктора рациона, расчёт реальных БЖУ дня
├── storage/            # Локальное хранилище, версионирование схемы, нативный мост и OTA-обновлятор
│   ├── storage.ts      # schemaVersion: 10 (sleep, supplements, supplementsDone, миграции v1–v9 → v10 без потерь)
│   ├── native.ts       # Capacitor StatusBar, Haptics, KeepAwake, кнопка «Назад» Android
│   └── updater.ts      # Проверка https://l1nex-x.github.io/forma-dom/ota/manifest.json + SHA-256 checksum для @capgo/capacitor-updater@9
├── context/
│   ├── AppContext.tsx  # Основное состояние приложения (тренировки, питание, сон, вода, добавки, темы)
│   └── TimerContext.tsx# Изолированный контекст таймера отдыха/планки/готовки (для стабильных 120 Гц)
├── features/           # Экраны и компоненты по доменам
│   ├── today/          # Атмосферный Hero, вода (+150/+250/+500 мл, -250), адаптивный блок добавок + SupplementsCatalogModal, трекер сна + SleepTrackerModal
│   ├── workouts/       # Чистые дни недели Пн–Вс + План Б + конструктор шаблонов (CustomWorkoutModal), автоотдых, навигатор упражнений
│   ├── nutrition/      # Встроенная камера (FoodPhotoScannerModal с getUserMedia, составом и защитой isEdible), подбор и генерация рецептов по составу, ручной ввод граммовки везде
│   ├── calendar/       # 3 раздела Прогресса: Обзор (WeeklyRecapCard со средним сном + MuscleVolumeCard + PR), Динамика (WeightChart + Замеры), Календарь (DayDetailModal со сном и добавками)
│   └── settings/       # 3 чистых раздела (Вид · Режим · Данные), 120 Гц RGB-круг, таймер отдыха, нелюбимые продукты, OTA (без настроек ИИ)
├── hooks/              # useWakeLock (Capacitor KeepAwake + Web Wake Lock API)
├── types/              # Строгие TypeScript-интерфейсы (src/types/app.ts)
└── utils/              # colorMath, foodVision (системный Gemini 3.5 Flash-Lite из VITE_GEMINI_API_KEY), sleep, weeklyAnalytics, foodParser, recipeMatcher, workoutStats, dates, sound
```

---

## 2. Системный ИИ и безопасность ключа (`v4.2`)
- Модель `gemini-3.5-flash-lite` вшита на системном уровне в `src/utils/foodVision.ts`, все пользовательские настройки ИИ удалены из UI.
- Ключ **никогда** не хранится в Git: локально читается из `.env.local` (в `.gitignore`), а в CI/CD передаётся через GitHub Secret `VITE_GEMINI_API_KEY` на этапе сборки.
- В Android (`MainActivity.java`, `AndroidManifest.xml`) включены `CAMERA`, `autofocus`, `flash` и `setMediaPlaybackRequiresUserGesture(false)` для мгновенной работы встроенного видоискателя `getUserMedia` внутри WebView (совместно с `BridgeWebChromeClient` Capacitor 9).

---

## 3. Версионирование данных и миграции
- Основное состояние: `localStorage` под ключом `forma_pwa_state_v1`, `schemaVersion: 10`.
- Все старые сохранения и JSON-бэкапы `v1–v9` мигрируются без потерь: добавляются `supplements`, `dailyLogs[*].supplementsDone` (с автоматическим переносом `creatineDone`) и `dailyLogs[*].sleep`.

---

## 4. Релиз и OTA
- Обнови версию в `package.json`, `android/app/build.gradle` и `src/storage/updater.ts`.
- Проверь `pnpm exec tsc -b && pnpm exec biome check . && pnpm build:android && pnpm exec cap sync android && pnpm build`.
- Запушь в `main` → GitHub Actions соберёт подписанный `Forma-vX.Y.Z.apk` и опубликует прямой OTA-канал (`ota/manifest.json` + `ota/forma-bundle.zip` с проверкой `unzip -l` и `SHA-256`) на GitHub Pages.
