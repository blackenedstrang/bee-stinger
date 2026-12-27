/** An iPad says that it is a Mac, but a Mac has no touch screen. */
export const isTablet = (n: { userAgent: string; maxTouchPoints: number }): boolean => /iPad|iPhone|Android/.test(n.userAgent) || (/Macintosh/.test(n.userAgent) && n.maxTouchPoints > 1);
