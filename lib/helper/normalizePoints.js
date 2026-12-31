/**
 * Validates and normalizes points of a single consume, penalty or reward call.
 * Same rules as RateLimiterRedis: integers (zero and negative allowed) and
 * integer strings matching ^[1-9][0-9]*$. Strings are converted to numbers.
 * Unlike Redis, the result must also be a safe integer, because memory
 * storage parses stored values differently (e.g. 1e21 would be read as 1).
 *
 * @param points
 * @returns {number|Error}
 */
module.exports = function normalizePoints(points) {
  let value = points;
  if (typeof value === 'string' && /^[1-9][0-9]*$/.test(value)) {
    value = Number(value);
  }
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    return new Error('Points to consume, penalty or reward must be an integer');
  }
  return value;
};
