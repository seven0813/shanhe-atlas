import type { Coord } from '../types/map'
export const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(n, max))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const mix = (a: Coord, b: Coord, t: number): Coord => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
]
export const dist = (a: Coord, b: Coord) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const merc = ([x, y]: Coord): Coord => [
  (x + 180) / 360,
  (1 - Math.asinh(Math.tan((clamp(y, -85.05, 85.05) * Math.PI) / 180)) / Math.PI) / 2,
]
export const lonLat = ([x, y]: Coord): Coord => [
  x * 360 - 180,
  (Math.atan(Math.sinh((1 - 2 * y) * Math.PI)) * 180) / Math.PI,
]
export function smooth(src: Coord[]) {
  const result: Coord[] = []
  for (let i = 0; i < src.length - 1; i++) {
    const a = src[i - 1] || src[i],
      b = src[i],
      c = src[i + 1],
      d = src[i + 2] || c
    for (let j = 0; j < 24; j++) {
      const t = j / 24
      result.push(
        [0, 1].map(
          (k) =>
            b[k] +
            0.5 *
              t *
              (c[k] -
                a[k] +
                t *
                  (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k]))),
        ) as Coord,
      )
    }
  }
  return [...result, src[src.length - 1]]
}
export function trim(path: Coord[], ratio: number) {
  const len = path.slice(1).map((c, i) => dist(path[i], c))
  let target = len.reduce((a, b) => a + b, 0) * clamp(ratio)
  for (let i = 0; i < len.length; i++) {
    if (target <= len[i])
      return [...path.slice(0, i + 1), mix(path[i], path[i + 1], target / (len[i] || 1))]
    target -= len[i]
  }
  return path
}
