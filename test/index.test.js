const { describe, it } = require('mocha');
const { expect } = require('chai');
const rateLimiterFlexible = require('../index');
const RateLimiterAbstract = require('../lib/RateLimiterAbstract');
const RateLimiterInsuredAbstract = require('../lib/RateLimiterInsuredAbstract');
const RateLimiterStoreAbstract = require('../lib/RateLimiterStoreAbstract');

describe('index', () => {
  it('exports the abstract classes declared in types.d.ts', () => {
    expect(rateLimiterFlexible.RateLimiterAbstract).to.equal(RateLimiterAbstract);
    expect(rateLimiterFlexible.RateLimiterInsuredAbstract).to.equal(RateLimiterInsuredAbstract);
    expect(rateLimiterFlexible.RateLimiterStoreAbstract).to.equal(RateLimiterStoreAbstract);
  });

  it('a limiter can extend RateLimiterStoreAbstract imported from the package root', () => {
    class RateLimiterCustomStore extends rateLimiterFlexible.RateLimiterStoreAbstract {}

    const rateLimiter = new RateLimiterCustomStore({ points: 2, duration: 1 });
    expect(rateLimiter).to.be.instanceOf(RateLimiterInsuredAbstract);
    expect(rateLimiter.points).to.equal(2);
  });
});
