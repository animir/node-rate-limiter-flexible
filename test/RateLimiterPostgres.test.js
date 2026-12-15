/* eslint-disable no-new */
const {
  describe, it, beforeEach, afterEach,
} = require('mocha');
const { expect } = require('chai');
const sinon = require('sinon');
const RateLimiterPostgres = require('../lib/RateLimiterPostgres');
const RateLimiterMemory = require('../lib/RateLimiterMemory');

describe('RateLimiterPostgres with fixed window', function RateLimiterPostgresTest() {
  this.timeout(5000);
  const pgClient = {
    query: () => {},
  };

  let pgClientStub;

  beforeEach(() => {
    pgClientStub = sinon.stub(pgClient, 'query').callsFake(() => Promise.resolve());
  });

  afterEach(() => {
    pgClientStub.restore();
  });

  it('throw error if can not create table', (done) => {
    pgClientStub.restore();
    pgClientStub = sinon.stub(pgClient, 'query').callsFake(() => Promise.reject(Error('test')));

    new RateLimiterPostgres({
      storeClient: pgClient, storeType: 'client', points: 2, duration: 5,
    }, (e) => {
      expect(e instanceof Error).to.equal(true);
      done();
    });
  });

  it('do not create a table if tableCreated option is true', (done) => {
    const pgClientTableCreated = {
      query: () => {},
    };
    sinon.spy(pgClientTableCreated, 'query');
    const rateLimiter = new RateLimiterPostgres({ // eslint-disable-line
      storeClient: pgClientTableCreated, storeType: 'client', tableCreated: true, points: 4, duration: 1,
    });
    setTimeout(() => {
      expect(pgClientTableCreated.query.callCount).to.equal(0);
      done();
    }, 1000);
  });

  it('callback called even if tableCreated option is true', (done) => {
    pgClientStub.restore();
    pgClientStub = sinon.stub(pgClient, 'query').callsFake(() => Promise.resolve());

    new RateLimiterPostgres({
      storeClient: pgClient, storeType: 'client', tableCreated: true, points: 4, duration: 1,
    }, () => {
      done();
    });
  });

  it('runs the create-table query without a named prepared statement (#196)', (done) => {
    // The create-table query carries no `name` and runs once, so it must not be
    // sent as a named prepared statement (previously the name became
    // `<prefix>:undefined`). Named queries must still keep their name.
    const rateLimiter = new RateLimiterPostgres({
      storeClient: pgClient, storeType: 'client', points: 2, duration: 5,
    }, () => {
      try {
        const createTableQuery = pgClientStub.getCall(0).args[0];
        expect(createTableQuery.text).to.match(/CREATE TABLE/i);
        expect('name' in createTableQuery).to.equal(false);
      } catch (err) {
        done(err);
        return;
      }

      pgClientStub.restore();
      pgClientStub = sinon.stub(pgClient, 'query').resolves({
        rows: [{ points: 1, expire: 5000 }],
      });
      rateLimiter.consume('test196')
        .then(() => {
          const namedQuery = pgClientStub.getCall(0).args[0];
          expect(namedQuery.name).to.be.a('string');
          expect(namedQuery.name).to.match(/rlflx-upsert$/);
          done();
        })
        .catch(done);
    });
  });

  it('consume 1 point', (done) => {
    const testKey = 'consume1';

    const rateLimiter = new RateLimiterPostgres({
      storeClient: pgClient, storeType: 'client', points: 2, duration: 5,
    }, () => {
      pgClientStub.restore();
      pgClientStub = sinon.stub(pgClient, 'query').resolves({
        rows: [{ points: 1, expire: 5000 }],
      });

      rateLimiter.consume(testKey)
        .then((res) => {
          expect(res.consumedPoints).to.equal(1);
          done();
        })
        .catch((err) => {
          done(err);
        });
    });
  });

  it('rejected when consume more than maximum points', (done) => {
    const testKey = 'consumerej';

    const rateLimiter = new RateLimiterPostgres({
      storeClient: pgClient, storeType: 'client', points: 1, duration: 5,
    }, () => {
      pgClientStub.restore();
      pgClientStub = sinon.stub(pgClient, 'query').resolves({
        rows: [{ points: 2, expire: 5000 }],
      });
      rateLimiter.consume(testKey, 2)
        .then(() => {
          done(Error('have to reject'));
        })
        .catch((err) => {
          expect(err.consumedPoints).to.equal(2);
          done();
        });
    });
  });

  it('does not allow to consume if points is zero', (done) => {
    const testKey = 'consumezero';

    const rateLimiter = new RateLimiterPostgres({
      storeClient: pgClient, storeType: 'client', points: 0, duration: 5,
    }, () => {
      pgClientStub.restore();
      pgClientStub = sinon.stub(pgClient, 'query').resolves({
        rows: [{ points: 1, expire: 5000 }],
      });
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
  });

  it('blocks key for block duration when consumed more than points', (done) => {
    const testKey = 'block';

    const rateLimiter = new RateLimiterPostgres({
      storeClient: pgClient, storeType: 'client', points: 1, duration: 1, blockDuration: 2,
    }, () => {
      pgClientStub.restore();
      pgClientStub = sinon.stub(pgClient, 'query').resolves({
        rows: [{ points: 2, expire: 1000 }],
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
  });

  it('return correct data with _getRateLimiterRes', () => {
    const rateLimiter = new RateLimiterPostgres({ points: 5, duration: 1, storeClient: pgClient, storeType: 'client' });

    const res = rateLimiter._getRateLimiterRes('test', 1, {
      rows: [{ points: 3, expire: Date.now() + 1000 }],
    });

    expect(res.msBeforeNext <= 1000
      && res.consumedPoints === 3
      && res.isFirstInDuration === false
      && res.remainingPoints === 2).to.equal(true);
  });

  it('get points', (done) => {
    const testKey = 'get';

    const rateLimiter = new RateLimiterPostgres({
      storeClient: pgClient, storeType: 'client', points: 2, duration: 5,
    }, () => {
      pgClientStub.restore();
      pgClientStub = sinon.stub(pgClient, 'query').resolves({
        rows: [{ points: 1, expire: 5000 }],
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
  });

  it('get points return NULL if key is not set', (done) => {
    const testKey = 'getnull';

    const rateLimiter = new RateLimiterPostgres({
      storeClient: pgClient, storeType: 'client', points: 2, duration: 5,
    }, () => {
      pgClientStub.restore();
      pgClientStub = sinon.stub(pgClient, 'query').resolves({
        rowCount: 0,
        rows: [],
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
  });

  it('get points using insuranceLimiter on Postgres error', (done) => {
    const testKey = 'geterror';

    const rateLimiter = new RateLimiterPostgres({
      storeClient: pgClient,
      storeType: 'client',
      points: 1,
      duration: 1,
      insuranceLimiter: new RateLimiterMemory({
        points: 1,
        duration: 1,
      }),
    }, () => {
      pgClientStub.restore();
      pgClientStub = sinon.stub(pgClient, 'query').callsFake(() => Promise.reject(Error('test')));

      rateLimiter.get(testKey)
        .then((res) => {
          expect(res).to.equal(null);
          done();
        })
        .catch((err) => {
          done(err);
        });
    });
  });

  it('block custom key using insuranceLimiter on Postgres error', (done) => {
    const testKey = 'postgreserrorblock';

    const rateLimiter = new RateLimiterPostgres({
      storeClient: pgClient,
      storeType: 'client',
      points: 1,
      duration: 1,
      insuranceLimiter: new RateLimiterMemory({
        points: 1,
        duration: 1,
      }),
    }, () => {
      pgClientStub.restore();
      pgClientStub = sinon.stub(pgClient, 'query').callsFake(() => Promise.reject(Error('test')));

      rateLimiter.block(testKey, 3)
        .then((res) => {
          expect(res.msBeforeNext > 2000 && res.msBeforeNext <= 3000).to.equal(true);
          done();
        })
        .catch(() => {
          done(Error('must not reject'));
        });
    });
  });

  it('delete key and return true', (done) => {
    const testKey = 'deletetrue';

    const rateLimiter = new RateLimiterPostgres({
      storeClient: pgClient, storeType: 'client', points: 2, duration: 5,
    }, () => {
      pgClientStub.restore();
      pgClientStub = sinon.stub(pgClient, 'query').resolves({
        rowCount: 1,
      });

      rateLimiter.delete(testKey)
        .then((res) => {
          expect(res).to.equal(true);
          done();
        });
    });
  });

  it('delete returns false, if there is no key', (done) => {
    const testKey = 'deletefalse';

    const rateLimiter = new RateLimiterPostgres({
      storeClient: pgClient, storeType: 'client', points: 2, duration: 5,
    }, () => {
      pgClientStub.restore();
      pgClientStub = sinon.stub(pgClient, 'query').resolves({
        rowCount: 0,
      });

      rateLimiter.delete(testKey)
        .then((res) => {
          expect(res).to.equal(false);
          done();
        });
    });
  });

  it('delete rejects on error', (done) => {
    const testKey = 'deleteerr';

    const rateLimiter = new RateLimiterPostgres({
      storeClient: pgClient, storeType: 'client', points: 2, duration: 5,
    }, () => {
      pgClientStub.restore();
      pgClientStub = sinon.stub(pgClient, 'query').rejects(new Error());

      rateLimiter.delete(testKey)
        .catch(() => {
          done();
        });
    });
  });

  it('query sets unique prefix to prepared statement for every limiter table', (done) => {
    let queryName1;
    let rateLimiter1;
    let rateLimiter2;

    Promise.all([
      new Promise((resolve) => {
        rateLimiter1 = new RateLimiterPostgres({
          storeClient: pgClient, storeType: 'client', tableName: 'upsertqueryname1', points: 4, duration: 1,
        }, () => {
          resolve();
        });
      }),
      new Promise((resolve) => {
        rateLimiter2 = new RateLimiterPostgres({
          storeClient: pgClient, storeType: 'client', tableName: 'upsertqueryname2', points: 4, duration: 1,
        }, () => {
          resolve();
        });
      }),
    ]).then(() => {
      pgClientStub.restore();
      pgClientStub = sinon.stub(pgClient, 'query').callsFake((q) => {
        queryName1 = q.name;
        return Promise.resolve({
          rows: [{ points: 1, expire: 5000 }],
        });
      });

      rateLimiter1.consume('test')
        .then(() => {
          pgClientStub.restore();
          pgClientStub = sinon.stub(pgClient, 'query').callsFake((q) => {
            expect(q.name).to.not.equal(queryName1);
            done();
            return Promise.resolve({
              rows: [{ points: 1, expire: 5000 }],
            });
          });

          rateLimiter2.consume('test');
        });
    });
  });

  it('names prepared statements per schema and per exact table name', (done) => {
    const names = [];
    const client = { query: (q) => { names.push(q.name); return Promise.resolve({ rows: [{ points: 1, expire: null }] }); } };
    const limiters = [
      { schemaName: 'tenant_a', tableName: 'limits' },
      { schemaName: 'tenant_b', tableName: 'limits' },
      { tableName: 'limits' },
      { tableName: 'Limits' },
    ].map(opts => new RateLimiterPostgres({
      storeClient: client, storeType: 'client', tableCreated: true, clearExpiredByTimeout: false, points: 2, duration: 5, ...opts,
    }));

    Promise.all(limiters.map(limiter => limiter.consume('test')))
      .then(() => {
        expect(new Set(names).size).to.equal(4);
        done();
      })
      .catch(done);
  });

  it('keeps long prepared statement names distinct and within 63 bytes', (done) => {
    const names = [];
    const client = { query: (q) => { names.push(q.name); return Promise.resolve({ rows: [{ points: 1, expire: null }] }); } };
    const limiter = new RateLimiterPostgres({
      storeClient: client, storeType: 'client', tableCreated: true, clearExpiredByTimeout: false, points: 2, duration: 5,
      schemaName: 'a_schema_name_long_enough_to_push_the_statement_name', tableName: 'rate_limits',
    });

    limiter.consume('test')
      .then(() => limiter.block('test', 10))
      .then(() => limiter.get('test'))
      .then(() => {
        expect(names.length).to.equal(3);
        expect(new Set(names).size).to.equal(3);
        names.forEach(name => expect(Buffer.byteLength(name)).to.be.at.most(63));
        done();
      })
      .catch(done);
  });

  it('set client type to "client" by constructor name for Client', (done) => {
    class Client {
      Client() {}
      query() {}
    }

    const rateLimiter = new RateLimiterPostgres({
      storeClient: new Client(), points: 4, duration: 1,
    }, () => {
      expect(rateLimiter.clientType).to.equal('client');
      done();
    });
  });

  it('set client type to "pool" by constructor name for Pool', (done) => {
    class Pool {
      Pool() {}
      query() {}
    }

    const rateLimiter = new RateLimiterPostgres({
      storeClient: new Pool(), points: 4, duration: 1,
    }, () => {
      expect(rateLimiter.clientType).to.equal('pool');
      done();
    });
  });

  it('set client type to "sequelize" by constructor name for Sequelize', (done) => {
    class Sequelize {
      Sequelize() {}
      query() {}
    }

    const rateLimiter = new RateLimiterPostgres({
      storeClient: new Sequelize(), points: 4, duration: 1,
    }, () => {
      expect(rateLimiter.clientType).to.equal('sequelize');
      done();
    });
  });

  it('throw error if it is not possible to define client type', (done) => {
    try {
      new RateLimiterPostgres({
        storeClient: {}, points: 4, duration: 1,
      });
    } catch (err) {
      expect(err instanceof Error).to.equal(true);
      done();
    }
  });

  it('private _getConnection returns client for Pool', (done) => {
    class Pool {
      Pool() {}
      query() {}
    }

    const client = new Pool();

    const rateLimiter = new RateLimiterPostgres({
      storeClient: client, points: 4, duration: 1,
    }, () => {
      rateLimiter._getConnection()
        .then((conn) => {
          expect(conn).to.equal(client);
          done();
        });
    });
  });

  it('private _getConnection returns connection from manager for Sequelize', (done) => {
    class Sequelize {
      Sequelize() {}
      query() {}
    }

    const client = new Sequelize();
    client.connectionManager = {
      getConnection: () => Promise.resolve(123),
    };

    const rateLimiter = new RateLimiterPostgres({
      storeClient: client, points: 4, duration: 1,
    }, () => {
      rateLimiter._getConnection()
        .then((res) => {
          expect(res).to.equal(123);
          done();
        });
    });
  });

  it('fallbacks to dialect connection manager when sequelize connectionManager throws', (done) => {
    class Sequelize {
      Sequelize() {}
      query() {}
    }

    const connectionManager = {
      getConnection: sinon.stub().resolves(456),
      releaseConnection: sinon.stub().returns(789),
    };
    const client = new Sequelize();
    client.dialect = { connectionManager };
    Object.defineProperty(client, 'connectionManager', {
      get() {
        throw new Error('Accessing connection manager is not allowed');
      },
    });

    const rateLimiter = new RateLimiterPostgres({
      storeClient: client,
      tableCreated: true,
      clearExpiredByTimeout: false,
      points: 4,
      duration: 1,
    });

    rateLimiter._getConnection()
      .then((conn) => {
        expect(conn).to.equal(456);
        const released = rateLimiter._releaseConnection(conn);
        expect(released).to.equal(789);
        expect(connectionManager.getConnection.calledOnce).to.equal(true);
        expect(connectionManager.releaseConnection.calledWith(conn)).to.equal(true);
        done();
      })
      .catch(done);
  });

  it('uses sequelize connectionManager directly for v6 interface', (done) => {
    class Sequelize {
      Sequelize() {}
      query() {}
    }

    const connectionManager = {
      getConnection: sinon.stub().resolves(111),
      releaseConnection: sinon.stub().returns(222),
    };
    const client = new Sequelize();
    client.connectionManager = connectionManager;

    const rateLimiter = new RateLimiterPostgres({
      storeClient: client,
      tableCreated: true,
      clearExpiredByTimeout: false,
      points: 4,
      duration: 1,
    });

    rateLimiter._getConnection()
      .then((conn) => {
        expect(conn).to.equal(111);
        const released = rateLimiter._releaseConnection(conn);
        expect(released).to.equal(222);
        expect(connectionManager.getConnection.calledOnce).to.equal(true);
        expect(connectionManager.releaseConnection.calledWith(conn)).to.equal(true);
        done();
      })
      .catch(done);
  });

  it('private _getConnection returns acquire connection from Knex', (done) => {
    class Knex {
      Knex() {}
      query() {}
    }

    const client = new Knex();
    client.client = {
      acquireConnection: () => Promise.resolve(321),
    };

    const rateLimiter = new RateLimiterPostgres({
      storeClient: client,
      storeType: 'knex',
      points: 4,
      duration: 1,
    }, () => {
      rateLimiter._getConnection()
        .then((res) => {
          expect(res).to.equal(321);
          done();
        });
    });
  });

  it('private _getConnection returns client for TypeORM', (done) => {
    class Pool {
      Pool() {}
      query() {}
    }

    const typeORMConnection = {
      driver: { master: new Pool()}
    }

    const rateLimiter = new RateLimiterPostgres({
      storeClient: typeORMConnection,
      storeType: 'typeorm',
      points: 4,
      duration: 1,
    }, () => {
      rateLimiter._getConnection()
        .then((conn) => {
          expect(conn).to.equal(typeORMConnection.driver.master);
          done();
        });
    });
  });

  it('Pool does not require specific connection releasing', (done) => {
    class Pool {
      Pool() {}
      query() {}
    }

    const client = new Pool();

    const rateLimiter = new RateLimiterPostgres({
      storeClient: client, points: 4, duration: 1,
    }, () => {
      expect(rateLimiter._releaseConnection()).to.equal(true);
      done();
    });
  });

  it('Sequelize release connection from manager', (done) => {
    class Sequelize {
      Sequelize() {}
      query() {}
    }

    const client = new Sequelize();
    client.connectionManager = {
      releaseConnection: () => 123,
    };

    const rateLimiter = new RateLimiterPostgres({
      storeClient: client, points: 4, duration: 1,
    }, () => {
      expect(rateLimiter._releaseConnection()).to.equal(123);
      done();
    });
  });

  it('Knex release connection from client', (done) => {
    class Knex {
      Knex() {}
      query() {}
    }

    const client = new Knex();
    client.client = {
      releaseConnection: () => 321,
    };

    const rateLimiter = new RateLimiterPostgres({
      storeClient: client,
      storeType: 'knex',
      points: 4,
      duration: 1,
    }, () => {
      expect(rateLimiter._releaseConnection()).to.equal(321);
      done();
    });
  });

  it('TypeORM does not require specific connection releasing', (done) => {
    class Pool {
      Pool() {}
      query() {}
    }

    const typeORMConnection = {
      driver: { master: new Pool()}
    }

    const rateLimiter = new RateLimiterPostgres({
      storeClient: typeORMConnection,
      storeType: 'typeorm',
      points: 4,
      duration: 1,
    }, () => {
      expect(rateLimiter._releaseConnection()).to.equal(true);
      done();
    });
  });

  it('does not expire key if duration set to 0', (done) => {
    const testKey = 'neverexpire';
    const rateLimiter = new RateLimiterPostgres({
      storeClient: pgClient,
      storeType: 'connection',
      points: 2,
      duration: 0,
    }, () => {
      pgClientStub.restore();
      const queryStub = sinon.stub(pgClient, 'query').resolves({
        rows: [{ points: 1, expire: null }],
      });
      rateLimiter.consume(testKey, 1)
        .then(() => {
          queryStub.restore();
          sinon.stub(pgClient, 'query').resolves({
            rows: [{ points: 2, expire: null }],
          });
          rateLimiter.consume(testKey, 1)
            .then(() => {
              rateLimiter.get(testKey)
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
  });
  it('block key forever, if secDuration is 0', (done) => {
    const testKey = 'neverexpire';
    const rateLimiter = new RateLimiterPostgres({
      storeClient: pgClient,
      storeType: 'connection',
      points: 2,
      duration: 1,
    }, () => {
      pgClientStub.restore();
      const queryStub = sinon.stub(pgClient, 'query').resolves({
        rows: [{ points: 3, expire: null }],
      });
      rateLimiter.block(testKey, 0)
        .then(() => {
          setTimeout(() => {
            rateLimiter.get(testKey)
              .then((res) => {
                expect(res.consumedPoints).to.equal(3);
                expect(res.msBeforeNext).to.equal(-1);
                queryStub.restore();
                done();
              });
          }, 1000);
        })
        .catch((err) => {
          done(err);
        });
    });
  });
});
