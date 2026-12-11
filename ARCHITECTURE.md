# Архитектура приложения «Форма» v3.5

«Форма» — персональное офлайн-приложение для домашних тренировок, свободного и планового учёта питания, рецептов без блендера, столовой и дневника прогресса. Работает в двух форматах из одной кодовой базы:
- **Android-приложение (`.apk`)** через Capacitor 9 (`pnpm build:android` → `dist/` с `base: '/'`) с поддержкой встроенных **OTA-обновлений интерфейса** (`@capgo/capacitor-updater`, self-hosted через GitHub Releases);
- **Веб-PWA** на GitHub Pages (`pnpm build` → `dist/` с `base: '/forma-dom/'` и Service Worker).

---

## 1. Структура папок (`src/`)

```text
src/
├── design-system/      # 8 тем × 12 акцентов, ParticleLayer (120 Гц Canvas), ActivityRings, RollingNumber, BrandMark, BottomNav, ModalDialog (enter+exit)
├── data/               # Чистые типизированные данные отдельно от UI
│   ├── exercises.ts    # Библиотека домашних упражнений (39 шт. по 7 мышечным группам)
│   ├── workouts.ts     # Недельное расписание, программы дней, разминки, 4 ступени прогрессии
│   ├── recipes.ts      # 24 рецепта без блендера + теги продуктов для офлайн-подбора
│   ├── cafeteria.ts    # Каталог блюд студенческой столовой с КБЖУ на 100 г
│   ├── foodDatabase.ts # Офлайн-база ~125 повседневных продуктов/блюд/напитков с синонимами и порциями (шт/кусок/стакан/ложка/банка)
│   └── nutrition.ts    # Ориентиры КБЖУ, 4 рациона, расчёт реальных БЖУ дня, список покупок
├── storage/            # Локальное хранилище, версионирование схемы, нативный мост и автообновления
│   ├── storage.ts      # schemaVersion: 7 (freeFoodEntries), миграции v1–v6 → v7 без потерь, дебаунс сохранения, JSON-бэкап
│   ├── native.ts       # Capacitor StatusBar, Haptics, KeepAwake, кнопка «Назад» Android
│   └── updater.ts      # Чекер релизов GitHub API (кэш 3 ч) + self-hosted OTA через @capgo/capacitor-updater
├── context/
│   ├── AppContext.tsx  # Основное состояние приложения (без тиков таймера)
│   └── TimerContext.tsx# Изолированный контекст таймера отдыха/планки/готовки (для стабильных 120 Гц)
├── features/           # Экраны и компоненты по доменам
│   ├── today/          # Главный Hero-экран, плавная шторка паузы (SickModeSheet), плитки воды/креатина/сна, полоса питания с +Еда
│   ├── workouts/       # Тренировка, табличная матрица подходов, SVG-схемы, шторка замены и итогов
│   ├── nutrition/      # Hero КБЖУ, свободный ввод еды (FreeFoodSection), рационы, столовая, подбор, рецепты, покупки
│   ├── calendar/       # Живой календарь статусов, сводка дня (DayDetailModal), паспорт формы, WeightChart (EWMA-тренд + скраббинг)
│   └── settings/       # 8 тем, 12 акцентов, режим цветов, 3 уровня анимаций, показатели, проверка обновлений (UpdateSheet), JSON-бэкап
├── hooks/              # useWakeLock (Capacitor KeepAwake + Web Wake Lock API)
├── types/              # Строгие TypeScript-интерфейсы (src/types/app.ts)
└── utils/              # Даты/серии, статистика тренировок, foodParser (свободный ввод еды), подбор рецептов, звук/вибрация
```

---

## 2. Дизайн-система (`unslop` v3.5) и шрифты
- **Единый студийный язык от Hero:** все экраны («Сегодня», «Тренировка», «Питание», «Прогресс», шторки и настройки) построены на глубине тональных поверхностей (`canvas → surface → surface-raised`), `1px` hairlines и жёсткой «диете текста».
- **Локальные шрифты (100% офлайн с полной кириллицей):** `Geologica Variable` (заголовки), `Onest Variable` (текст), `JetBrains Mono Variable` (`tabular-nums` для всех цифр).
- **8 тем × 12 акцентов + 2 режима палитры:**
  - Темы: `graphite`, `amoled`, `light`, `paper`, `ocean`, `matcha`, `twilight`, `sakura`.
  - Акценты: `ochre`, `rose`, `coral`, `mint`, `cobalt`, `teal`, `lavender`, `lime`, `terracotta`, `sky`, `amber`, `steel`.
  - В разделе «Питание» весь интерфейс (Hero-аура, активные вкладки, рационы, время, кнопки) строго следует активной теме и `var(--accent)` — без фиксированных «залипших» жёлтых акцентов.
  - В режиме `uniform` («Строгий акцент») все вспомогательные цвета и полосы БЖУ сводятся к единому `var(--accent)`.

---

## 3. Как легко расширять приложение

### Добавить продукт в базу свободного ввода
1. Открой `src/data/foodDatabase.ts` и добавь строку в `RAW_FOODS` (`id`, название, синонимы, категория, ккал/Б/Ж/У на 100 г, вес по умолчанию и типовые единицы `U_PIECE` / `U_SLICE` / `U_CUP`).
2. Продукт сразу заработает в парсере `src/utils/foodParser.ts` и в автодополнении вкладки **«Записать»**.

### Добавить новое упражнение или рецепт
- Упражнение: добавь объект `Exercise` в `EXERCISES_LIBRARY` (`src/data/exercises.ts`) — сразу появится в шторке **«Заменить упражнение»**.
- Рецепт: добавь объект `Recipe` в `RECIPES` (`src/data/recipes.ts`) — сразу заработает в списке рецептов, подборе и списке покупок.

### Добавить тему или акцент
1. Добавь ID в `ThemeId` / `AccentId` (`src/types/app.ts`).
2. Пропиши переменные в `src/index.css` под `html[data-theme="..."]` или `html[data-accent="..."]` (включая ветку контраста для `light` и `paper`).
3. Добавь карточку и `statusBarHex` в `src/design-system/themes.ts` и обнови `VALID_THEMES` / `VALID_ACCENTS` в `src/storage/storage.ts`.

---

## 4. Версионирование данных и миграции
- Данные хранятся в `localStorage` под ключом `forma_pwa_state_v1` с `schemaVersion: 7`.
- Все сохранения и JSON-бэкапы `v1–v6` мигрируются без потерь в `src/storage/storage.ts` (автоматически добавляется `freeFoodEntries: []` на каждый день).

---

## 5. Производительность (120 Гц на Android) и плавные переходы
- Запрещены `backdrop-blur`, `filter: blur`, `transition-all` и `background-attachment: fixed`.
- Все шторки (`ModalDialog`), включая **«Заморозить серию»** (`SickModeSheet`), Настройки, Сводку дня и Замену упражнения, имеют асимметричную плавную анимацию входа (`340ms`) и выхода (`220ms`) с сохранением DOM до окончания закрытия.
- График веса (`WeightChart.tsx`) строит EWMA-тренд, сырые точки и вертикальные отклонения на чистом SVG с `stroke-dashoffset`-прорисовкой и фиксированной шапкой скраббинга (`0` скачков вёрстки).
- Тики таймера изолированы в `TimerContext.tsx`; сохранение в `localStorage` отложено через `createDeferredSaver`.

---

## 6. Постоянная подпись `.apk` и автообновления (OTA)
- Постоянный ключ `forma-release.jks` хранится вне репозитория (`C:\Users\mihai\.gemini\keys\forma-release.jks`) и подключён через секреты GitHub (`ANDROID_KEYSTORE_*`).
- Workflow `.github/workflows/build-android-apk.yml` подписывает `Forma-vX.Y.Z.apk` постоянным ключом и собирает OTA-бандл `forma-web-vX.Y.Z.zip` для `@capgo/capacitor-updater`.
- Для нового релиза обнови версию в `package.json`, `android/app/build.gradle` и `src/storage/updater.ts`, прогони `pnpm check`, `pnpm build`, `pnpm build:android`, `pnpm exec cap sync android`, закоммить и запушь в `main`.
