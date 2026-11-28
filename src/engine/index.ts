// The calculation engine: forecasts, diet-sprint reviews, analysis variables, glucose estimates and the CSV export.
// Screens build the state with useEngineState(), hand it to setEngineState() and call the functions below.
export * from './types'
export { setEngineState } from './current'
export { fromRecords, sprintFromRecord, sprintToRecord, useEngineState } from './state'
export { hasData, latestBf, weightFor } from './energy'
export { KINDS, QS, chart, goal, newSprint, planNumbers, sprintEnd, sprintReview, type Goal, type PlanNumbers, type Review } from './sprint'
export { anaVars, corr, niceScale, ranks, type AnaVar } from './analysis'
export { bgSource, dayIns, ehbSeries, insRows, labA1c, toMmolMol, type EhbPoint } from './glucose'
export { exportTables, makeZip } from './export'
export { EHB_EXAMPLE, exampleData } from './demo'
