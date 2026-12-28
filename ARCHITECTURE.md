# Архитектура приложения «Форма» v6.2.3

«Форма» — персональное мобильное приложение для домашних тренировок, питания и восстановления, рассчитывающее нагрузку и суточные нормы от реальных данных пользователя:
- **Авторская нативная дизайн-система v6.2 (гибрид «Спортивная типографика» + 120 Гц + OKLCH-гармония):**
  - Типографическая пара (100% офлайн `.woff2`, 0 внешних CDN): **`Oswald Variable`** (заголовки, названия дней и крупные hero-цифры `.metric-display`) + **`Manrope Variable`** (основной интерфейс, списки, контролы и честные табличные цифры `.metric-inline`).
  - Нативная иерархия кнопок и вкладок без шаблонных однотипных коробок: полноширинные капсульные `.btn-primary` (OKLCH-контраст WCAG AA+ под любую тему и цвет RGB-круга), открытые редакционные секции с `1px` делителями, воздушная нижняя навигация `BottomNav` (скользящая линия на GPU `translateX`) и открытый `SegmentedControl` со скользящим подчёркиванием.
  - **Перцептивная адаптация всех цветов (`colorMath.ts`):** единый OKLCH/OKLab-гармонизатор динамически адаптирует семантические цвета (`water`, `sage`, `terracotta`, `sleep`, `creatine`, `steel`) и **16 благородных оттенков добавок** (`--supp-*`) под каждую из 8 тем (тёмные, OLED, цветные `ocean`/`matcha`/`twilight`/`sakura` и светлые `light`/`paper`) с гарантированным контрастом ≥ WCAG AA.
  - Строгий технический предохранитель 120 Гц: ноль `backdrop-filter: blur` / `filter: blur`, ноль `transition: all`, ноль анимаций `height`/`width`, `0 Long Tasks`.
- **Трекер сна и безлимитные досыпы (`schemaVersion: 18`):**
  - Встроенный 120 Гц барабан-пикер «Лёг / Встал» (`SleepTimeWheelPicker` + `SleepTrackerModal`): свободная инерция (`scroll-snap-type: y mandatory` + `scroll-snap-stop: normal` + `overscroll-behavior-y: contain`, пассивные слушатели), локальная подсветка центрального элемента внутри `memo(WheelColumn)` без ре-рендера модалки во время флинга, разрыв петли `scroll -> scrollTop`, троттлинг хаптика (48 мс + пропуск на высокой скорости), коммит на остановке (`scrollend` / `scrollsnapchange` / `90 мс` idle) и гарантированный `flush()` при немедленном нажатии «Сохранить». Дополнительно — точные степперы `−15м / −5м / Сейчас / +5м / +15м` (жёсткий упор ночного сна `30 мин – 16 ч`) и пресеты длительности.
  - Режим **«Поспал ещё»** (дневной сон / досып): без жёсткого 6-часового потолка (до 24 ч), быстрые чипы (`20м`, `30м`, `45м`, `1ч`, `1ч 30м`), несколько досыпов за день, редактирование, удаление и честное суммирование в общий сон (`7ч 15м + 45м`).
- **Вода и универсальный автоучёт напитков (`hydration.ts`):**
  - Наполняющийся сосуд воды (`WaterDropIcon` с GPU-уровнем `transform: translateY`), быстрые пресеты (`+150 / +250 / +500`) и точный ввод любого объёма (`WaterInputModal`).
  - Автоматический расчёт вклада напитков в воду (`100%` вода/молоко/кефир/протеин/гейнер/травяной чай/изотоник; `80%` кофе/чёрный и зелёный чай/сок/морс/газировка/энергетик; `0%` алкоголь) из всех источников ввода (камера, текст, этикетка/упаковка, онлайн-поиск, базовые офлайн-предложения, повтор, комбо, вечерний добор) с `DrinkHydrationPill` и автоматическим откатом при удалении записи.
- **Тренировки, кинематические схемы и редактирование инвентаря:**
  - Кинематический векторный движок (`ExerciseTechniqueSchematic` + `exerciseSchematics.ts`) для всех 85+ упражнений (включая 17 односторонних сцен «одной рукой» / «на одной ноге»), покрытый автоматическим валидатором пропорций костей и анатомических сгибов суставов (`pnpm test:schematics`).
  - Прямое редактирование веса, количества и названия уже добавленного инвентаря с мгновенным пересчётом рекомендаций.
- **Ускоренная и умная ИИ-камера питания v6.2.3 (`foodVision.ts`, `onlineFoodSearch.ts`, `FoodPhotoScannerModal.tsx`, `FoodClarificationSheet.tsx`):**
  - Основная модель **`gemini-3.5-flash-lite`** с `thinkingConfig: { thinkingLevel: 'minimal' }`, `mediaResolution` (`MEDIUM` для блюд, `HIGH` для этикеток/упаковок), ограниченным `maxOutputTokens`, автоматическим резервом **`gemini-3.1-flash-lite`** при 429/5xx/таймауте и поэтапным fallback при структурном HTTP 400 (снятие `responseSchema`/`mediaResolution` → минимальный JSON без ограничений). Раздельная диагностика ошибок (сеть, таймаут, регион/VPN, ключ, битое фото, схема) с `console.warn`.
  - **Полноценная поддержка напитков во всех режимах (включая `0 ккал`):** вода, чай, кофе, соки, морсы, газировки обычные и Zero, энергетики, молоко, кефир, питьевые йогурты, смузи, коктейли, лимонады, квас и др. всегда валидны в фото, этикетках, текстовом разборе и онлайн-поиске, автоматически получают единицы `мл` и рассчитывают `hydrationMl` (`DrinkHydrationPill`).
  - **Полностью необязательные уточнения:** вопросы (`0–3`) генерируются только при реальной неоднозначности на фото (скрытая начинка, масло/соус, сахар в напитке); по умолчанию выбрано `0` опций, сохранение исходного блюда доступно в **1 тап** без блокировок, а при `0` вопросах сразу открывается редактор позиций.
  - **Агрегация готовых блюд:** любое готовое/составное блюдо (пирожок с картошкой, бургер, пицца, пельмени, борщ, шаурма, сырники, сэндвич, роллы и т.п.) возвращается **целиком одной позицией** с общим весом и КБЖУ без дробления на сырые ингредиенты (муку, масло, воду, соль); разделение на несколько строк допускается только для физически отдельных блюд на тарелке.
  - **Режим «Этикетка» (таблица КБЖУ + лицевая сторона / логотип):** равноправно распознаёт как обратную сторону с таблицей пищевой ценности (`recognitionSource: 'table'`), так и лицевую сторону упаковки / бренд / логотип (`recognitionSource: 'front_pack'`) с подстановкой стандартного веса упаковки (`packageAmountEstimated: true`) при обрезанной массе нетто и мгновенной правкой граммовки.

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
- Версия: `6.2.3` (`versionCode 60203`), `schemaVersion: 18`, ключ `forma_pwa_state_v1`, 100% обратная совместимость `v1–v18`.
- Автотесты: `pnpm test:weekday` (`tests/weekday-selection.test.ts`), `pnpm test:migration` (`tests/migration-v17.test.ts`), `pnpm test:schematics` (`tests/schematics-validator.test.ts`).
- Проверка перед пушем: `pnpm test:weekday && pnpm test:migration && pnpm test:schematics && pnpm exec tsc -b && pnpm exec biome check . && pnpm build:android && pnpm exec cap sync android && pnpm build`.
