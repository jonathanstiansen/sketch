import type { Box, Point } from "./canvas_logic.ts"

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isPoint(value: unknown): value is Point {
  return isRecord(value) && Number.isInteger(value.x) && Number.isInteger(value.y)
}

export function hasShape<T extends Record<string, unknown>>(value: T): value is T & Box & { points: readonly Point[] } {
  return (
    ["x", "y", "width", "height"].every((key) => Number.isInteger(value[key])) &&
    Array.isArray(value.points) &&
    value.points.every(isPoint)
  )
}
