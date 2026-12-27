export interface Art {
  /** Size in world pixels. */
  w: number;
  h: number;
  /** Complete SVG text with viewBox "0 0 w h". */
  svg: string;
}
