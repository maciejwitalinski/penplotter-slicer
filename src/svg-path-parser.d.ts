declare module 'svg-path-parser' {
  export interface PathCommand {
    code: string
    x?: number
    y?: number
    x1?: number
    y1?: number
    x2?: number
    y2?: number
    rx?: number
    ry?: number
    xAxisRotation?: number
    largeArc?: number
    sweep?: number
  }

  export function parseSVG(d: string): PathCommand[]
  export function makeAbsolute(commands: PathCommand[]): PathCommand[]
}
