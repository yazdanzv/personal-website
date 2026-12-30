const SLOPE = 0.42;

/** Projects a point in isometric space to an offset in the drawing. */
export const iso = (x: number, y: number, z = 0) => ({ x: x - y, y: (x + y) * SLOPE - z });
