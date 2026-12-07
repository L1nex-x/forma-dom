export type TabId = 'today' | 'workout' | 'nutrition' | 'progress';

export type WorkoutId = 'upper1' | 'lower1' | 'upper2' | 'lower2' | 'bonus' | 'planB';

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
  | 'bench-dip';

export interface ExerciseTechnique {
  steps: string[];
  mistakes: string[];
  breathing: string;
  eyeSafety: string;
}

export interface Exercise {
  id: string;
  name: string;
  equipment: string;
  defaultLoad: string;
  loadOptions: string[];
  sets: number;
  repsLabel: string;
  defaultReps: number;
  isTimed?: boolean;
  perSide?: boolean;
  restSeconds: number;
  diagram: DiagramKey;
  shortCue: string;
  technique: ExerciseTechnique;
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
  exercises: Exercise[];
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

export interface ActiveWorkoutSession {
  dateKey: string;
  workoutId: WorkoutId;
  warmupDone: string[];
  sets: Record<string, SetLog[]>;
  startedAt: string;
  isRampUp?: boolean;
}

export interface CompletedWorkoutLog {
  id: string;
  dateKey: string;
  workoutId: WorkoutId;
  isPlanB: boolean;
  isRampUp?: boolean;
  durationMinutes?: number;
  completedAt: string;
  totalSetsDone: number;
  exercises: Record<string, SetLog[]>;
}

export interface WorkoutPrItem {
  exerciseId: string;
  exerciseName: string;
  isTimed: boolean;
  previousBest: number;
  newBest: number;
}

export interface WorkoutSummaryData {
  workoutTitle: string;
  durationMinutes: number;
  totalSetsDone: number;
  totalReps: number;
  totalPlankSeconds: number;
  isRampUp: boolean;
  isPlanB: boolean;
  newPrs: WorkoutPrItem[];
}

export type MealPlanId = 'classic' | 'lavash' | 'homestyle' | 'weekend';

export interface MealItem {
  id: string;
  time: string;
  label: string;
  description: string;
  approxMacros: string;
  hasCreatine?: boolean;
  tip?: string;
}

export interface MealPlan {
  id: MealPlanId;
  name: string;
  shortName: string;
  tag: string;
  totals: string;
  meals: MealItem[];
}

export type ShoppingCategory = 'proteins' | 'carbs' | 'fats' | 'produce' | 'snacks';

export interface RecipeShoppingEntry {
  category: ShoppingCategory;
  name: string;
}

export interface Recipe {
  id: string;
  title: string;
  prepTime: string;
  timerSeconds?: number;
  timerLabel?: string;
  yieldNote: string;
  ingredients: string[];
  shoppingEntries: RecipeShoppingEntry[];
  steps: string[];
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
  waterMl: number;
  sleepChecked: boolean;
  selectedMealPlanId: MealPlanId;
  mealsDone: Record<string, boolean>;
  planBActive: boolean;
  cafeteriaFallback?: boolean;
}

export interface WeightEntry {
  id: string;
  dateKey: string;
  kg: number;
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
  rampUpRemaining: number;
}

export interface AppState {
  version: number;
  progressionStage: 1 | 2 | 3 | 4;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  keepScreenAwake: boolean;
  sickMode: SickModeState;
  dailyLogs: Record<string, DailyLog>;
  activeSession: ActiveWorkoutSession | null;
  workoutHistory: CompletedWorkoutLog[];
  shoppingItems: ShoppingItem[];
  weightEntries: WeightEntry[];
}
