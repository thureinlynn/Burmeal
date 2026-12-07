import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatShopRegionSummary } from './shopRegionSummary';

describe('formatShopRegionSummary', () => {
  it('formats zero shops in a region clearly', () => {
    const res = formatShopRegionSummary(0, 0, 'Yangon Region');
    assert.equal(res.countLabel, '0 shops');
    assert.equal(res.regionName, 'Yangon Region');
    assert.equal(
      res.fullText,
      '0 shops in Yangon Region yet — explore nearby regions or register your kitchen.'
    );
  });

  it('uses singular noun when exactly one shop exists in the region', () => {
    const res = formatShopRegionSummary(1, 1, 'Indianapolis');
    assert.equal(res.countLabel, '1 shop');
    assert.equal(
      res.fullText,
      '1 shop in Indianapolis — explore approved culinary artisans, read shop stories, and follow your favorites.'
    );
  });

  it('uses plural noun for multiple shops in the region', () => {
    const res = formatShopRegionSummary(18, 18, 'All United States');
    assert.equal(res.countLabel, '18 shops');
    assert.equal(
      res.fullText,
      '18 shops in All United States — explore approved culinary artisans, read shop stories, and follow your favorites.'
    );
  });

  it('shows matching count out of total regional shops when a search query is active', () => {
    const res = formatShopRegionSummary(18, 3, 'All United States', '  mohinga ');
    assert.equal(res.countLabel, '3 of 18 shops');
    assert.equal(
      res.fullText,
      'Showing 3 of 18 shops in All United States matching "mohinga".'
    );
  });
});
