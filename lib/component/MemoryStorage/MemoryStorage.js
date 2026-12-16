const Record = require('./Record');
const RateLimiterRes = require('../../RateLimiterRes');

let AsyncResource;
try {
  ({ AsyncResource } = require('async_hooks')); // eslint-disable-line global-require
} catch (e) {
  // Non-Node runtimes or bundles without async_hooks fall back to running in the caller's context.
}

// Bind once at module load so lazily constructed limiters don't capture a request's AsyncLocalStorage context.
const runOutsideCallerContext = AsyncResource && AsyncResource.bind
  ? AsyncResource.bind(callback => callback())
  : callback => callback();

// A longer setTimeout delay overflows and fires after 1 ms.
const MAX_TIMEOUT_MS = 2147483647;

module.exports = class MemoryStorage {
  constructor() {
    /**
     * @type {Map<string, Record>}
     * @private
     */
    this._storage = new Map();
  }

  incrby(key, value, durationSec) {
    const record = this._storage.get(key);
    if (record) {
      const msBeforeExpires = record.expiresAt
        ? record.expiresAt - Date.now()
        : -1;
      if (!record.expiresAt || msBeforeExpires > 0) {
        // Change value
        record.value = record.value + value;

        return new RateLimiterRes(0, msBeforeExpires, record.value, false);
      }

      return this.set(key, value, durationSec);
    }
    return this.set(key, value, durationSec);
  }

  set(key, value, durationSec) {
    const durationMs = durationSec * 1000;

    const existingRecord = this._storage.get(key);
    if (existingRecord && existingRecord.timeoutId) {
      clearTimeout(existingRecord.timeoutId);
    }

    const record = new Record(
      value,
      durationMs > 0 ? Date.now() + durationMs : null
    );
    this._storage.set(key, record);

    if (durationMs > 0) {
      this._setExpiryTimer(key, record, durationMs);
    }

    return new RateLimiterRes(0, durationMs === 0 ? -1 : durationMs, record.value, true);
  }

  /**
   * Delete the record in durationMs, with as many timers in a row as the duration needs.
   *
   * @private
   * @param key
   * @param {Record} record
   * @param {number} durationMs
   */
  _setExpiryTimer(key, record, durationMs) {
    record.timeoutId = runOutsideCallerContext(() => setTimeout(() => {
      if (durationMs > MAX_TIMEOUT_MS) {
        this._setExpiryTimer(key, record, durationMs - MAX_TIMEOUT_MS);
      } else {
        this._storage.delete(key);
      }
    }, Math.min(durationMs, MAX_TIMEOUT_MS)));
    if (record.timeoutId.unref) {
      record.timeoutId.unref();
    }
  }

  /**
   *
   * @param key
   * @returns {*}
   */
  get(key) {
    const record = this._storage.get(key);
    if (record) {
      const msBeforeExpires = record.expiresAt
        ? record.expiresAt - Date.now()
        : -1;
      return new RateLimiterRes(0, msBeforeExpires, record.value, false);
    }
    return null;
  }

  /**
   *
   * @param key
   * @returns {boolean}
   */
  delete(key) {
    const record = this._storage.get(key);
    if (record) {
      if (record.timeoutId) {
        clearTimeout(record.timeoutId);
      }
      this._storage.delete(key);
      return true;
    }
    return false;
  }

  /**
   * @internal
   * @param key
   * @param value
   * @param expiresAt
   */
  _restoreRecord(key, value, expiresAt) {
    const now = Date.now();
    const hasExpiresAt = expiresAt !== null;

    if (hasExpiresAt && !Number.isFinite(expiresAt)) {
      return;
    }

    if (hasExpiresAt && expiresAt <= now) {
      return;
    }

    const durationMs = hasExpiresAt ? expiresAt - now : 0;

    const existingRecord = this._storage.get(key);
    if (existingRecord && existingRecord.timeoutId) {
      clearTimeout(existingRecord.timeoutId);
    }

    const record = new Record(
      value,
      expiresAt
    );
    this._storage.set(key, record);

    if (durationMs > 0) {
      this._setExpiryTimer(key, record, durationMs);
    }
  }
};
