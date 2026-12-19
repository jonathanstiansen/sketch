import { isRecord } from "./payload.ts"
import { MIN_SIZE, groupBox, isBlankText, textBox, textLines, type Box, type Point, type Size } from "./canvas_logic.ts"
import type { ElementSnapshot } from "./element_history.ts"
import { clampGroupDelta } from "./selection_logic.ts"
import { focusContext, shortcutFor, type ShortcutInput } from "./shortcuts.ts"
import { isElementKind, isLabelKind } from "./tools.ts"
import { isSeed } from "../elements/dom.ts"
import { isStyleToken, styleForKind, styleFrom, type ElementStyle } from "../elements/style.ts"
import { ANCHOR_SCALE, CLIPBOARD_ACTIONS, GEOMETRY, KIND_SPECS, STYLE_PROPERTIES, type ClipboardActionId, type StyleProperty } from "../generated/manifest.ts"

export const ENVELOPE_TYPE = "sketch/elements"
export const ENVELOPE_VERSION = 1
export const DUPLICATE_OFFSET = 10
export const MAX_PASTED_ELEMENTS = 100

export interface ClipboardKeyInput extends ShortcutInput {
  readonly editable: boolean
}

export type Decoded =
  | { readonly status: "elements"; readonly elements: readonly ElementSnapshot[] }
  | { readonly status: "text"; readonly text: string }
  | { readonly status: "rejected"; readonly reason: string }

export function isClipboardAction(value: unknown): value is ClipboardActionId {
  return CLIPBOARD_ACTIONS.some(({ id }) => id === value)
}

export function clipboardActionFor(input: ClipboardKeyInput): ClipboardActionId | undefined {
  const shortcut = shortcutFor(input, focusContext(input.editable))
  return shortcut?.group === "clipboard" && isClipboardAction(shortcut.action) ? shortcut.action : undefined
}

function isCoordinate(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0
}

function codePoints(text: string): number {
  return Array.from(text).length
}

function boxOf(value: Record<string, unknown>, points: boolean): Box | undefined {
  const { x, y, width, height } = value
  if (!isCoordinate(x) || !isCoordinate(y) || !isCoordinate(width) || !isCoordinate(height)) return undefined
  if (!points && (width < MIN_SIZE || height < MIN_SIZE)) return undefined
  if (x + width > GEOMETRY.canvasWidth || y + height > GEOMETRY.canvasHeight) return undefined
  return { x, y, width, height }
}

function pointInBox(point: unknown, box: Box): point is Point {
  return isRecord(point) && isCoordinate(point.x) && isCoordinate(point.y) && point.x <= box.width && point.y <= box.height
}

function pointsOf(value: unknown, box: Box, kind: keyof typeof KIND_SPECS): Point[] | undefined {
  if (!Array.isArray(value)) return undefined
  const { geometry } = KIND_SPECS[kind]
  const [min, max] = geometry === "box" ? [0, 0] : [geometry.points.min, geometry.points.max]
  if (value.length < min || value.length > max) return undefined
  const points: Point[] = []
  for (const point of value) {
    if (!pointInBox(point, box)) return undefined
    points.push({ x: point.x, y: point.y })
  }
  return points
}

function textOf(value: unknown, kind: keyof typeof KIND_SPECS): string | undefined {
  if (typeof value !== "string" || value.includes("\0") || codePoints(value) > GEOMETRY.maxTextLength) return undefined
  const rule = KIND_SPECS[kind].text
  if (rule === "none") return value === "" ? value : undefined
  return rule === "required" && isBlankText(value) ? undefined : value
}

function styleOf(value: Record<string, unknown>, kind: keyof typeof KIND_SPECS): ElementStyle | undefined {
  const absentOrValid = (property: StyleProperty): boolean => !(property in value) || isStyleToken(property, value[property])
  if (!STYLE_PROPERTIES.every(absentOrValid)) return undefined
  return styleForKind(kind, styleFrom((property) => value[property]))
}

function withLabel(snapshot: ElementSnapshot, label: unknown): ElementSnapshot | undefined {
  if (label === undefined) return snapshot
  if (!isLabelKind(snapshot.kind) || !isRecord(label)) return undefined
  const { x, y } = label
  if (!isCoordinate(x) || !isCoordinate(y) || x > ANCHOR_SCALE || y > ANCHOR_SCALE) return undefined
  return { ...snapshot, label: { x, y } }
}

export function validElement(value: unknown): ElementSnapshot | undefined {
  if (!isRecord(value)) return undefined
  const { kind, seed } = value
  if (typeof kind !== "string" || !isElementKind(kind) || !isSeed(seed)) return undefined
  const box = boxOf(value, KIND_SPECS[kind].geometry !== "box")
  if (box === undefined) return undefined
  const points = pointsOf(value.points, box, kind)
  const text = textOf(value.text, kind)
  const style = styleOf(value, kind)
  if (points === undefined || text === undefined || style === undefined) return undefined
  return withLabel({ kind, ...box, points, text, seed, style }, value.label)
}

function flat({ kind, x, y, width, height, points, text, seed, style, label }: ElementSnapshot): Record<string, unknown> {
  return { kind, x, y, width, height, points, text, ...style, seed, label }
}

export function encodeElements(elements: readonly ElementSnapshot[]): string {
  return JSON.stringify({ type: ENVELOPE_TYPE, version: ENVELOPE_VERSION, elements: elements.map(flat) })
}

export function copyError(elements: readonly ElementSnapshot[], selectedCount: number): string | undefined {
  if (elements.length !== selectedCount) return "Couldn't read every selected element"
  if (elements.length > MAX_PASTED_ELEMENTS) return `Copy up to ${String(MAX_PASTED_ELEMENTS)} elements at a time`
  return undefined
}

function parsedJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function decodedEnvelope(envelope: Record<string, unknown>): Decoded {
  if (envelope.version !== ENVELOPE_VERSION) return { status: "rejected", reason: "Can't paste: unsupported clipboard version" }
  const { elements } = envelope
  if (!Array.isArray(elements) || elements.length === 0) {
    return { status: "rejected", reason: "Can't paste: no elements in the clipboard" }
  }
  if (elements.length > MAX_PASTED_ELEMENTS) {
    return { status: "rejected", reason: `Paste up to ${String(MAX_PASTED_ELEMENTS)} elements at a time` }
  }
  const valid = elements.map(validElement)
  const snapshots = valid.flatMap((element) => element ?? [])
  if (snapshots.length !== valid.length) return { status: "rejected", reason: "Can't paste: the copied elements are invalid" }
  return { status: "elements", elements: snapshots }
}

export function decodeClipboard(text: string): Decoded {
  const parsed = parsedJson(text)
  if (isRecord(parsed) && parsed.type === ENVELOPE_TYPE) return decodedEnvelope(parsed)
  if (text.includes(ENVELOPE_TYPE)) return { status: "rejected", reason: "Can't paste: the copied elements are invalid" }
  return { status: "text", text }
}

function translated(elements: readonly ElementSnapshot[], delta: Point): ElementSnapshot[] {
  return elements.map((element) => ({ ...element, x: element.x + delta.x, y: element.y + delta.y }))
}

export function translateInto(elements: readonly ElementSnapshot[], wanted: Point, canvas: Size): ElementSnapshot[] {
  return translated(elements, clampGroupDelta(elements, wanted, canvas))
}

export function duplicated(elements: readonly ElementSnapshot[], canvas: Size): ElementSnapshot[] {
  return translateInto(elements, { x: DUPLICATE_OFFSET, y: DUPLICATE_OFFSET }, canvas)
}

export function placedAround(elements: readonly ElementSnapshot[], center: Point, canvas: Size): ElementSnapshot[] {
  const bounds = groupBox(elements)
  if (bounds === undefined) return []
  const wanted = {
    x: Math.round(center.x - bounds.width / 2) - bounds.x,
    y: Math.round(center.y - bounds.height / 2) - bounds.y,
  }
  return translateInto(elements, wanted, canvas)
}

export interface TextPaste {
  readonly at: Point
  readonly measure: (line: string) => number
  readonly lineHeight: number
  readonly canvas: Size
  readonly seed: number
  readonly style: ElementStyle
}

export function pastedText(text: string, { at, measure, lineHeight, canvas, seed, style }: TextPaste): ElementSnapshot | undefined {
  const normalized = textLines(text).join("\n")
  const fits = textOf(normalized, "text")
  if (fits === undefined) return undefined
  const box = textBox(at, fits, measure, lineHeight, canvas)
  if (box.height < textLines(fits).length * lineHeight) return undefined
  return { kind: "text", ...box, points: [], text: fits, seed, style: styleForKind("text", style) }
}
