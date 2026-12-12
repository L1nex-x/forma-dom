# Архитектура приложения «Форма» v4.0

«Форма» — персональное мобильное приложение для домашних тренировок, учёта питания (текстом и по фото через Vision AI), рецептов без блендера и дневника прогресса. Работает в двух форматах из одной кодовой базы:
- **Android-приложение (`.apk`)** через Capacitor 9 (`pnpm build:android` → `dist/` с `base: '/'`) с прямыми **OTA-обновлениями интерфейса** (`@capgo/capacitor-updater@9`, проверка `SHA-256`, без 302-редиректов через GitHub Pages);
- **Веб-PWA** на GitHub Pages (`pnpm build` → `dist/` с `base: '/forma-dom/'` и Service Worker).

---

## 1. Структура папок (`src/`)

```text
src/
├── design-system/      # 8 тем × 12 акцентов + RGB ColorWheelPicker, ActivityRings (анимация всех 3 колец), ParticleLayer (120 Гц Canvas), RollingNumber, BrandMark, BottomNav, ModalDialog (enter+exit)
├── data/               # Чистые типизированные данные отдельно от UI
│   ├── exercises.ts    # Библиотека домашних упражнений (85 шт. по 7 мышечным группам + фильтры инвентаря)
│   ├── exercisesExtra.ts # Расширенная база домашних упражнений (свой вес, мини-штанга, гантель, диван/стул, рюкзак)
│   ├── workouts.ts     # Недельное расписание, программы дней, разминки, 4 ступени прогрессии
│   ├── recipes.ts      # 24 рецепта без блендера + теги продуктов для офлайн-подбора
│   ├── foodDatabase.ts # Офлайн-база ~125 повседневных продуктов/блюд/напитков с синонимами и порциями
│   └── nutrition.ts    # Ориентиры КБЖУ, 4 конструктора рациона, расчёт реальных БЖУ дня
├── storage/            # Локальное хранилище, версионирование схемы, нативный мост и OTA-обновлятор
│   ├── storage.ts      # schemaVersion: 8, миграции v1–v7 → v8 без потерь (старые записи столовой переносятся в freeFoodEntries), отдельное локальное хранение ключей Vision AI (forma_vision_settings_v1)
│   ├── native.ts       # Capacitor StatusBar, Haptics, KeepAwake, кнопка «Назад» Android
│   └── updater.ts      # Проверка https://l1nex-x.github.io/forma-dom/ota/manifest.json + SHA-256 checksum для @capgo/capacitor-updater@9 (резерв — GitHub Releases)
├── context/
│   ├── AppContext.tsx  # Основное состояние приложения и visionSettings (без тиков таймера)
│   └── TimerContext.tsx# Изолированный контекст таймера отдыха/планки/готовки (для стабильных 120 Гц)
├── features/           # Экраны и компоненты по доменам
│   ├── today/          # Атмосферный Hero с 3 анимированными кольцами и кнопкой камеры, широкая карточка воды, симметричная пара Креатин+Сон, полоса питания
│   ├── workouts/       # Тренировка, табличная матрица подходов, 85 упражнений с поиском и фильтром инвентаря (ExercisePickerModal), SVG-схемы, итоги
│   ├── nutrition/      # Чистые 3 вкладки (Еда дня · Рационы · Рецепты), ИИ-сканер еды по фото (FoodPhotoScannerModal), офлайн-парсер (FreeFoodSection), подбор рецептов, шторка нелюбимых продуктов
│   ├── calendar/       # Живой календарь статусов, сводка дня (DayDetailModal), паспорт формы, WeightChart (EWMA-тренд + скраббинг)
│   └── settings/       # 8 тем, 12 акцентов, RGB-цветовой круг (ColorWheelPicker), настройки ИИ-сканера по фото, 3 уровня анимаций, показатели, поэтапная шторка OTA (UpdateSheet), JSON-бэкап
├── hooks/              # useWakeLock (Capacitor KeepAwake + Web Wake Lock API)
├── types/              # Строгие TypeScript-интерфейсы (src/types/app.ts)
└── utils/              # colorMath (HSV/RGB/WCAG-контраст), foodVision (Canvas-сжатие + Gemini/OpenRouter Vision API), foodParser, recipeMatcher, workoutStats, dates, sound
```

---

## 2. Дизайн-система (`unslop` v4.0)
- **Благородная аппаратная тактильность (Teenage Engineering / Braun / Linear / Apple):** объёмные кнопки `.btn-primary` и `.btn-subtle` с тонким верхним световым бликом (`inset 0 1px 0`), микро-градиентом поверхности `4–7%`, внутренним нижним контуром и собранным ходом нажатия (`translateY(1.5px) scale(0.985)`) — строго на 120 Гц без тяжёлых размытых теней и без «дуолинго-ступенек».
- **8 тем × 12 пресетов + свободный RGB-круг:** пользовательский акцент `customAccentHex` обновляется через `requestAnimationFrame` на 120 Гц и автоматически пересчитывает контраст текста `--accent-on` по WCAG 2.1 (с прогрессивным `@supports (color: contrast-color(red))`).
- **Локальные шрифты (100% офлайн с кириллицей):** `Geologica Variable`, `Onest Variable`, `JetBrains Mono Variable` (`tabular-nums`).

---

## 3. Версионирование данных и безопасность
- Основное состояние: `localStorage` под ключом `forma_pwa_state_v1`, `schemaVersion: 8`.
- Все старые сохранения и JSON-бэкапы `v1–v7` мигрируются без потерь: старые записи столовой (`cafeteriaEntries`) автоматически переносятся в `freeFoodEntries` (`source: 'legacy-cafeteria'`), история тренировок, весов и замеров сохраняется полностью.
- Ключи API ИИ-сканера еды хранятся в отдельном ключе `forma_vision_settings_v1` и **никогда** не включаются в экспорт JSON-бэкапа.

---

## 4. Как работает OTA-обновление (без редиректов и ошибок)
- В `@capgo/capacitor-updater@9` параметр `checksum` (64-символьный `SHA-256` zip-архива) является обязательным перед скачиванием.
- При каждом пуше в `main` workflow `.github/workflows/deploy.yml`:
  1. Собирает веб-бандл для Capacitor (`pnpm build:android`, `base: '/'`);
  2. Упаковывает `dist/` в `ota/forma-bundle.zip` с проверкой `unzip -l`, что `index.html` лежит строго в корне архива;
  3. Вычисляет `SHA-256` и публикует прямой `ota/manifest.json` + `ota/forma-bundle.zip` на GitHub Pages (`https://l1nex-x.github.io/forma-dom/ota/...`, прямой `HTTP 200` без цепочки редиректов);
  4. Параллельно `.github/workflows/build-android-apk.yml` подписывает `Forma-vX.Y.Z.apk` постоянным ключом `forma-release.jks` и публикует релиз на GitHub Releases.

---

## 5. Как легко расширять приложение
- **Упражнение:** добавь объект `Exercise` в `src/data/exercisesExtra.ts` — оно сразу появится в поиске и фильтрах инвентаря.
- **Продукт в офлайн-базу:** добавь строку в `RAW_FOODS` (`src/data/foodDatabase.ts`).
- **Рецепт:** добавь объект `Recipe` в `RECIPES` (`src/data/recipes.ts`).
- **Релиз новой версии:** обнови версию в `package.json`, `android/app/build.gradle` и `src/storage/updater.ts`, проверь `pnpm check && pnpm build:android && pnpm exec cap sync android && pnpm build`, закоммить и запушь в `main`.
