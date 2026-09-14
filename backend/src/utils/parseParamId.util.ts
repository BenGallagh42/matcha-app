// Strictly parses a route param into a positive integer ID.
export function parseParamId(param: unknown): number {
  if (typeof param === 'number') {
    if (Number.isInteger(param) && param > 0) {
      return param;
    }
    return NaN;
  }

  if (typeof param === 'string') {
    if (!/^\d+$/.test(param)) {
      return NaN;
    }
    const n = parseInt(param, 10);
    if (Number.isInteger(n) && n > 0) {
      return n;
    }
    return NaN;
  }

  if (Array.isArray(param) && param.length > 0) {
    return parseParamId(param[0]);
  }

  return NaN;
}
