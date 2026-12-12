import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COUNTRIES,
  REGIONS,
  getDefaultRegionNameForCountry,
  getRegionsForCountry,
  matchRegionOptionName,
} from './countries.ts';

test('getRegionsForCountry returns only regions belonging to the requested country', () => {
  const thRegions = getRegionsForCountry('Thailand');
  assert.ok(thRegions.length >= 4);
  assert.ok(thRegions.every((r) => r.countryName === 'Thailand'));
  assert.ok(thRegions.some((r) => r.id === 'TH-BKK'));

  const jpByCode = getRegionsForCountry('JP');
  assert.ok(jpByCode.every((r) => r.countryName === 'Japan'));

  for (const country of COUNTRIES) {
    const list = getRegionsForCountry(country.name);
    assert.ok(list.length > 0, `Expected at least one region for ${country.name}`);
  }
});

test('getDefaultRegionNameForCountry prefers specific hub regions over All catch-all', () => {
  assert.equal(getDefaultRegionNameForCountry('Myanmar'), 'Yangon Region');
  assert.equal(
    getDefaultRegionNameForCountry('Thailand'),
    'Bangkok Metropolitan (Pratunam & Silom)'
  );
  assert.equal(
    getDefaultRegionNameForCountry('Singapore'),
    'Central Singapore (Peninsula Plaza)'
  );
});

test('matchRegionOptionName normalizes partial or legacy region strings to canonical option names', () => {
  assert.equal(
    matchRegionOptionName('Thailand', 'Bangkok Metropolitan'),
    'Bangkok Metropolitan (Pratunam & Silom)'
  );
  assert.equal(matchRegionOptionName('Myanmar', 'Yangon'), 'Yangon Region');
  assert.equal(matchRegionOptionName('Myanmar', 'Shan State'), 'Shan State (Taunggyi & Inle)');
  assert.equal(matchRegionOptionName('Japan', 'Fukuoka Custom District'), 'Fukuoka Custom District');
  assert.equal(matchRegionOptionName('Thailand', ''), '');
  assert.ok(REGIONS.length > 0);
});

test('UAE and Vietnam include famous cities/regions and canonical defaults', () => {
  const uaeRegions = getRegionsForCountry('UAE');
  assert.ok(uaeRegions.some((r) => r.id === 'AE-DXB' && r.name.includes('Dubai')));
  assert.ok(uaeRegions.some((r) => r.id === 'AE-AUH' && r.name.includes('Abu Dhabi')));
  assert.ok(uaeRegions.some((r) => r.id === 'AE-SHJ' && r.name.includes('Sharjah')));
  assert.equal(getDefaultRegionNameForCountry('UAE'), 'Dubai (Deira, Al Rigga & Satwa)');
  assert.equal(matchRegionOptionName('UAE', 'Dubai'), 'Dubai (Deira, Al Rigga & Satwa)');

  const vnRegions = getRegionsForCountry('Vietnam');
  assert.ok(vnRegions.some((r) => r.id === 'VN-SGN' && r.name.includes('Ho Chi Minh City')));
  assert.ok(vnRegions.some((r) => r.id === 'VN-HAN' && r.name.includes('Hanoi')));
  assert.ok(vnRegions.some((r) => r.id === 'VN-DAD' && r.name.includes('Da Nang')));
  assert.equal(
    getDefaultRegionNameForCountry('Vietnam'),
    'Ho Chi Minh City (District 1, District 7 & Thao Dien)'
  );
  assert.equal(matchRegionOptionName('Vietnam', 'Hanoi'), 'Hanoi (Old Quarter, Tay Ho & Ba Dinh)');
});

