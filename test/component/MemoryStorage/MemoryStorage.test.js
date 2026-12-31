const { AsyncLocalStorage, createHook } = require('async_hooks');
const { describe, it, beforeEach } = require('mocha');
const { expect } = require('chai');
const sinon = require('sinon');
const MemoryStorage = require('../../../lib/component/MemoryStorage/MemoryStorage');

describe('MemoryStorage', function MemoryStorageTest() {
  const testKey = 'test';
  const val = 34;
  let storage;

  this.timeout(5000);

  beforeEach(() => {
    storage = new MemoryStorage();
  });

  it('should set and get', (done) => {
    storage.set(testKey, val, 5);
    expect(storage.get(testKey).consumedPoints).to.equal(val);
    done();
  });

  it('should delete record on expire', (done) => {
    storage.set(testKey, val, 1);
    setTimeout(() => {
      expect(storage.get(testKey)).to.equal(null);
      done();
    }, 2000);
  });

  it('should keep a record for a duration that does not fit into a single timer', () => {
    const clock = sinon.useFakeTimers();
    try {
      const dayMs = 24 * 60 * 60 * 1000;
      storage.set(testKey, val, 60 * 24 * 60 * 60);

      clock.tick(1000);
      expect(storage.get(testKey).consumedPoints).to.equal(val);

      clock.tick(59 * dayMs);
      expect(storage.get(testKey).consumedPoints).to.equal(val);

      clock.tick(dayMs);
      expect(storage.get(testKey)).to.equal(null);
    } finally {
      clock.restore();
    }
  });

  it('should restore a record that expires later than a single timer can wait', () => {
    const clock = sinon.useFakeTimers();
    try {
      const dayMs = 24 * 60 * 60 * 1000;
      storage._restoreRecord(testKey, val, Date.now() + (30 * dayMs));

      clock.tick(29 * dayMs);
      expect(storage.get(testKey).consumedPoints).to.equal(val);

      clock.tick(dayMs);
      expect(storage.get(testKey)).to.equal(null);
    } finally {
      clock.restore();
    }
  });

  it('should stop the timer of a long record when the record is replaced', () => {
    const clock = sinon.useFakeTimers();
    try {
      const dayMs = 24 * 60 * 60 * 1000;
      storage.set(testKey, val, 30 * 24 * 60 * 60);
      clock.tick(25 * dayMs);
      storage.set(testKey, val + 1, 10 * 24 * 60 * 60);

      clock.tick(9 * dayMs);
      expect(storage.get(testKey).consumedPoints).to.equal(val + 1);

      clock.tick(dayMs);
      expect(storage.get(testKey)).to.equal(null);
    } finally {
      clock.restore();
    }
  });

  it('should incrby', (done) => {
    storage.set(testKey, val, 5);
    storage.incrby(testKey, 2);
    expect(storage.get(testKey).consumedPoints).to.equal(val + 2);
    done();
  });

  it('incrby should create record if it is not set', (done) => {
    storage.incrby(testKey, val, 5);
    expect(storage.get(testKey).consumedPoints).to.equal(val);
    done();
  });

  it('incrby should create record if expiresAt is not set', (done) => {
    storage.set(testKey, val)
    expect(storage.get(testKey).expiresAt).to.equal(undefined);
    storage.incrby(testKey, val, 5);
    expect(storage.get(testKey).expiresAt !== null).to.equal(true);
    done();
  });

  it('should delete record and return true, if it was there', () => {
    storage.set(testKey, val, 10);
    expect(storage.delete(testKey)).to.equal(true);
    expect(storage.get(testKey)).to.equal(null);
  });

  it('return false, if there is no record to delete', () => {
    expect(storage.delete(testKey)).to.equal(false);
  });

  it('should create expiry timers outside the async context of the caller', () => {
    const requestStorage = new AsyncLocalStorage();
    const timerStores = [];
    const hook = createHook({
      init(asyncId, type) {
        if (type === 'Timeout') {
          timerStores.push(requestStorage.getStore());
        }
      },
    }).enable();
    try {
      requestStorage.run({ request: 1 }, () => {
        storage.set(testKey, val, 5);
        storage._restoreRecord('restored', val, Date.now() + 5000);
      });
    } finally {
      hook.disable();
    }
    expect(timerStores).to.deep.equal([undefined, undefined]);
  });

  it('should not retain the async context active during construction', () => {
    const requestStorage = new AsyncLocalStorage();
    const timerStores = [];
    const hook = createHook({
      init(asyncId, type) {
        if (type === 'Timeout') {
          timerStores.push(requestStorage.getStore());
        }
      },
    }).enable();
    try {
      const lazyStorage = requestStorage.run({ request: 'construct' }, () => new MemoryStorage());
      lazyStorage.set(testKey, val, 5);
      lazyStorage._restoreRecord('restored', val, Date.now() + 5000);
    } finally {
      hook.disable();
    }
    expect(timerStores).to.deep.equal([undefined, undefined]);
  });

  it('should not fail in the absence of Timeout::unref', (done) => {
    // Node (where we most likely be running tests) provides `Timeout.prototype.unref`, however
    // MemoryStorage should run in environments where `Timeout.prototype.unref` is not provided
    // (e.g. browsers). For this test we remove `unref` from `Timeout.prototype` only for the
    // duration of this test, to verify that MemoryStorage.prototype.set won't throw.
    const handle = setTimeout(() => {}, 0);
    const isHandleObject = typeof handle === 'object' && !!handle.constructor;
    let timeoutUnref;
    if (isHandleObject) {
      timeoutUnref = handle.constructor.prototype.unref;
      delete handle.constructor.prototype.unref;
    }
    expect(() => new MemoryStorage().set('key', 0, 0.001)).to.not.throw();
    setTimeout(done, 250);
    if (isHandleObject) {
      handle.constructor.prototype.unref = timeoutUnref;
    }
  });
});
