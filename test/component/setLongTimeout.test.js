const {
  describe, it, beforeEach, afterEach,
} = require('mocha');
const { expect } = require('chai');
const sinon = require('sinon');
const setLongTimeout = require('../../lib/component/setLongTimeout');

const MAX_TIMEOUT_MS = 2147483647;

describe('setLongTimeout', () => {
  let clock;
  let callback;

  beforeEach(() => {
    clock = sinon.useFakeTimers();
    callback = sinon.spy();
  });

  afterEach(() => {
    clock.restore();
  });

  [100, MAX_TIMEOUT_MS, MAX_TIMEOUT_MS + 1, (MAX_TIMEOUT_MS * 2) + 500].forEach((delayMs) => {
    it(`calls back once, after exactly ${delayMs} ms, with the arguments`, () => {
      setLongTimeout(callback, delayMs, 'a', 'b');

      clock.tick(delayMs - 1);
      expect(callback.callCount).to.equal(0);

      clock.tick(1);
      expect(callback.callCount).to.equal(1);
      expect(callback.firstCall.args).to.deep.equal(['a', 'b']);
      expect(clock.countTimers()).to.equal(0);
    });
  });

  it('does not wait for an infinite delay', () => {
    setLongTimeout(callback, Infinity, 'a');

    clock.tick(1);
    expect(callback.calledOnceWithExactly('a')).to.equal(true);
    expect(clock.countTimers()).to.equal(0);
  });
});
