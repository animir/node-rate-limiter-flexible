const RateLimiterInsuredAbstract = require('./RateLimiterInsuredAbstract');
const isRateLimiterCompatible = require('./helper/isRateLimiterCompatible');

module.exports = class RLWrapperTimeouts extends RateLimiterInsuredAbstract {
  constructor(opts= {}) {
    super({
      ...opts,
      points: 0,
      duration: 0,
    });
    this.limiter = opts.limiter;
    this.timeoutMs = opts.timeoutMs || 0;
  }

  get limiter() {
    return this._limiter;
  }

  set limiter(limiter) {
    if (!isRateLimiterCompatible(limiter)) {
      throw new TypeError('limiter must be an instance of RateLimiterAbstract or RateLimiterCompatibleAbstract');
    }
    this._limiter = limiter;
    if (!this.insuranceLimiter && limiter instanceof RateLimiterInsuredAbstract) {
      this.insuranceLimiter = limiter.insuranceLimiter;
    }
  }

  // The wrapper has no limiter options of its own: the wrapped limiter
  // governs every operation, so reads and writes go to it. Before it is
  // set, the constructor of RateLimiterAbstract writes to the wrapper.
  get points() {
    return this._limiter ? this._limiter.points : super.points;
  }

  set points(value) {
    if (this._limiter) {
      this._limiter.points = value;
    } else {
      super.points = value;
    }
  }

  get duration() {
    return this._limiter ? this._limiter.duration : super.duration;
  }

  set duration(value) {
    if (this._limiter) {
      this._limiter.duration = value;
    } else {
      super.duration = value;
    }
  }

  get blockDuration() {
    return this._limiter ? this._limiter.blockDuration : super.blockDuration;
  }

  set blockDuration(value) {
    if (this._limiter) {
      this._limiter.blockDuration = value;
    } else {
      super.blockDuration = value;
    }
  }

  get execEvenly() {
    return this._limiter ? this._limiter.execEvenly : super.execEvenly;
  }

  set execEvenly(value) {
    if (this._limiter) {
      this._limiter.execEvenly = value;
    } else {
      super.execEvenly = value;
    }
  }

  get execEvenlyMinDelayMs() {
    return this._limiter
      ? this._limiter.execEvenlyMinDelayMs
      : super.execEvenlyMinDelayMs;
  }

  set execEvenlyMinDelayMs(value) {
    if (this._limiter) {
      this._limiter.execEvenlyMinDelayMs = value;
    } else {
      super.execEvenlyMinDelayMs = value;
    }
  }

  get keyPrefix() {
    return this._limiter ? this._limiter.keyPrefix : super.keyPrefix;
  }

  set keyPrefix(value) {
    if (this._limiter) {
      this._limiter.keyPrefix = value;
    } else {
      super.keyPrefix = value;
    }
  }

  get timeoutMs() {
    return this._timeoutMs;
  }

  set timeoutMs(value) {
    if (typeof value !== 'number' || value < 0) {
      throw new TypeError('timeoutMs must be a non-negative number');
    }
    this._timeoutMs = value;
  }

  _run(funcName, params) {
    // timeoutMs 0, the default, means no timeout. The promise turns an error
    // the limiter throws synchronously into a rejection.
    if (this.timeoutMs === 0) {
      return new Promise((resolve) => resolve(this.limiter[funcName](...params)));
    }

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        return reject(new Error('Operation timed out'));
      }, this.timeoutMs);

      // The inner promise turns a synchronous error into a rejection, as above.
      new Promise((run) => run(this.limiter[funcName](...params)))
        .then((result) => {
          clearTimeout(timeout);
          resolve(result);
        })
        .catch((err) => {
          clearTimeout(timeout);
          reject(err);
        });
    });
  }

  _consume(key, pointsToConsume = 1, options = {}) {
    return this._run('consume', [key, pointsToConsume, options]);
  }

  _penalty(key, points = 1, options = {}) {
    return this._run('penalty', [key, points, options]);
  }

  _reward(key, points = 1, options = {}) {
    return this._run('reward', [key, points, options]);
  }

  _get(key, options = {}) {
    return this._run('get', [key, options]);
  }

  _set(key, points, secDuration, options = {}) {
    return this._run('set', [key, points, secDuration, options]);
  }

  _block(key, secDuration, options = {}) {
    return this._run('block', [key, secDuration, options]);
  }

  _delete(key, options = {}) {
    return this._run('delete', [key, options]);
  }

}
