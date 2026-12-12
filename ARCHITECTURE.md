# Архитектура приложения «Форма» v4.1

«Форма» — персональное мобильное приложение для домашних тренировок, учёта питания (текстом, по фото через Vision AI и в 1 тап из рецептов/истории), библиотеки из 80 рецептов без блендера и аналитики прогресса. Работает в двух форматах из одной кодовой базы:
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
│   ├── workouts.ts     # Недельное расписание, программы дней, разминки, 4 ступени прогрессии
│   ├── recipes.ts      # 80 домашних рецептов без блендера (24 базовых + 56 из recipesExtra.ts) + масштабирование порций
│   ├── recipesExtra.ts # 56 новых рецептов (завтраки, обеды/ужины, перекусы, вечерние высокобелковые)
│   ├── foodDatabase.ts # Офлайн-база ~125 повседневных продуктов/блюд/напитков с синонимами и порциями
│   └── nutrition.ts    # Ориентиры КБЖУ, 4 конструктора рациона, расчёт реальных БЖУ дня
├── storage/            # Локальное хранилище, версионирование схемы, нативный мост и OTA-обновлятор
│   ├── storage.ts      # schemaVersion: 9 (favoriteRecipeIds, favoriteFoods, customWorkouts, restTimerSettings), миграции v1–v8 → v9 без потерь, автомиграция Vision модели gemini-2.5-flash → gemini-3.5-flash-lite
│   ├── native.ts       # Capacitor StatusBar, Haptics, KeepAwake, кнопка «Назад» Android
│   └── updater.ts      # Проверка https://l1nex-x.github.io/forma-dom/ota/manifest.json + SHA-256 checksum для @capgo/capacitor-updater@9
├── context/
│   ├── AppContext.tsx  # Основное состояние приложения, кастомные тренировки, избранное и visionSettings
│   └── TimerContext.tsx# Изолированный контекст таймера отдыха/планки/готовки (для стабильных 120 Гц)
├── features/           # Экраны и компоненты по доменам
│   ├── today/          # Атмосферный Hero с 3 анимированными кольцами, адаптивной палитрой паузы (--pause-*), широкой водой, парой Креатин+Сон
│   ├── workouts/       # Навигатор по упражнениям, умный бар автостарта отдыха (45/60/90/120с), конструктор шаблонов (CustomWorkoutModal), сворачивание сделанных упражнений
│   ├── nutrition/      # Баланс КБЖУ с кольцом и 4 быстрыми действиями (Фото · Текст · Повтор · Рецепты), шторка QuickRepeatFoodModal, 80 рецептов с порциями и 1-тап записью
│   ├── calendar/       # 3 раздела Прогресса: Обзор (WeeklyRecapCard + MuscleVolumeCard + PR), Динамика (WeightChart + Замеры), Календарь
│   └── settings/       # 4 компактных раздела (Вид · Режим · ИИ · Данные), 120 Гц RGB-круг, таймер отдыха, Gemini 3.5 Flash Lite, OTA
├── hooks/              # useWakeLock (Capacitor KeepAwake + Web Wake Lock API)
├── types/              # Строгие TypeScript-интерфейсы (src/types/app.ts)
└── utils/              # colorMath (WCAG-контраст), foodVision (Gemini 3.5 Flash Lite / OpenRouter), weeklyAnalytics (объём мышц, Weekly Recap, частые блюда), foodParser, recipeMatcher, workoutStats, dates, sound
```

---

## 2. Инженерные стандарты 120 Гц (`v4.1`)
- **RGB-круг без лагов (`ColorWheelPicker.tsx`):** статический `<canvas>` кольца рисуется ровно один раз; во время драга 0 вызовов `setState`, 0 мутаций `:root`, 0 `getBoundingClientRect` — маркеры Hue/S/V двигаются строго через `transform: translate3d(...)` в одном `requestAnimationFrame`, а глобальное применение на приложение происходит 1 раз при отпускании пальца (`pointerup`).
- **Адаптивные цвета режима паузы:** переменные `--pause`, `--pause-bright`, `--pause-soft` и ауры `.hero-aura-pause` / `.hero-aura-done` вычисляются через `color-mix()` от активного `--accent` и текущей темы, поэтому на «Сегодня» нет «мёртвых» захардкоженных цветов.
- **Строгие ограничения:** 0 `backdrop-blur`, 0 `filter: blur`, 0 `transition-all`, `0 Long Tasks` под 4× CPU throttling.

---

## 3. Версионирование данных и миграции
- Основное состояние: `localStorage` под ключом `forma_pwa_state_v1`, `schemaVersion: 9`.
- Все старые сохранения и JSON-бэкапы `v1–v8` мигрируются без потерь: добавляются `favoriteRecipeIds`, `favoriteFoods`, `customWorkouts`, `restTimerSettings`.
- Настройки ИИ-сканера хранятся отдельно (`forma_vision_settings_v1`, не попадают в бэкап); устаревшая модель `gemini-2.5-flash` автоматически обновляется до `gemini-3.5-flash-lite`, а случайный префикс `models/` вырезается перед запросом.

---

## 4. Релиз и OTA
- Обнови версию в `package.json`, `android/app/build.gradle` и `src/storage/updater.ts`.
- Проверь `pnpm exec tsc -b && pnpm exec biome check . && pnpm build:android && pnpm exec cap sync android && pnpm build`.
- Запушь в `main` → GitHub Actions соберёт подписанный `Forma-vX.Y.Z.apk` и опубликует прямой OTA-канал (`ota/manifest.json` + `ota/forma-bundle.zip` с проверкой `unzip -l` и `SHA-256`) на GitHub Pages.
