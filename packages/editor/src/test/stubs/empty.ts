// Test stub for `three-bvh-csg` — not exercised by plan-export unit tests.
// Provide constructors/constants so top-level initialization in core modules
// (e.g. `new Evaluator()`) doesn't throw during module load.
export class Evaluator {
  useGroups = true
  attributes: string[] = []
  evaluate() {
    return new Brush()
  }
}
export class Brush {}
export const ADDITION = 0
export const SUBTRACTION = 1
export const INTERSECTION = 2
export const DIFFERENCE = 3
