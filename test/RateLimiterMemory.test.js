/* eslint-disable no-unused-expressions */
const { describe, it } = require('mocha');
const { expect } = require('chai');
const sinon = require('sinon');
const RateLimiterMemory = require('../lib/RateLimiterMemory');

describe('RateLimiterMemory with fixed window', function RateLimiterMemoryTest() {
  this.timeout(5000);

  it('consume 1 point', (done) => {
    const testKey = 'consume1';
    const rateLimiterMemory = new RateLimiterMemory({ points: 2, duration: 5 });
    rateLimiterMemory.consume(testKey)
      .then(() => {
        const res = rateLimiterMemory._memoryStorage.get(rateLimiterMemory.getKey(testKey));
        expect(res.consumedPoints).to.equal(1);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it('can not consume more than maximum points', (done) => {
    const testKey = 'consume2';
    const rateLimiterMemory = new RateLimiterMemory({ points: 1, duration: 5 });
    rateLimiterMemory.consume(testKey, 2)
      .then(() => {})
      .catch((rejRes) => {
        expect(rejRes.msBeforeNext >= 0).to.equal(true);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it('execute evenly over duration with minimum delay 20 ms', (done) => {
    const testKey = 'consumeEvenlyMinDelay';
    const rateLimiterMemory = new RateLimiterMemory({
      points: 100, duration: 1, execEvenly: true, execEvenlyMinDelayMs: 20,
    });
    rateLimiterMemory.consume(testKey)
      .then(() => {
        const timeFirstConsume = Date.now();
        rateLimiterMemory.consume(testKey)
          .then(() => {
            expect(Date.now() - timeFirstConsume >= 20).to.equal(true);
            done();
          })
          .catch((err) => {
            done(err);
          });
      })
      .catch((err) => {
        done(err);
      });
  });

  it('execute evenly over duration', (done) => {
    const testKey = 'consumeEvenly';
    const rateLimiterMemory = new RateLimiterMemory({
      points: 2, duration: 5, execEvenly: true, execEvenlyMinDelayMs: 1,
    });
    rateLimiterMemory.consume(testKey)
      .then(() => {
        const timeFirstConsume = Date.now();
        rateLimiterMemory.consume(testKey)
          .then(() => {
            /* Second consume should be delayed more than 2 seconds
               Explanation:
               1) consume at 0ms, remaining duration = 5000ms
               2) delayed consume for (4999 / (0 + 2)) ~= 2500ms, where 2 is a fixed value
                , because it mustn't delay in the beginning and in the end of duration
               3) consume after 2500ms by timeout
            */
            const diff = Date.now() - timeFirstConsume;
            expect(diff > 2400 && diff < 2600).to.equal(true);
            done();
          })
          .catch((err) => {
            done(err);
          });
      })
      .catch((err) => {
        done(err);
      });
  });

  it('updates msBeforeNext after execEvenly delay', (done) => {
    const testKey = 'consumeEvenlyMsBeforeNext';
    const rateLimiterMemory = new RateLimiterMemory({
      points: 2, duration: 5, execEvenly: true, execEvenlyMinDelayMs: 500,
    });

    rateLimiterMemory.consume(testKey)
      .then((resFirst) => {
        const initialMsBeforeNext = resFirst.msBeforeNext;
        const expectedDelay = Math.ceil(initialMsBeforeNext / 2);
        const timeFirstConsume = Date.now();
        rateLimiterMemory.consume(testKey)
          .then((resSecond) => {
            const diff = Date.now() - timeFirstConsume;

            // Real delay should be close to calculated one from formula
            expect(diff).to.be.greaterThan(expectedDelay - 100);
            expect(diff).to.be.lessThan(expectedDelay + 100);

            // msBeforeNext should be reduced approximately by that delay
            expect(resSecond.msBeforeNext >= 0).to.equal(true);
            expect(resSecond.msBeforeNext)
              .to.be.closeTo(initialMsBeforeNext - expectedDelay, 100);
            done();
          })
          .catch((err) => {
            done(err);
          });
      })
      .catch((err) => {
        done(err);
      });
  });

  it('uses updated derived minimum delay after points is mutated', (done) => {
    const testKey = 'consumeEvenlyAfterPointsMutation';
    const rateLimiterMemory = new RateLimiterMemory({
      points: 1, duration: 1, execEvenly: true,
    });

    rateLimiterMemory.points = 100;

    rateLimiterMemory.consume(testKey)
      .then(() => {
        const timeFirstConsume = Date.now();
        rateLimiterMemory.consume(testKey)
          .then(() => {
            const diff = Date.now() - timeFirstConsume;

            expect(diff).to.be.greaterThan(5);
            expect(diff).to.be.lessThan(250);
            done();
          })
          .catch((err) => {
            done(err);
          });
      })
      .catch((err) => {
        done(err);
      });
  });

  it('keeps execEvenly immediate when points is mutated to zero', (done) => {
    const testKey = 'consumeEvenlyAfterZeroPointsMutation';
    const rateLimiterMemory = new RateLimiterMemory({
      points: 10, duration: 1, execEvenly: true,
    });

    rateLimiterMemory.points = 0;

    rateLimiterMemory.consume(testKey, 0)
      .then(() => {
        const timeFirstConsume = Date.now();
        rateLimiterMemory.consume(testKey, 0)
          .then(() => {
            const diff = Date.now() - timeFirstConsume;

            expect(diff).to.be.lessThan(50);
            done();
          })
          .catch((err) => {
            done(err);
          });
      })
      .catch((err) => {
        done(err);
      });
  });

  it('makes penalty', (done) => {
    const testKey = 'penalty1';
    const rateLimiterMemory = new RateLimiterMemory({ points: 3, duration: 5 });
    rateLimiterMemory.consume(testKey)
      .then(() => {
        rateLimiterMemory.penalty(testKey)
          .then(() => {
            const res = rateLimiterMemory._memoryStorage.get(rateLimiterMemory.getKey(testKey));
            expect(res.consumedPoints).to.equal(2);
            done();
          })
          .catch((err) => {
            done(err);
          });
      })
      .catch((err) => {
        done(err);
      });
  });

  it('reward points', (done) => {
    const testKey = 'reward1';
    const rateLimiterMemory = new RateLimiterMemory({ points: 1, duration: 5 });
    rateLimiterMemory.consume(testKey)
      .then(() => {
        rateLimiterMemory.reward(testKey)
          .then(() => {
            const res = rateLimiterMemory._memoryStorage.get(rateLimiterMemory.getKey(testKey));
            expect(res.consumedPoints).to.equal(0);
            done();
          })
          .catch((err) => {
            done(err);
          });
      })
      .catch((err) => {
        done(err);
      });
  });

  it('use keyPrefix from options', () => {
    const testKey = 'key';
    const keyPrefix = 'test';
    const rateLimiterMemory = new RateLimiterMemory({ keyPrefix, points: 1, duration: 5 });

    expect(rateLimiterMemory.getKey(testKey)).to.equal('test:key');
  });

  it('blocks key for block duration when consumed more than points', (done) => {
    const testKey = 'block';
    const rateLimiterMemory = new RateLimiterMemory({ points: 1, duration: 1, blockDuration: 2 });
    rateLimiterMemory.consume(testKey, 2)
      .then(() => {
        done(Error('must not resolve'));
      })
      .catch((rej) => {
        expect(rej.msBeforeNext > 1000).to.equal(true);
        done();
      });
  });

  it('do not block key second time until block expires no matter how many points consumed', (done) => {
    const testKey = 'donotblocktwice';
    const rateLimiterMemory = new RateLimiterMemory({ points: 1, duration: 1, blockDuration: 2 });
    rateLimiterMemory.consume(testKey, 2)
      .then(() => {
        done(Error('must not resolve'));
      })
      .catch(() => {
        setTimeout(() => {
          rateLimiterMemory.consume(testKey)
            .then(() => {
              done(Error('must not resolve'));
            })
            .catch((rej) => {
              expect(rej.msBeforeNext < 1000).to.equal(true);
              done();
            });
        }, 1201);
      });
  });

  it('block expires in blockDuration seconds', (done) => {
    const testKey = 'blockexpires';
    const rateLimiterMemory = new RateLimiterMemory({ points: 1, duration: 1, blockDuration: 2 });
    rateLimiterMemory.consume(testKey, 2)
      .then(() => {
        done(Error('must not resolve'));
      })
      .catch(() => {
        setTimeout(() => {
          rateLimiterMemory.consume(testKey)
            .then((res) => {
              expect(res.consumedPoints).to.equal(1);
              done();
            })
            .catch(() => {
              done(Error('must resolve'));
            });
        }, 2010);
      });
  });

  it('block custom key', (done) => {
    const testKey = 'blockcustom';
    const rateLimiterMemory = new RateLimiterMemory({ points: 1, duration: 1 });
    rateLimiterMemory.block(testKey, 2);
    rateLimiterMemory.consume(testKey)
      .then(() => {
        done(Error('must not resolve'));
      })
      .catch((rej) => {
        expect(rej.msBeforeNext > 1000 && rej.msBeforeNext <= 2000).to.equal(true);
        done();
      });
  });

  it('get by key', (done) => {
    const testKey = 'get';
    const rateLimiterMemory = new RateLimiterMemory({ points: 2, duration: 5 });
    rateLimiterMemory.consume(testKey)
      .then(() => {
        rateLimiterMemory.get(testKey)
          .then((res) => {
            expect(res.remainingPoints).to.equal(1);
            done();
          });
      })
      .catch(() => {
        done(Error('must not reject'));
      });
  });

  it('get resolves null if key is not set', (done) => {
    const testKey = 'getbynotexistingkey';
    const rateLimiterMemory = new RateLimiterMemory({ points: 2, duration: 5 });
    rateLimiterMemory.get(testKey)
      .then((res) => {
        expect(res).to.equal(null);
        done();
      });
  });

  it('delete resolves true if key is set', (done) => {
    const testKey = 'deletekey';
    const rateLimiterMemory = new RateLimiterMemory({ points: 2, duration: 5 });
    rateLimiterMemory.consume(testKey)
      .then(() => {
        rateLimiterMemory.delete(testKey)
          .then((res) => {
            expect(res).to.equal(true);
            done();
          }).catch(() => {
            done(Error('must not reject'));
          });
      })
      .catch(() => {
        done(Error('must not reject'));
      });
  });

  it('delete resolves false if key is not set', (done) => {
    const testKey = 'deletekey2';
    const rateLimiterMemory = new RateLimiterMemory({ points: 2, duration: 5 });
    rateLimiterMemory.delete(testKey)
      .then((res) => {
        expect(res).to.equal(false);
        done();
      }).catch(() => {
      done(Error('must not reject'));
    });
  });

  it('consume applies options.customDuration to set expire', (done) => {
    const testKey = 'options.customDuration';
    const rateLimiterMemory = new RateLimiterMemory({ points: 1, duration: 5 });
    rateLimiterMemory.consume(testKey, 1, { customDuration: 1 })
      .then((res) => {
        expect(res.msBeforeNext <= 1000).to.be.true;
        done();
      })
      .catch(() => {
        done(Error('must not reject'));
      });
  });

  it('consume applies options.customDuration to set not expiring key', (done) => {
    const testKey = 'options.customDuration.forever';
    const rateLimiterMemory = new RateLimiterMemory({ points: 1, duration: 5 });
    rateLimiterMemory.consume(testKey, 1, { customDuration: 0 })
      .then((res) => {
        expect(res.msBeforeNext === -1).to.be.true;
        done();
      })
      .catch(() => {
        done(Error('must not reject'));
      });
  });

  it('penalty applies options.customDuration to set expire', (done) => {
    const testKey = 'options.customDuration';
    const rateLimiterMemory = new RateLimiterMemory({ points: 1, duration: 5 });
    rateLimiterMemory.penalty(testKey, 1, { customDuration: 1 })
      .then((res) => {
        expect(res.msBeforeNext <= 1000).to.be.true;
        done();
      })
      .catch(() => {
        done(Error('must not reject'));
      });
  });

  it('reward applies options.customDuration to set expire', (done) => {
    const testKey = 'options.customDuration';
    const rateLimiterMemory = new RateLimiterMemory({ points: 1, duration: 5 });
    rateLimiterMemory.reward(testKey, 1, { customDuration: 1 })
      .then((res) => {
        expect(res.msBeforeNext <= 1000).to.be.true;
        done();
      })
      .catch(() => {
        done(Error('must not reject'));
      });
  });

  it('does not expire key if duration set to 0', (done) => {
    const testKey = 'neverexpire';
    const rateLimiterMemory = new RateLimiterMemory({ points: 2, duration: 0 });
    rateLimiterMemory.consume(testKey, 1)
      .then(() => {
        rateLimiterMemory.consume(testKey, 1)
          .then(() => {
            rateLimiterMemory.get(testKey)
              .then((res) => {
                expect(res.consumedPoints).to.equal(2);
                expect(res.msBeforeNext).to.equal(-1);
                done();
              });
          })
          .catch((err) => {
            done(err);
          });
      })
      .catch((err) => {
        done(err);
      });
  });

  it('block key forever, if secDuration is 0', (done) => {
    const testKey = 'neverexpire';
    const rateLimiter = new RateLimiterMemory({ points: 1, duration: 1 });
    rateLimiter.block(testKey, 0)
      .then(() => {
        setTimeout(() => {
          rateLimiter.get(testKey)
            .then((res) => {
              expect(res.consumedPoints).to.equal(2);
              expect(res.msBeforeNext).to.equal(-1);
              done();
            });
        }, 1000);
      })
      .catch((err) => {
        done(err);
      });
  });

  it('set points by key', (done) => {
    const testKey = 'set';
    const rateLimiter = new RateLimiterMemory({ points: 10, duration: 1 });
    rateLimiter.set(testKey, 12)
      .then(() => {
        rateLimiter.get(testKey)
          .then((res) => {
            expect(res.consumedPoints).to.equal(12);
            expect(res.remainingPoints).to.equal(0);
            done();
          });
      })
      .catch((err) => {
        done(err);
      });
  });

  it('set points by key for duration if secDuration is not set', (done) => {
    const testKey = 'setduration';
    const rateLimiter = new RateLimiterMemory({ points: 10, duration: 1 });
    rateLimiter.set(testKey, 12)
      .then(() => {
        setTimeout(() => {
          rateLimiter.get(testKey)
            .then((res) => {
              expect(res).to.equal(null);
              done();
            })
            .catch((err) => {
              done(err);
            });
        }, 1100);
      })
      .catch((err) => {
        done(err);
      });
  });

  it('set points by key forever', (done) => {
    const testKey = 'setforever';
    const rateLimiter = new RateLimiterMemory({ points: 10, duration: 1 });
    rateLimiter.set(testKey, 12, 0)
      .then(() => {
        setTimeout(() => {
          rateLimiter.get(testKey)
            .then((res) => {
              expect(res.consumedPoints).to.equal(12);
              expect(res.msBeforeNext).to.equal(-1);
              done();
            });
        }, 1100);
      })
      .catch((err) => {
        done(err);
      });
  });

  it('consume should start new time window if previous already expired (msBeforeNext is negative)', (done) => {
    const keyPrefix = 'test'
    const testKey = 'consume-negative-before-next';
    const rateLimiterMemory = new RateLimiterMemory({ points: 2, duration: 5, keyPrefix });
    rateLimiterMemory.consume(testKey)
      .then(() => {
        expect(rateLimiterMemory._memoryStorage._storage.has(`${keyPrefix}:${testKey}`))
          .to.equal(true)
        rateLimiterMemory._memoryStorage._storage.get(`${keyPrefix}:${testKey}`).expiresAt = new Date(Date.now() - 1000)

        rateLimiterMemory.consume(testKey)
          .then((res) => {
            expect(res.consumedPoints).to.equal(1);
            expect(res.remainingPoints).to.equal(1);
            expect(res.msBeforeNext).to.equal(5000);
            done();
          })
          .catch((err) => {
            done(err);
          });
      })
      .catch((err) => {
        done(err);
      });
  });

  it('does not allow to consume if points is zero', (done) => {
    const testKey = 'consumezero';
    const rateLimiterMemory = new RateLimiterMemory({ points: 0, duration: 5 });
    rateLimiterMemory.consume(testKey, 1)
      .then(() => {})
      .catch((rejRes) => {
        expect(rejRes.msBeforeNext >= 0).to.equal(true);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it('rejects points that are not an integer in consume, penalty and reward', async () => {
    const rateLimiterMemory = new RateLimiterMemory({ points: 3, duration: 60 });
    const invalidPoints = [NaN, Infinity, -Infinity, 1.5, 1e21, '2.0', '-3', 'abc', null, {}];
    const methods = ['consume', 'penalty', 'reward'];

    const calls = [];
    methods.forEach((method) => {
      invalidPoints.forEach((points) => {
        calls.push(
          rateLimiterMemory[method]('invalidpoints', points).then(
            () => `${method}(${String(points)}) resolved`,
            (err) => (err instanceof Error ? null : `${method}(${String(points)}) rejected with a non-Error`)
          )
        );
      });
    });
    const failures = (await Promise.all(calls)).filter(Boolean);
    expect(failures).to.deep.equal([]);

    // Nothing was stored for the key
    expect(await rateLimiterMemory.get('invalidpoints')).to.equal(null);
  });

  it('accepts negative integers and integer strings like RateLimiterRedis', async () => {
    const rateLimiterMemory = new RateLimiterMemory({ points: 10, duration: 60 });
    await rateLimiterMemory.consume('accepted', 1);
    const res = await rateLimiterMemory.consume('accepted', '2');
    expect(res.consumedPoints).to.equal(3);
    const res2 = await rateLimiterMemory.consume('accepted', -3);
    expect(res2.consumedPoints).to.equal(0);
  });

  it('converts string points before the blockDuration check', async () => {
    const rateLimiterMemory = new RateLimiterMemory({ points: 1, duration: 60, blockDuration: 60 });
    await rateLimiterMemory.consume('strblock', 1);
    const rej = await rateLimiterMemory.consume('strblock', '1').catch((e) => e);
    expect(rej.consumedPoints).to.equal(2);
    expect(rej.msBeforeNext).to.be.above(0);
  });

  it('keeps limiting a key after consume was called with NaN', async () => {
    const rateLimiterMemory = new RateLimiterMemory({ points: 2, duration: 60 });
    await rateLimiterMemory.consume('nanpoints', NaN).catch(() => {});

    await rateLimiterMemory.consume('nanpoints', 1);
    await rateLimiterMemory.consume('nanpoints', 1);
    let rejRes = null;
    try {
      await rateLimiterMemory.consume('nanpoints', 1);
    } catch (e) {
      rejRes = e;
    }
    expect(rejRes.consumedPoints).to.equal(3);
  });

  it('still accepts zero points', async () => {
    const rateLimiterMemory = new RateLimiterMemory({ points: 2, duration: 60 });
    const res = await rateLimiterMemory.consume('zeropoints', 0);
    expect(res.consumedPoints).to.equal(0);
  });

  it('execute evenly waits for a delay that does not fit into a single timer', async () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const clock = sinon.useFakeTimers();
    try {
      const limiter = new RateLimiterMemory({
        points: 2, duration: 60 * 24 * 60 * 60, execEvenly: true,
      });
      await limiter.consume('evenlyLong');

      // 60 days / (0 remaining points + 2) = 30 days
      let res = null;
      limiter.consume('evenlyLong').then((r) => { res = r; });
      await clock.tickAsync((30 * dayMs) - 1);
      expect(res).to.equal(null);

      await clock.tickAsync(1);
      expect(res.consumedPoints).to.equal(2);
      expect(res.msBeforeNext).to.equal(30 * dayMs);
    } finally {
      clock.restore();
    }
  });
});
