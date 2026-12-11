# Архитектура приложения «Форма» v3.0

«Форма» — персональное офлайн-приложение для домашних тренировок, контроля питания, рецептов без блендера, учёта столовой и дневника прогресса. Работает в двух форматах из одной кодовой базы:
- **Android-приложение (`.apk`)** через Capacitor 9 (`pnpm build:android` → `dist/` с `base: '/'`) с поддержкой встроенных **OTA-обновлений интерфейса** (`@capgo/capacitor-updater`, self-hosted через GitHub Releases);
- **Веб-PWA** на GitHub Pages (`pnpm build` → `dist/` с `base: '/forma-dom/'` и Service Worker).

---

## 1. Структура папок (`src/`)

```text
src/
├── design-system/      # 8 тем × 12 акцентов, ParticleLayer (120 Гц Canvas), ActivityRings, RollingNumber, BrandMark, BottomNav, ModalDialog
├── data/               # Чистые типизированные данные отдельно от UI
│   ├── exercises.ts    # Библиотека домашних упражнений (39 шт. по 7 мышечным группам)
│   ├── workouts.ts     # Недельное расписание, программы дней, разминки, 4 ступени прогрессии
│   ├── recipes.ts      # 24 рецепта без блендера + теги продуктов для офлайн-подбора
│   ├── cafeteria.ts    # Каталог блюд студенческой столовой с КБЖУ на 100 г
│   └── nutrition.ts    # Ориентиры КБЖУ, 4 рациона, нелюбимые по умолчанию, список покупок
├── storage/            # Локальное хранилище, версионирование схемы, нативный мост и автообновления
│   ├── storage.ts      # schemaVersion: 6 (3 режима анимаций, 8 тем, 12 акцентов), миграции v1–v5 → v6, дебаунс сохранения, JSON-бэкап
│   ├── native.ts       # Capacitor StatusBar, Haptics, KeepAwake, кнопка «Назад» Android
│   └── updater.ts      # Чекер релизов GitHub API (кэш 3 ч) + self-hosted OTA через @capgo/capacitor-updater
├── context/
│   ├── AppContext.tsx  # Основное состояние приложения (без тиков таймера)
│   └── TimerContext.tsx# Изолированный контекст таймера отдыха/планки/готовки (для стабильных 120 Гц)
├── features/           # Экраны и компоненты по доменам
│   ├── today/          # Главный экран дня: живые плитки воды (аква), креатина (розовый), сна (лавандовый), 1-тап выбор рациона
│   ├── workouts/       # Тренировка, выделение активного упражнения, SVG-схемы, модалка замены и итогов с конфетти
│   ├── nutrition/      # Рационы, офлайн-подбор по ингредиентам, столовая, рецепты, покупки, нелюбимое
│   ├── calendar/       # Живой календарь статусов, сводка дня, паспорт прогресса, интерактивный сплайн-график веса (WeightChart)
│   └── settings/       # 8 тем, 12 акцентов, режим цветов, «Спокойные анимации», проверка обновлений (UpdateSheet), JSON-бэкап
├── hooks/              # useWakeLock (Capacitor KeepAwake + Web Wake Lock API)
├── types/              # Строгие TypeScript-интерфейсы (src/types/app.ts)
└── utils/              # Даты/серии, статистика тренировок, движок подбора рецептов, звук/вибрация
```

---

## 2. Дизайн-система (`unslop`) и шрифты
- **Локальные шрифты (100% офлайн с полной кириллицей):**
  - заголовки: `Geologica Variable`;
  - основной текст: `Onest Variable`;
  - цифры, таймеры, веса и граммовки: `JetBrains Mono Variable` (`tabular-nums`).
- **8 тем × 12 акцентов + 2 режима цвета:**
  - Темы: `graphite`, `amoled`, `light`, `paper`, `ocean`, `matcha`, `twilight`, `sakura`.
  - Акценты: `ochre`, `rose`, `coral`, `mint`, `cobalt`, `teal`, `lavender`, `lime`, `terracotta`, `sky`, `amber`, `steel`.
  - Режим `vivid` («Живые цвета по разделам», по умолчанию): креатин (`--creatine`), вода (`--water`), сон (`--sleep`), питание (`--food`).
  - Режим `uniform` («Единый строгий акцент»): все семантические цвета перенаправляются на `var(--accent)`.

---

## 3. Как легко расширять приложение

### Добавить новое упражнение
1. Открой `src/data/exercises.ts`.
2. Добавь объект `Exercise` в `EXERCISES_LIBRARY` с уникальным `id`, `muscleGroup` и `diagram`.
3. Оно автоматически появится в шторке **«Заменить упражнение»**.

### Добавить новый рецепт
1. Открой `src/data/recipes.ts` и добавь объект `Recipe` в `RECIPES`.
2. Рецепт сразу заработает в списке рецептов, в офлайн-подборе по ингредиентам, в кнопке «В покупки» и в фильтре нелюбимых продуктов.

### Добавить тему или акцент
1. Добавь ID в `ThemeId` / `AccentId` (`src/types/app.ts`).
2. Пропиши переменные в `src/index.css` под `html[data-theme="..."]` или `html[data-accent="..."]` (не забудь ветку контраста для светлых тем `light` и `paper`).
3. Добавь карточку превью и `statusBarHex` в `src/design-system/themes.ts` и обнови `VALID_THEMES` / `VALID_ACCENTS` в `src/storage/storage.ts`.

---

## 4. Версионирование данных и миграции
- Данные хранятся в `localStorage` под ключом `forma_pwa_state_v1` с полем `schemaVersion` (сейчас `6`).
- При добавлении новых полей обнови `CURRENT_SCHEMA_VERSION` и логику в `migrateState()` (`src/storage/storage.ts`).
- Любые старые сохранения и JSON-бэкапы `v1–v5` мигрируются без потерь (включая старые темы `warm` → `sakura`, акценты `sage` → `mint`, `plum` → `rose` и `calmMotion` → `motionIntensity`).
- Подробное описание дизайн-принципов релиза `v3.0` вынесено в `DESIGN_SYSTEM_V3.md`.

---

## 5. Производительность (120 Гц на Android)
- Запрещены `backdrop-blur`, `filter: blur`, `transition-all` и `background-attachment: fixed`.
- Все анимации (розовая таблетка креатина + искорки, уровень воды, пружинные чекбоксы, конфетти итогов, Bottom Sheet) работают строго на `transform`, `opacity` и `stroke-dashoffset`.
- В настройках есть переключатель **«Спокойные анимации»** (`data-motion="calm"`).
- Тики таймера изолированы в `TimerContext.tsx` и перерисовывают только `ActiveTimerBar.tsx`.
- Сохранение в `localStorage` отложено через `createDeferredSaver` (дебаунс + `requestIdleCallback` + сброс на `pagehide`/`visibilitychange`).

---

## 6. Постоянная подпись `.apk` и автообновления (OTA)

### Постоянная подпись без конфликтов
- Ключ подписи `forma-release.jks` хранится **вне репозитория** (`C:\Users\mihai\.gemini\keys\forma-release.jks`) и загружен в секреты GitHub (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`).
- Workflow `.github/workflows/build-android-apk.yml` подписывает релиз строго этим ключом и автоматически вычисляет монотонно растущий `versionCode` — все обновления `.apk` ставятся поверх старой версии без удаления приложения и без потери данных.

### Встроенные автообновления внутри приложения
- Приложение раз в 3 часа (или по кнопке **«Проверить обновления»** в Настройках) проверяет последний релиз на `https://api.github.com/repos/L1nex-x/forma-dom/releases/latest`.
- **Веб-обновление без переустановки `.apk` (OTA):** если в релизе прикреплён `forma-web-vX.Y.Z.zip` и нативная оболочка не менялась, `@capgo/capacitor-updater` скачивает свежий бандл прямо внутри приложения и применяет его в один тап — без повторной установки `.apk` и без окна Google Play Защиты.
- **Фоллбэк на `.apk`:** в той же шторке обновления всегда доступна прямая ссылка на `Forma-vX.Y.Z.apk` (нужна, только если обновились нативные плагины или Android-код).

### Как выпустить новую версию
1. Обнови версию в `package.json`, `android/app/build.gradle` (`versionName`) и `APP_VERSION` в `src/storage/updater.ts`.
2. Выполни локально:
   ```powershell
   pnpm check
   pnpm build
   pnpm build:android
   pnpm exec cap sync android
   ```
3. Закоммить и запушь в `main`:
   ```powershell
   git add -A
   git commit -m "Release v2.x.x"
   git push
   ```
4. GitHub Actions автоматически обновит веб-PWA и создаст GitHub Release с подписанным `Forma-v2.x.x.apk` и OTA-архивом `forma-web-v2.x.x.zip`.
