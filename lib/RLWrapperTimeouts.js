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

  // The wrapper has no points of its own, RateLimiterQueue reads them
  get points() {
    return this._limiter ? this._limiter.points : super.points;
  }

  set points(value) {
    if (this._limiter) {
      this._limiter.points = value;
    } else {
      // set by the constructor of RateLimiterAbstract
      super.points = value;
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
