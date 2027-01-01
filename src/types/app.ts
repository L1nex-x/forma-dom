export type FitnessGoal = 'bulk' | 'recomp' | 'strength' | 'cut' | 'tone';

export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';

export type EquipmentCategory =
  | 'dumbbell'
  | 'barbell'
  | 'kettlebell'
  | 'pullup_bar'
  | 'dip_bars'
  | 'bands'
  | 'bench'
  | 'backpack'
  | 'bodyweight'
  | 'other';

export interface EquipmentItem {
  id: string;
  name: string;
  category: EquipmentCategory;
  weightKg?: number;
  isAdjustable?: boolean;
  minWeightKg?: number;
  maxWeightKg?: number;
  quantity: 1 | 2;
  notes?: string;
}

export interface GeneratedProgramDay {
  weekdayIndex: number;
  workoutId: WorkoutId;
  title: string;
  subtitle: string;
  exerciseIds: string[];
  targetSetsMap?: Record<string, number>;
  targetRepsMap?: Record<string, string>;
  targetLoadMap?: Record<string, string>;
}

export type SportKind =
  | 'football'
  | 'basketball'
  | 'volleyball'
  | 'swimming'
  | 'martial_arts'
  | 'running'
  | 'calisthenics'
  | 'gym'
  | 'cycling'
  | 'tennis'
  | 'gymnastics'
  | 'custom';

export type SportStatus = 'active' | 'recent_break' | 'medium_break' | 'long_break';

export interface SportExperienceEntry {
  id: string;
  sport: SportKind;
  customName?: string;
  /** Стаж в месяцах (например 6 мес или 60 мес = 5 лет) */
  durationMonths: number;
  status: SportStatus;
}

export type BodyFactorId =
  | 'strong_legs_focus_upper'
  | 'sensitive_knees'
  | 'sensitive_ankles'
  | 'sensitive_shoulders'
  | 'sensitive_lower_back'
  | 'sensitive_wrists'
  | 'good_cardio'
  | 'long_break_gentle_return';

export interface AthleticBackground {
  sportHistory: SportExperienceEntry[];
  bodyFactors: BodyFactorId[];
  experienceNote: string;
}

export interface GeneratedProgram {
  id: string;
  createdAt: string;
  source: 'ai' | 'offline';
  goal: FitnessGoal;
  workoutsPerWeek: number;
  summary: string;
  /** Конкретные пункты «Как учтён твой опыт» (спорт, перерыв, суставы) */
  backgroundAdaptations?: string[];
  days: GeneratedProgramDay[];
}

export type TabId = 'today' | 'workout' | 'nutrition' | 'progress';

export type WorkoutId = 'upper1' | 'lower1' | 'upper2' | 'lower2' | 'bonus' | 'planB';

export type ThemeId =
  | 'graphite'
  | 'amoled'
  | 'light'
  | 'paper'
  | 'ocean'
  | 'matcha'
  | 'twilight'
  | 'sakura';

export type AccentId =
  | 'ochre'
  | 'rose'
  | 'coral'
  | 'mint'
  | 'cobalt'
  | 'teal'
  | 'lavender'
  | 'lime'
  | 'terracotta'
  | 'sky'
  | 'amber'
  | 'steel';

export type ColorMode = 'vivid' | 'uniform';

export type MotionIntensity = 'max' | 'moderate' | 'calm';

export type DensityMode = 'standard' | 'compact';

export type FontSizeMode = 'normal' | 'large';

export type MuscleGroup = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'legs' | 'core';

export type DiagramKey =
  | 'pushup'
  | 'barbell-row'
  | 'overhead-press'
  | 'decline-pushup'
  | 'bicep-curl'
  | 'bulgarian-split'
  | 'front-squat'
  | 'rdl'
  | 'calf-raise'
  | 'plank'
  | 'floor-press'
  | 'one-arm-row'
  | 'narrow-pushup'
  | 'lateral-raise'
  | 'french-press'
  | 'reverse-lunge'
  | 'glute-bridge'
  | 'leg-raise'
  | 'crunches'
  | 'upright-row'
  | 'bench-dip'
  | 'pike-pushup'
  | 'floor-fly'
  | 'rear-delt-fly'
  | 'hammer-curl'
  | 'wall-sit'
  | 'sumo-squat'
  | 'dead-bug'
  | 'side-plank'
  | 'superman'
  | 'one-arm-floor-press'
  | 'one-arm-floor-fly'
  | 'one-arm-overhead-press'
  | 'one-arm-lateral-raise'
  | 'leaning-lateral-raise'
  | 'one-arm-rear-delt-fly'
  | 'one-arm-upright-row'
  | 'one-arm-hammer-curl'
  | 'concentration-curl'
  | 'seated-wrist-curl'
  | 'one-arm-overhead-ext'
  | 'tricep-kickback'
  | 'archer-pushup'
  | 'single-leg-rdl'
  | 'single-leg-calf-raise';

export interface ExerciseTechnique {
  steps: string[];
  mistakes: string[];
  breathing: string;
  eyeSafety: string;
}

export type UnilateralLimb = 'arm' | 'leg' | 'side';

export interface Exercise {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  equipment: string;
  defaultLoad: string;
  loadOptions: string[];
  sets: number;
  repsLabel: string;
  defaultReps: number;
  isTimed?: boolean;
  perSide?: boolean;
  /** Явная пометка одностороннего упражнения (для 2-фазного указания Правая/Левая во время подхода) */
  unilateral?: UnilateralLimb;
  restSeconds: number;
  diagram: DiagramKey;
  shortCue: string;
  technique: ExerciseTechnique;
  isCustom?: boolean;
}

export interface WarmupItem {
  id: string;
  label: string;
  reps: string;
}

export interface WorkoutPlan {
  id: WorkoutId;
  shortTitle: string;
  dayBadge: string;
  title: string;
  subtitle: string;
  durationLabel: string;
  warmupType: 'upper' | 'lower' | 'full';
  weekdayIndex?: number;
  isPlanB?: boolean;
  isBonus?: boolean;
  note?: string;
  exerciseIds: string[];
}

export interface ProgressionStage {
  stage: 1 | 2 | 3 | 4;
  title: string;
  period: string;
  summary: string;
  howTo: string[];
}

export interface SetLog {
  reps: number;
  load: string;
  completed: boolean;
}

export type RestTimerPreset = 45 | 60 | 90 | 120;

export interface RestTimerSettings {
  /** Автоматически запускать таймер отдыха при отметке подхода */
  autoStart: boolean;
  /** Быстрый пресет отдыха по умолчанию (45 / 60 / 90 / 120 сек) */
  defaultSeconds: RestTimerPreset;
  /** Использовать выбранный пресет вместо времени упражнения */
  overrideExerciseRest: boolean;
}

export interface CustomWorkoutTemplate {
  id: string;
  title: string;
  subtitle: string;
  warmupType: 'upper' | 'lower' | 'full';
  exerciseIds: string[];
  createdAt: string;
}

export interface SavedFoodTemplate {
  id: string;
  name: string;
  grams: number;
  isLiquid?: boolean;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  /** Опциональный вклад напитка в воду (мл) для повторного добавления в 1 тап */
  hydrationMl?: number;
}

export interface MealComboItem {
  id: string;
  foodId?: string;
  name: string;
  grams: number;
  isLiquid?: boolean;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
}

export interface MealCombo {
  id: string;
  name: string;
  items: MealComboItem[];
  totalGrams: number;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  createdAt: string;
  lastUsedAt?: string;
}

export type ProgressPhotoPose = 'front' | 'side' | 'back';

export interface ProgressPhotoMeta {
  id: string;
  dateKey: string;
  pose: ProgressPhotoPose;
  weightKg?: number;
  createdAt: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
}

export type EffortRating = 'easy' | 'normal' | 'hard' | 'limit';
export type SessionEffortRating = 'easy' | 'normal' | 'hard' | 'too-hard';

export interface PlannedExerciseTarget {
  targetSets: number;
  targetReps: number;
  targetLoad: string;
  targetRestSeconds: number;
}

export interface LevelUpRecord {
  id: string;
  dateKey: string;
  fromExerciseId: string;
  fromName: string;
  toExerciseId: string;
  toName: string;
  workoutId?: WorkoutId;
  slotIndex?: number;
}

export interface CalorieCoachAdjustment {
  id: string;
  dateKey: string;
  deltaKcal: number;
  deltaProtein: number;
  reason: string;
}

export interface ActiveWorkoutSession {
  dateKey: string;
  workoutId: WorkoutId;
  /** Если запущен пользовательский шаблон из конструктора */
  customWorkoutId?: string;
  customTitle?: string;
  warmupDone: string[];
  /** Итоговый порядок упражнений в текущей сессии (с учётом замен) */
  exerciseIds?: string[];
  sets: Record<string, SetLog[]>;
  /** Оценка усилия (RPE) по каждому упражнению в сессии */
  exerciseEffort?: Record<string, EffortRating>;
  /** Если пользователь нажал «Вернуть базовый план» на текущую сессию */
  useBaselinePlan?: boolean;
  /** Запланированные цели движка на старт сессии (для сравнения «цель vs факт») */
  plannedTargets?: Record<string, PlannedExerciseTarget>;
  /** Отметка выполненного подводящего разминочного подхода по упражнению (не влияет на статистику рабочих сетов) */
  warmupSetsDone?: Record<string, boolean>;
  startedAt: string;
  isRampUp?: boolean;
  /** Разгрузочная сессия (−30% объёма для суперкомпенсации) */
  isDeload?: boolean;
}

export interface CompletedWorkoutLog {
  id: string;
  dateKey: string;
  workoutId: WorkoutId;
  customWorkoutId?: string;
  customTitle?: string;
  isPlanB: boolean;
  isRampUp?: boolean;
  isDeload?: boolean;
  durationMinutes?: number;
  completedAt: string;
  totalSetsDone: number;
  exerciseIds?: string[];
  exercises: Record<string, SetLog[]>;
  exerciseEffort?: Record<string, EffortRating>;
  /** Общее ощущение тяжести всей тренировки (выбирается на экране итогов) */
  sessionEffort?: SessionEffortRating;
  /** Цели, с которыми начиналась тренировка (для сравнения «цель vs факт») */
  plannedTargets?: Record<string, PlannedExerciseTarget>;
}

export interface WorkoutPrItem {
  exerciseId: string;
  exerciseName: string;
  isTimed: boolean;
  previousBest: number;
  newBest: number;
}

export interface WorkoutSummaryData {
  logId: string;
  workoutId: WorkoutId;
  customWorkoutId?: string;
  workoutTitle: string;
  durationMinutes: number;
  totalSetsDone: number;
  totalReps: number;
  totalPlankSeconds: number;
  isRampUp: boolean;
  isDeload?: boolean;
  isPlanB: boolean;
  exerciseIds: string[];
  initialSessionEffort: SessionEffortRating;
  newPrs: WorkoutPrItem[];
}

export type MealPlanId = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface MealItem {
  id: string;
  time: string;
  label: string;
  description: string;
  approxMacros: string;
  approxKcal: number;
  approxProtein: number;
  hasCreatine?: boolean;
  tip?: string;
}

export interface MealPlan {
  id: MealPlanId;
  /** 0 = Вс, 1 = Пн ... 6 = Сб */
  weekdayIndex: number;
  name: string;
  shortName: string;
  totalKcal: number;
  totalProtein: number;
  totals: string;
  meals: MealItem[];
}

export type ShoppingCategory = 'proteins' | 'carbs' | 'fats' | 'produce' | 'snacks';

export type RecipeCategory = 'breakfast' | 'snack' | 'main' | 'evening';

export interface RecipeShoppingEntry {
  category: ShoppingCategory;
  name: string;
}

export interface Recipe {
  id: string;
  title: string;
  category: RecipeCategory;
  prepTime: string;
  timerSeconds?: number;
  timerLabel?: string;
  yieldNote: string;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  /** Нормализованные теги продуктов для 100% офлайн-подбора и фильтра нелюбимого */
  ingredientTags: string[];
  /** Короткие подсказки замены, если какого-то продукта нет дома */
  substitutes?: Record<string, string>;
  ingredients: string[];
  shoppingEntries?: RecipeShoppingEntry[];
  steps: string[];
}

export interface CafeteriaCatalogItem {
  id: string;
  name: string;
  category: 'first' | 'garnish' | 'protein' | 'salad' | 'bakery' | 'drink';
  defaultGrams: number;
  kcalPer100g: number;
  proteinPer100g: number;
  tags: string[];
}

export interface CafeteriaLogEntry {
  id: string;
  itemId?: string;
  name: string;
  grams: number;
  kcal: number;
  protein: number;
}

export interface DishIngredientBreakdownItem {
  id: string;
  name: string;
  grams: number;
  isLiquid?: boolean;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  /** Справочная база на 100 г для мгновенного локального пересчёта при ±10 г */
  kcalPer100g?: number;
  proteinPer100g?: number;
  fatPer100g?: number;
  carbsPer100g?: number;
}

export interface DishClarificationRecord {
  questionId: string;
  question: string;
  answers: string[];
}

export interface FreeFoodEntry {
  id: string;
  foodId?: string;
  name: string;
  brand?: string;
  grams: number;
  isLiquid?: boolean;
  unitSummary?: string;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  /** Источник записи: текст, онлайн-поиск, фото-сканер ИИ, этикетка OCR, рецепт, комбо, добор, повтор или старая столовая */
  source?:
    | 'text'
    | 'online'
    | 'photo'
    | 'label'
    | 'recipe'
    | 'combo'
    | 'topup'
    | 'favorite'
    | 'legacy-cafeteria';
  /** Распознанные компоненты блюда (для фото-сканера) */
  components?: string[];
  /** Поэлементный разбор состава блюда с весом и КБЖУ каждого ингредиента (v17) */
  ingredientsBreakdown?: DishIngredientBreakdownItem[];
  /** История ответов на уточняющие вопросы ИИ по блюду (v17) */
  clarifications?: DishClarificationRecord[];
  /** Свободная пометка пользователя при уточнении блюда (v17) */
  clarificationNote?: string;
  /** Уровень уверенности модели */
  confidence?: 'high' | 'medium' | 'low';
  /** Вклад напитка из этой записи в дневную воду в мл (v18+, опционально, откатывается при удалении) */
  hydrationMl?: number;
}

export type SleepInputMethod = 'arc' | 'wheel' | 'quick';

export interface SleepNapEntry {
  id: string;
  /** Длительность досыпа / дневного сна в минутах (5..1440) */
  durationMinutes: number;
  /** Локальное время добавления (HH:MM) */
  addedAt?: string;
  /** Короткая подпись (опционально) */
  label?: string;
}

export interface SleepLog {
  /** Время отхода ко сну (HH:MM, пустая строка если записан только дневной досып) */
  bedTime: string;
  /** Время пробуждения (HH:MM, пустая строка если записан только дневной досып) */
  wakeTime: string;
  /** Суммарная длительность сна за день (основной сон + все досыпы) */
  durationMinutes: number;
  /** Длительность основного ночного сна без досыпов (v18) */
  mainDurationMinutes?: number;
  /** Записи дополнительного сна / досыпа за день (v18) */
  naps?: SleepNapEntry[];
  /** Целевая длительность сна в минутах (по умолчанию 480 = 8 ч) */
  targetMinutes?: number;
  /** Способ ввода (барабан, быстрые кнопки или старый arc) */
  inputMethod?: SleepInputMethod;
}

export type SupplementTiming = 'morning' | 'day' | 'post_workout' | 'evening' | 'any';
export type SupplementColor =
  | 'creatine'
  | 'accent'
  | 'water'
  | 'sage'
  | 'sleep'
  | 'terracotta'
  | 'amber'
  | 'cobalt'
  | 'teal'
  | 'plum'
  | 'olive'
  | 'coral'
  | 'berry'
  | 'mint'
  | 'slate'
  | 'sand';

export interface SupplementItem {
  id: string;
  name: string;
  dose: string;
  timing: SupplementTiming;
  color: SupplementColor;
  enabled: boolean;
  isCustom?: boolean;
}

export interface ShoppingItem {
  id: string;
  category: ShoppingCategory;
  name: string;
  note?: string;
  checked: boolean;
  isCustom?: boolean;
}

export interface DailyLog {
  creatineDone: boolean;
  /** Отметки приёма добавок по ID (например { creatine: true, 'vitamin-d3': true }) */
  supplementsDone: Record<string, boolean>;
  waterMl: number;
  sleepChecked: boolean;
  /** Подробный интервал сна за день (время отхода, подъёма и длительность) */
  sleep?: SleepLog | null;
  selectedMealPlanId: MealPlanId;
  mealsDone: Record<string, boolean>;
  planBActive: boolean;
  cafeteriaFallback?: boolean;
  cafeteriaEntries: CafeteriaLogEntry[];
  freeFoodEntries: FreeFoodEntry[];
  note: string;
  sickDay?: boolean;
}

export interface WeightEntry {
  id: string;
  dateKey: string;
  kg: number;
  note?: string;
}

export interface UserProfile {
  age: number;
  heightCm: number;
  startWeightKg: number;
  startDateKey: string;
  goal: FitnessGoal;
  experienceLevel: ExperienceLevel;
  workoutsPerWeek: number;
  goalTitle: string;
  targetWeightMin: number;
  targetWeightMax: number;
  weeklyRateLabel: string;
  kcalMin: number;
  kcalMax: number;
  proteinMin: number;
  proteinMax: number;
  fatMin: number;
  fatMax: number;
  carbsMin: number;
  carbsMax: number;
  waterLiters: number;
  creatineGrams: number;
  athleticBackground?: AthleticBackground;
}

export interface BodyMeasurementEntry {
  id: string;
  dateKey: string;
  chestCm?: number;
  shouldersCm?: number;
  bicepsCm?: number;
  waistCm?: number;
  thighCm?: number;
  calfCm?: number;
  note?: string;
}

export interface ActiveTimer {
  kind: 'rest' | 'plank' | 'cook';
  label: string;
  totalSeconds: number;
  remainingSeconds: number;
  running: boolean;
  endsAtMs: number | null;
}

export interface SickModeState {
  active: boolean;
  startedDateKey: string | null;
  pausedWeekKeys: string[];
  /** Конкретные даты (YYYY-MM-DD), помеченные как «Болел / Пауза» для календаря */
  sickDateKeys: string[];
  rampUpRemaining: number;
}

export interface TipPreferences {
  showSleepHint: boolean;
  showProgressionHints: boolean;
  showEyeSafetyHint: boolean;
}

export interface AppearancePreferences {
  theme: ThemeId;
  accent: AccentId;
  /** Произвольный HEX-акцент с RGB-круга (null — используется один из 12 готовых пресетов) */
  customAccentHex?: string | null;
  colorMode: ColorMode;
  motionIntensity: MotionIntensity;
  /** Дублируется синхронно с motionIntensity === 'calm' для обратной совместимости */
  calmMotion: boolean;
  density: DensityMode;
  fontSize: FontSizeMode;
}

export interface AppState {
  schemaVersion: number;
  /** Дублируется для совместимости со старыми v1/v2 бэкапами */
  version: number;
  progressionStage: 1 | 2 | 3 | 4;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  keepScreenAwake: boolean;
  appearance: AppearancePreferences;
  tips: TipPreferences;
  profile: UserProfile;
  sickMode: SickModeState;
  /** Список нелюбимых продуктов (нормализованные строки в нижнем регистре) */
  dislikedFoods: string[];
  /** Постоянные замены упражнений по дням: workoutId -> Record<originalExId, replacementExId> */
  workoutOverrides: Partial<Record<WorkoutId, Record<string, string>>>;
  /** Пользовательские упражнения, добавленные вручную */
  customExercises: Exercise[];
  /** Пользовательские шаблоны тренировок (конструктор) */
  customWorkouts: CustomWorkoutTemplate[];
  /** Избранные ID рецептов */
  favoriteRecipeIds: string[];
  /** Избранные/закреплённые блюда для быстрого повтора в 1 тап */
  favoriteFoods: SavedFoodTemplate[];
  /** Пользовательские «комбо-блюда» из 2+ позиций для добавления в 1 тап */
  mealCombos: MealCombo[];
  /** Реальный домашний инвентарь пользователя (ручной ввод + ИИ-камера) */
  equipmentInventory: EquipmentItem[];
  /** Последняя применённая персональная программа тренировок */
  generatedProgram?: GeneratedProgram | null;
  /** ISO-ключ недели (YYYY-Www), для которой пользователь уже посмотрел/свернул Итог недели */
  lastViewedWeeklyReviewKey?: string | null;
  /** Настройки умного таймера отдыха */
  restTimerSettings: RestTimerSettings;
  /** Ежедневный список добавок (встроенный каталог + пользовательские) */
  supplements: SupplementItem[];
  /** История переходов на более сложные упражнения (для вех развития и отката) */
  levelUpHistory: LevelUpRecord[];
  /** Активна ли разгрузочная сессия (Auto-Deload, −30% объёма) */
  deloadActive: boolean;
  /** Дата, когда пользователь отложил предложение разгрузки */
  deloadDismissedDateKey?: string | null;
  /** Дата, когда пользователь отложил подсказку коуча по калориям */
  calorieCoachDismissedDateKey?: string | null;
  /** Применённые корректировки нормы калорий/белка */
  calorieCoachHistory: CalorieCoachAdjustment[];
  dailyLogs: Record<string, DailyLog>;
  activeSession: ActiveWorkoutSession | null;
  workoutHistory: CompletedWorkoutLog[];
  shoppingItems: ShoppingItem[];
  weightEntries: WeightEntry[];
  bodyMeasurements: BodyMeasurementEntry[];
}

export type CalendarDayStatus = 'full' | 'quick' | 'sick' | 'rest' | 'none';
