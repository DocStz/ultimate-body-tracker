export type Kind = 'strength' | 'cardio' | 'mobility'
export const KIND: Record<Kind, string> = { strength: 'Strength', cardio: 'Cardio', mobility: 'Mobility' }
export const KINDS = Object.keys(KIND) as Kind[]
// RPE scale, 1-10
export const EFFORT: [number, string][] = [[1, 'Extremely easy'], [2, 'Very easy'], [3, 'Easy'], [4, 'Sort of easy'], [5, 'Moderate'], [6, 'Sort of hard'], [7, 'Hard'], [8, 'Very hard'], [9, 'Extremely hard'], [10, 'Max']]

export const EX_SEED: Record<Kind, string[]> = {"strength": ["Back squat", "Front squat", "Goblet squat", "Zercher squat", "Bulgarian split squat", "Lunges", "Deadlift", "Romanian deadlift", "Good morning", "Kettlebell swing", "Calf raise", "Box jumps", "Bench press", "Overhead press", "Push ups", "Dips", "Handstand push ups", "Pull up", "Chin up", "Horizontal pull", "One-arm dumbbell row", "Biceps curl", "Farmers walk", "Hanging leg raises", "Plank", "L-sit hold"], "cardio": ["Running", "Sprints", "Zone 2 cardio", "Intervals", "Bike indoor", "Bike outdoor", "Rowing", "Swimming", "Rucking", "Hiking", "Jump rope"], "mobility": ["Deep Squat", "Couch Stretch", "90/90 Hip Series", "Hamstring Stretch", "Leg Swings", "Arm Circles", "Shoulder Pass Through", "Downward Dog", "Cat-Cow", "World's Greatest Stretch", "Ankle Circles", "Calf Stretch"]}

/** one exercise in a session or programme */
export interface SItem {
  id: string
  exercise_id: string
  name: string
  sets?: number | null
  reps?: number | null
  reps_mode?: 'total' | 'perset'
  load_kg?: number | null
  rest_sec?: number | null
  hold_sec?: number | null
  duration_min?: number | null
  distance_km?: number | null
  avg_hr?: number | null
  max_hr?: number | null
  device_kcal?: number | null
  note?: string
}
export interface Session {
  id: string
  date?: string            // logged sessions only
  time?: string | null
  kind: Kind
  title: string
  created: number
  duration_min?: number | null
  rpe?: number | null
  copied_from?: string | null
  items: SItem[]
}
