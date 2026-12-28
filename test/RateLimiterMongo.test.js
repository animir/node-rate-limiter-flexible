/* eslint-disable no-new */
const {
  describe, it, beforeEach, before,
} = require('mocha');
const { expect } = require('chai');
const sinon = require('sinon');
const RateLimiterMongo = require('../lib/RateLimiterMongo');
const RateLimiterMemory = require('../lib/RateLimiterMemory');

describe('RateLimiterMongo with fixed window', function RateLimiterMongoTest() {
  this.timeout(5000);
  let mongoClient;
  let mongoClientV4;
  let mongoClientStub;
  let mongoDb;
  let mongoCollection;
  let stubMongoDbCollection;

  before(() => {
    mongoClient = {
      db: () => {},
      topology: {},
    };

    mongoClientV4 = {
      collection: () => {},
      client: {},
    };

    mongoDb = {
      collection: () => {},
    };

    stubMongoDbCollection = sinon.stub(mongoDb, 'collection').callsFake(() => mongoCollection);
    mongoClientStub = sinon.stub(mongoClient, 'db').callsFake(() => mongoDb);
    sinon.stub(mongoClientV4, 'collection').callsFake(() => mongoCollection);
  });

  beforeEach(() => {
    mongoCollection = {
      createIndex: () => {},
      findOneAndUpdate: () => {},
      findOne: () => {},
      deleteOne: () => {},
    };
    sinon.stub(mongoCollection, 'createIndex').callsFake(() => {});
  });

  it('throws error if storeClient not set', (done) => {
    try {
      new RateLimiterMongo({ points: 2, duration: 5 });
    } catch (err) {
      done();
    }
  });

  it('consume 1 point', (done) => {
    const testKey = 'consume1';
    sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake(() => {
      const res = {
        value: {
          points: 1,
          expire: 5000,
        },
      };
      return Promise.resolve(res);
    });

    const rateLimiter = new RateLimiterMongo({ storeClient: mongoClient, points: 2, duration: 5 });
    rateLimiter.consume(testKey)
      .then((res) => {
        expect(res.consumedPoints).to.equal(1);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it('rejected when consume more than maximum points', (done) => {
    const testKey = 'consumerej';
    sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake(() => {
      const res = {
        value: {
          points: 2,
          expire: 5000,
        },
      };
      return Promise.resolve(res);
    });

    const rateLimiter = new RateLimiterMongo({ storeClient: mongoClient, points: 1, duration: 5 });
    rateLimiter.consume(testKey, 2)
      .then(() => {
        done(Error('have to reject'));
      })
      .catch((err) => {
        expect(err.consumedPoints).to.equal(2);
        done();
      });
  });

  it('does not allow to consume if points is zero', (done) => {
    const testKey = 'consumezero';
    sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake(() => {
      const res = {
        value: {
          points: 1,
          expire: 5000,
        },
      };
      return Promise.resolve(res);
    });

    const rateLimiter = new RateLimiterMongo({ storeClient: mongoClient, points: 0, duration: 5 });
    rateLimiter.consume(testKey, 1)
      .then(() => {})
      .catch((rejRes) => {
        expect(rejRes.msBeforeNext >= 0).to.equal(true);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it('makes penalty', (done) => {
    const testKey = 'penalty1';
    sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake(() => {
      const res = {
        value: {
          points: 1,
          expire: 5000,
        },
      };
      return Promise.resolve(res);
    });

    const rateLimiter = new RateLimiterMongo({ storeClient: mongoClient, points: 2, duration: 5 });
    rateLimiter.penalty(testKey)
      .then((res) => {
        expect(res.consumedPoints).to.equal(1);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it('reward points', (done) => {
    const testKey = 'reward1';
    sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake(() => {
      const res = {
        value: {
          points: -1,
          expire: 5000,
        },
      };
      return Promise.resolve(res);
    });

    const rateLimiter = new RateLimiterMongo({ storeClient: mongoClient, points: 2, duration: 5 });
    rateLimiter.reward(testKey)
      .then((res) => {
        expect(res.consumedPoints).to.equal(-1);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it('consume using insuranceLimiter when Mongo error', (done) => {
    const testKey = 'errorinsurance';

    sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake(() => Promise.reject(Error('Mongo error')));

    const rateLimiter = new RateLimiterMongo({
      storeClient: mongoClient,
      points: 4,
      duration: 1,
      insuranceLimiter: new RateLimiterMemory({
        points: 2,
        duration: 2,
      }),
    });
    rateLimiter.consume(testKey)
      .then((res) => {
        expect(res.remainingPoints).to.equal(1);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it('block key in memory when inMemory block options set up', (done) => {
    const testKey = 'blockmem';
    sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake(() => {
      const res = {
        value: {
          points: 11,
          expire: 5000,
        },
      };
      return Promise.resolve(res);
    });

    const rateLimiter = new RateLimiterMongo({
      storeClient: mongoClient,
      points: 2,
      duration: 5,
      inMemoryBlockOnConsumed: 10,
      inMemoryBlockDuration: 10,
    });
    rateLimiter.consume(testKey)
      .then(() => {
        done(Error('have to reject'));
      })
      .catch(() => {
        expect(rateLimiter._inMemoryBlockedKeys.msBeforeExpire(rateLimiter.getKey(testKey)) > 0).to.equal(true);
        done();
      });
  });

  it('blocks key for block duration when consumed more than points', (done) => {
    const testKey = 'block';
    sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake(() => {
      const res = {
        value: {
          points: 2,
          expire: 1000,
        },
      };
      return Promise.resolve(res);
    });

    const rateLimiter = new RateLimiterMongo({
      storeClient: mongoClient, points: 1, duration: 1, blockDuration: 2,
    });
    rateLimiter.consume(testKey, 2)
      .then(() => {
        done(Error('must not resolve'));
      })
      .catch((rej) => {
        expect(rej.msBeforeNext > 1000).to.equal(true);
        done();
      });
  });

  it('block using insuranceLimiter when Mongo error', (done) => {
    const testKey = 'mongoerrorblock';
    sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake(() => Promise.reject(Error('Mongo error')));

    const rateLimiter = new RateLimiterMongo({
      storeClient: mongoClient,
      points: 1,
      duration: 1,
      blockDuration: 2,
      insuranceLimiter: new RateLimiterMemory({
        points: 1,
        duration: 1,
      }),
    });
    rateLimiter.block(testKey, 2)
      .then((res) => {
        expect(res.msBeforeNext > 1000 && res.msBeforeNext <= 2000).to.equal(true);
        done();
      })
      .catch(() => {
        done(Error('must not reject'));
      });
  });

  it('return correct data with _getRateLimiterRes', () => {
    const rateLimiter = new RateLimiterMongo({ points: 5, duration: 1, storeClient: mongoClient });

    const res = rateLimiter._getRateLimiterRes('test', 1, {
      value: {
        points: 3,
        expire: new Date(Date.now() + 1000).toISOString(),
      },
    });

    expect(res.msBeforeNext <= 1000
      && res.consumedPoints === 3
      && res.isFirstInDuration === false
      && res.remainingPoints === 2).to.equal(true);
  });

  it('get points', (done) => {
    const testKey = 'get';

    sinon.stub(mongoCollection, 'findOne').callsFake(() => {
      const res = {
        value: {
          points: 1,
          expire: 1000,
        },
      };
      return Promise.resolve(res);
    });

    const rateLimiter = new RateLimiterMongo({
      storeClient: mongoClient, points: 1, duration: 1,
    });

    rateLimiter.get(testKey)
      .then((res) => {
        expect(res.consumedPoints).to.equal(1);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it('get points return NULL if key is not set', (done) => {
    const testKey = 'getnull';

    sinon.stub(mongoCollection, 'findOne').callsFake(() => {
      const res = null;
      return Promise.resolve(res);
    });

    const rateLimiter = new RateLimiterMongo({
      storeClient: mongoClient, points: 1, duration: 1,
    });

    rateLimiter.get(testKey)
      .then((res) => {
        expect(res).to.equal(null);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it('get points return NULL if key is not set and store returns undefined', (done) => {
    const testKey = 'getnull';

    sinon.stub(mongoCollection, 'findOne').callsFake(() => {
      return Promise.resolve(undefined);
    });

    const rateLimiter = new RateLimiterMongo({
      storeClient: mongoClient, points: 1, duration: 1,
    });

    rateLimiter.get(testKey)
      .then((res) => {
        expect(res).to.equal(null);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it('use dbName from options if db is function', () => {
    mongoClientStub.restore();
    mongoClientStub = sinon.stub(mongoClient, 'db').callsFake((dbName) => {
      expect(dbName).to.equal('test');
      return mongoDb;
    });

    new RateLimiterMongo({
      storeClient: mongoClient, dbName: 'test', points: 4, duration: 1,
    });

    mongoClientStub.restore();
    mongoClientStub = sinon.stub(mongoClient, 'db').callsFake(() => mongoDb);
  });

  it('use collection from client instead of db if Mongoose in use', () => {
    const createIndex = sinon.spy();
    const mongooseConnection = {
      collection: () => ({
        createIndex,
      }),
    };

    new RateLimiterMongo({
      storeClient: mongooseConnection, points: 4, duration: 1,
    });
    expect(createIndex.called);
  });

  it('delete key and return true', (done) => {
    const testKey = 'deletetrue';
    sinon.stub(mongoCollection, 'deleteOne').callsFake(() => Promise.resolve({
      deletedCount: 1,
    }));

    const rateLimiter = new RateLimiterMongo({
      storeClient: mongoClient, points: 1, duration: 1, blockDuration: 2,
    });

    rateLimiter.delete(testKey)
      .then((res) => {
        expect(res).to.equal(true);
        done();
      });
  });

  it('delete returns false, if there is no key', (done) => {
    const testKey = 'deletefalse';
    sinon.stub(mongoCollection, 'deleteOne').callsFake(() => Promise.resolve({
      result: {
        n: 0,
      },
    }));

    const rateLimiter = new RateLimiterMongo({
      storeClient: mongoClient, points: 1, duration: 1, blockDuration: 2,
    });

    rateLimiter.delete(testKey)
      .then((res) => {
        expect(res).to.equal(false);
        done();
      });
  });

  it('uses tableName option to create collection', (done) => {
    const tableName = 'collection_name';

    stubMongoDbCollection.restore();
    stubMongoDbCollection = sinon.stub(mongoDb, 'collection').callsFake((name) => {
      expect(name).to.equal(tableName);
      stubMongoDbCollection.restore();
      stubMongoDbCollection = sinon.stub(mongoDb, 'collection').callsFake(() => mongoCollection);
      done();
      return mongoCollection;
    });

    const client = {
      db: () => mongoDb,
    };

    new RateLimiterMongo({
      storeClient: client,
      tableName,
      points: 4,
      duration: 1,
    });
  });

  it('_upsert adds options.attrs to where clause to find document by additional attributes in conjunction with key', (done) => {
    const testKey = '_upsert';
    const testAttrs = {
      country: 'country1',
    };
    sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake((where) => {
      expect(where.country).to.equal(testAttrs.country);
      done();
      return Promise.resolve({
        value: {
          points: 1,
          expire: 5000,
        },
      });
    });

    const rateLimiter = new RateLimiterMongo({ storeClient: mongoClient, points: 2, duration: 5 });
    rateLimiter.consume(testKey, 1, { attrs: testAttrs })
      .catch((err) => {
        done(err);
      });
  });

  it('forced _upsert adds options.attrs to where clause to find document by additional attributes in conjunction with key', (done) => {
    const testKey = '_upsertforce';
    const testAttrs = {
      country: 'country2',
    };
    sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake((where) => {
      expect(where.country).to.equal(testAttrs.country);
      done();
      return Promise.resolve({
        value: {
          points: 1,
          expire: 5000,
        },
      });
    });

    const rateLimiter = new RateLimiterMongo({ storeClient: mongoClient, points: 2, duration: 5 });
    rateLimiter.block(testKey, 1, { attrs: testAttrs })
      .catch((err) => {
        done(err);
      });
  });

  it('consume adds options.attrs to where clause when it blocks key for blockDuration', (done) => {
    const testKey = 'blockattrs';
    const testAttrs = {
      country: 'country5',
    };
    const stubFindOneAndUpdate = sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake(() => Promise.resolve({
      value: {
        points: 3,
        expire: 5000,
      },
    }));

    const rateLimiter = new RateLimiterMongo({
      storeClient: mongoClient, points: 2, duration: 5, blockDuration: 10,
    });
    rateLimiter.consume(testKey, 1, { attrs: testAttrs })
      .then(() => {
        done(new Error('must not'));
      })
      .catch(() => {
        expect(stubFindOneAndUpdate.callCount).to.equal(2);
        expect(stubFindOneAndUpdate.secondCall.args[0].country).to.equal(testAttrs.country);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it('_upsert adds options.attrs to where clause when it retries after two duplicate key errors', (done) => {
    const testKey = 'retryattrs';
    const testAttrs = {
      country: 'country6',
    };
    const stubFindOneAndUpdate = sinon.stub(mongoCollection, 'findOneAndUpdate');
    stubFindOneAndUpdate.onCall(0).rejects({ code: 11000 });
    stubFindOneAndUpdate.onCall(1).rejects({ code: 11000 });
    stubFindOneAndUpdate.onCall(2).resolves({
      value: {
        points: 1,
        expire: 5000,
      },
    });

    const rateLimiter = new RateLimiterMongo({ storeClient: mongoClient, points: 2, duration: 5 });
    rateLimiter.consume(testKey, 1, { attrs: testAttrs })
      .then(() => {
        expect(stubFindOneAndUpdate.callCount).to.equal(3);
        expect(stubFindOneAndUpdate.thirdCall.args[0].country).to.equal(testAttrs.country);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it('rejects with duplicate key error when all retries fail', (done) => {
    const testKey = 'retrylimit';
    const duplicateKeyError = Object.assign(new Error('E11000 duplicate key error'), { code: 11000 });
    // setImmediate lets the test time out if retries never stop
    const stubFindOneAndUpdate = sinon.stub(mongoCollection, 'findOneAndUpdate')
      .callsFake(() => new Promise((resolve, reject) => setImmediate(reject, duplicateKeyError)));

    const rateLimiter = new RateLimiterMongo({ storeClient: mongoClient, points: 2, duration: 5 });
    rateLimiter.consume(testKey, 1, { attrs: { country: 'country7' } })
      .then(() => {
        done(new Error('must not'));
      })
      .catch((err) => {
        expect(err).to.equal(duplicateKeyError);
        // The first attempt and 3 retries, 2 calls each
        expect(stubFindOneAndUpdate.callCount).to.equal(8);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it('_get adds options.attrs to where clause to find document by additional attributes in conjunction with key', (done) => {
    const testKey = '_get';
    const testAttrs = {
      country: 'country3',
    };
    sinon.stub(mongoCollection, 'findOne').callsFake((where) => {
      expect(where.country).to.equal(testAttrs.country);
      done();
      return Promise.resolve({
        value: {
          points: 1,
          expire: 5000,
        },
      });
    });

    const rateLimiter = new RateLimiterMongo({ storeClient: mongoClient, points: 2, duration: 5 });
    rateLimiter.get(testKey, { attrs: testAttrs });
  });

  it('_delete adds options.attrs to where clause to find document by additional attributes in conjunction with key', (done) => {
    const testKey = '_delete';
    const testAttrs = {
      country: 'country4',
    };
    sinon.stub(mongoCollection, 'deleteOne').callsFake((where) => {
      expect(where.country).to.equal(testAttrs.country);
      done();
      return Promise.resolve({
        result: {
          n: 0,
        },
      });
    });

    const rateLimiter = new RateLimiterMongo({ storeClient: mongoClient, points: 2, duration: 5 });
    rateLimiter.delete(testKey, { attrs: testAttrs });
  });

  it('set indexKeyPrefix empty {} if not provided', () => {
    const rateLimiter = new RateLimiterMongo({ storeClient: mongoClient, points: 2, duration: 5 });
    expect(Object.keys(rateLimiter.indexKeyPrefix).length).to.equal(0);
  });

  it('does not expire key if duration set to 0', (done) => {
    const testKey = 'neverexpire';
    const stubFindOneAndUpdate = sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake(() => {
      const res = {
        value: {
          points: 1,
          expire: null,
        },
      };
      return Promise.resolve(res);
    });
    const rateLimiter = new RateLimiterMongo({ storeClient: mongoClient, points: 2, duration: 0 });
    rateLimiter.consume(testKey, 1)
      .then(() => {
        stubFindOneAndUpdate.restore();
        const stubFindOneAndUpdate2 = sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake(() => {
          const res = {
            value: {
              points: 2,
              expire: null,
            },
          };
          return Promise.resolve(res);
        });
        rateLimiter.consume(testKey, 1)
          .then(() => {
            stubFindOneAndUpdate2.restore();
            const stubFindOne = sinon.stub(mongoCollection, 'findOne').callsFake(() => Promise.resolve({
              value: {
                points: 2,
                expire: null,
              },
            }));
            rateLimiter.get(testKey)
              .then((res) => {
                expect(res.consumedPoints).to.equal(2);
                expect(res.msBeforeNext).to.equal(-1);
                stubFindOne.restore();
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
    const stubFindOneAndUpdate = sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake(() => {
      const res = {
        value: {
          points: 2,
          expire: null,
        },
      };
      return Promise.resolve(res);
    });
    const rateLimiter = new RateLimiterMongo({ storeClient: mongoClient, points: 1, duration: 1 });
    rateLimiter.block(testKey, 0)
      .then(() => {
        setTimeout(() => {
          stubFindOneAndUpdate.restore();
          const stubFindOne = sinon.stub(mongoCollection, 'findOne').callsFake(() => Promise.resolve({
            value: {
              points: 2,
              expire: null,
            },
          }));
          rateLimiter.get(testKey)
            .then((res) => {
              expect(res.consumedPoints).to.equal(2);
              expect(res.msBeforeNext).to.equal(-1);
              stubFindOne.restore();
              done();
            });
        }, 1000);
      })
      .catch((err) => {
        done(err);
      });
  });

  it('consume 1 point (driver v3.6.7+)', (done) => {
    const testKey = 'consume1v3';
    sinon.stub(mongoClient, 'topology').value({ s: { options: { metadata: { driver: { version: '3.6.7' } } } } });
    sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake((where, upsertData, upsertOptions) => {
      expect(upsertOptions.returnDocument).to.equal('after');

      const res = {
        value: {
          points: 1,
          expire: 5000,
        },
      };
      return Promise.resolve(res);
    });

    const rateLimiter = new RateLimiterMongo({ storeClient: mongoClient, points: 2, duration: 5 });
    rateLimiter.consume(testKey)
      .then((res) => {
        expect(res.consumedPoints).to.equal(1);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it('consume 1 point (driver v4)', (done) => {
    const testKey = 'consume1v4';
    sinon.stub(mongoClient, 'topology').value({ s: { options: { metadata: { driver: { version: '4.0' } } } } });
    sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake((where, upsertData, upsertOptions) => {
      expect(upsertOptions.returnDocument).to.equal('after');

      const res = {
        value: {
          points: 1,
          expire: 5000,
        },
      };
      return Promise.resolve(res);
    });

    const rateLimiter = new RateLimiterMongo({ storeClient: mongoClient, points: 2, duration: 5 });
    rateLimiter.consume(testKey)
      .then((res) => {
        expect(res.consumedPoints).to.equal(1);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it('consume 1 point (driver v4.1.3)', (done) => {
    const testKey = 'consume1v4.1.3';
    sinon.stub(mongoClientV4, 'client').value({ topology: { s: { options: { metadata: { driver: { version: '4.1.3' } } } } } });
    sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake((where, upsertData, upsertOptions) => {
      expect(upsertOptions.returnDocument).to.equal('after');

      const res = {
        value: {
          points: 1,
          expire: 5000,
        },
      };
      return Promise.resolve(res);
    });

    const rateLimiter = new RateLimiterMongo({ storeClient: mongoClientV4, points: 2, duration: 5 });
    rateLimiter.consume(testKey)
      .then((res) => {
        expect(res.consumedPoints).to.equal(1);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it("shouldn't create indexes if disableIndexesCreation is true", (done) => {
    new RateLimiterMongo({ storeClient: mongoClient, points: 2, duration: 5, disableIndexesCreation: true });
    expect(mongoCollection.createIndex.notCalled).to.equal(true);
    done();
  });

  it('consume 1 point (driver v7 - Mongoose 9)', (done) => {
    const testKey = 'consume1v7';
    // Driver v7+ doesn't expose metadata, so topology is undefined or metadata is missing
    const mongoClientV7 = {
      db: () => mongoDb,
      topology: {
        s: {
          options: {
            // metadata property removed in driver v7
          },
        },
      },
    };
    sinon.stub(mongoClientV7, 'db').callsFake(() => mongoDb);
    sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake((where, upsertData, upsertOptions) => {
      expect(upsertOptions.returnDocument).to.equal('after');

      const res = {
        value: {
          points: 1,
          expire: 5000,
        },
      };
      return Promise.resolve(res);
    });

    const rateLimiter = new RateLimiterMongo({ storeClient: mongoClientV7, points: 2, duration: 5 });
    rateLimiter.consume(testKey)
      .then((res) => {
        expect(res.consumedPoints).to.equal(1);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it('consume 1 point (Mongoose 9 connection object)', (done) => {
    const testKey = 'consume1mongoose9';
    // Mongoose 9 connection object structure
    const mongooseConnection = {
      collection: () => mongoCollection,
      // No metadata exposed in driver v7+
    };

    sinon.stub(mongoCollection, 'findOneAndUpdate').callsFake((where, upsertData, upsertOptions) => {
      expect(upsertOptions.returnDocument).to.equal('after');

      const res = {
        value: {
          points: 1,
          expire: 5000,
        },
      };
      return Promise.resolve(res);
    });

    const rateLimiter = new RateLimiterMongo({ storeClient: mongooseConnection, points: 2, duration: 5 });
    rateLimiter.consume(testKey)
      .then((res) => {
        expect(res.consumedPoints).to.equal(1);
        done();
      })
      .catch((err) => {
        done(err);
      });
  });

  it('does not leave a rejected storeClient promise unhandled', async () => {
    const unhandled = [];
    const onUnhandled = (err) => unhandled.push(err);
    const consoleError = sinon.stub(console, 'error');
    process.on('unhandledRejection', onUnhandled);
    try {
      const connecting = Promise.reject(new Error('connect failed'));
      connecting.catch(() => {});
      new RateLimiterMongo({ storeClient: connecting, points: 2, duration: 5 });
      await new Promise((resolve) => { setTimeout(resolve, 50); });
    } finally {
      process.removeListener('unhandledRejection', onUnhandled);
      consoleError.restore();
    }
    expect(unhandled).to.have.lengthOf(0);
  });
});
