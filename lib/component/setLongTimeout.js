// A longer setTimeout delay overflows and fires after 1 ms.
const MAX_TIMEOUT_MS = 2147483647;

/**
 * setTimeout for a delay of any length, with as many timers in a row as the delay needs.
 * An infinite delay can never elapse, so the callback is called without waiting.
 *
 * @param {Function} callback
 * @param {number} delayMs
 * @param {...*} args passed to the callback
 */
module.exports = function setLongTimeout(callback, delayMs, ...args) {
  if (delayMs === Infinity) {
    setTimeout(callback, 0, ...args);
  } else if (delayMs > MAX_TIMEOUT_MS) {
    setTimeout(setLongTimeout, MAX_TIMEOUT_MS, callback, delayMs - MAX_TIMEOUT_MS, ...args);
  } else {
    setTimeout(callback, delayMs, ...args);
  }
};
