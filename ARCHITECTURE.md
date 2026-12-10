# Архитектура приложения «Форма» v2.1

«Форма» — персональное офлайн-приложение для домашних тренировок, контроля питания, рецептов без блендера, учёта столовой и дневника прогресса. Работает в двух форматах из одной кодовой базы:
- **Android-приложение (`.apk`)** через Capacitor 9 (`pnpm build:android` → `dist/` с `base: '/'`);
- **Веб-PWA** на GitHub Pages (`pnpm build` → `dist/` с `base: '/forma-dom/'` и Service Worker).

---

## 1. Структура папок (`src/`)

```text
src/
├── design-system/      # Темы, акценты, BrandMark, ProgressRing, SegmentedControl, Bottom Sheet (ModalDialog), плавающая навигация
├── data/               # Чистые типизированные данные отдельно от UI
│   ├── exercises.ts    # Библиотека домашних упражнений (39 шт. по 7 мышечным группам)
│   ├── workouts.ts     # Недельное расписание, программы дней, разминки, 4 ступени прогрессии
│   ├── recipes.ts      # 24 рецепта без блендера + теги продуктов для офлайн-подбора
│   ├── cafeteria.ts    # Каталог блюд студенческой столовой с КБЖУ на 100 г
│   └── nutrition.ts    # Ориентиры КБЖУ, 4 рациона, нелюбимые по умолчанию, список покупок
├── storage/            # Локальное хранилище, версионирование схемы и нативный мост Android
│   ├── storage.ts      # schemaVersion: 4 (профиль + замеры тела), миграции v1/v2/v3 → v4, дебаунс сохранения, JSON-бэкап
│   └── native.ts       # Capacitor StatusBar, Haptics, KeepAwake, кнопка «Назад» Android
├── context/
│   ├── AppContext.tsx  # Основное состояние приложения (без тиков таймера)
│   └── TimerContext.tsx# Изолированный контекст таймера отдыха/планки/готовки (для стабильных 120 Гц)
├── features/           # Экраны и компоненты по доменам
│   ├── today/          # Главный экран дня, вода, креатин, сон, План Б, «Болею / Пауза»
│   ├── workouts/       # Тренировка, карточки упражнений, SVG-схемы, модалка замены и итогов
│   ├── nutrition/      # Рационы, офлайн-подбор по ингредиентам, столовая, рецепты, покупки, нелюбимое
│   ├── calendar/       # Живой календарь статусов, карточка сводки дня с заметкой, график веса
│   └── settings/       # Темы, акценты, плотность, шрифт, тумблеры подсказок, JSON-бэкап
├── hooks/              # useWakeLock (Capacitor KeepAwake + Web Wake Lock API)
├── types/              # Строгие TypeScript-интерфейсы (src/types/app.ts)
└── utils/              # Даты/серии, статистика тренировок, движок подбора рецептов, звук/вибрация
```

---

## 2. Как легко расширять приложение

### Добавить новое упражнение
1. Открой `src/data/exercises.ts`.
2. Добавь новый объект `Exercise` в массив `EXERCISES_LIBRARY` с уникальным `id`, нужной `muscleGroup` и подходящей схемой `diagram`.
3. Упражнение автоматически появится в модалке **«Заменить упражнение»**.
4. Если нужно добавить его в конкретный день по умолчанию — укажи его `id` в массиве `exerciseIds` нужного дня в `src/data/workouts.ts`.

### Добавить новый рецепт
1. Открой `src/data/recipes.ts`.
2. Добавь объект `Recipe` в массив `RECIPES` (укажи `category`, `kcal/protein/fat/carbs`, `ingredientTags` в нижнем регистре, `substitutes`, `ingredients`, `shoppingEntries` и `steps`).
3. Рецепт сразу заработает и в списке рецептов, и в офлайн-подборе **«Что приготовить из моих ингредиентов»**, и в кнопке **«В покупки»**, и в фильтре нелюбимых продуктов.

### Добавить блюдо столовой
1. Открой `src/data/cafeteria.ts`.
2. Добавь объект `CafeteriaCatalogItem` в массив `CAFETERIA_CATALOG` (укажи `defaultGrams`, `kcalPer100g`, `proteinPer100g`).

### Добавить новую тему или акцентный цвет
1. Добавь ID темы/акцента в типы `ThemeId` / `AccentId` (`src/types/app.ts`).
2. Пропиши CSS-переменные в `src/index.css` под `html[data-theme="..."]` или `html[data-accent="..."]`.
3. Добавь описание и цвета превью в `THEMES` / `ACCENTS` (`src/design-system/themes.ts`) и в массивы валидации `VALID_THEMES` / `VALID_ACCENTS` (`src/storage/storage.ts`).

---

## 3. Версионирование данных и миграции
- Все пользовательские данные хранятся в `localStorage` под ключом `forma_pwa_state_v1` с полем `schemaVersion` (сейчас `4`).
- При добавлении новых полей в `AppState` обнови `CURRENT_SCHEMA_VERSION` и нормализацию в `migrateState()` (`src/storage/storage.ts`).
- Любые старые сохранённые состояния и JSON-бэкапы v1/v2 автоматически дозаполняются новыми полями без потери истории тренировок, замеров веса и дневных отметок.

---

## 4. Производительность (120 Гц на Android)
- Запрещены `backdrop-blur`, `filter: blur`, `transition-all` и `background-attachment: fixed`.
- Тики таймера полностью изолированы в `TimerContext.tsx` и обновляют только `ActiveTimerBar.tsx`.
- Запись в `localStorage` отложена через `createDeferredSaver` (дебаунс + `requestIdleCallback` + сброс на `pagehide`/`visibilitychange`).
- Скрытые SVG-схемы, описания рецептов и мини-история монтируются лениво только при раскрытии `<details>`.

---

## 5. Как выпустить новую версию `.apk` и PWA

Локальный Android Studio не нужен — `.apk` автоматически собирается в GitHub Actions.

1. Обнови версию в `package.json` (`"version": "2.x.x"`) и в `android/app/build.gradle` (`versionCode` и `versionName`).
2. Проверь код локально:
   ```powershell
   pnpm check
   pnpm build
   pnpm build:android
   ```
3. Закоммить и запушь изменения в ветку `main`:
   ```powershell
   git add -A
   git commit -m "Release v2.x.x"
   git push
   ```
4. В репозитории автоматически запустятся два workflow:
   - **Deploy to GitHub Pages** (`.github/workflows/deploy.yml`) — обновляет веб-PWA;
   - **Build Android APK** (`.github/workflows/build-android-apk.yml`) — собирает и подписывает установочный `Forma-v2.x.x.apk` и прикрепляет его к **GitHub Releases** и к артефактам workflow.
5. Для стабильной подписи обновлений поверх уже установленного `.apk` (чтобы Android ставил апдейт без удаления старого приложения) можно один раз сохранить свой keystore в секретах репозитория (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`). Без секретов workflow создаст детерминированную подпись на время сборки.
