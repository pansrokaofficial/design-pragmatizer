'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { matchColor, matchNumber, matchText, lineHeightPx, TOLERANCE } = require('../src/lib/match.js');

const colors = [
  { name: 'color/text/secondary', id: 'V:1', hex: '#3B3B3B', source: 'variable:Semantic' },
  { name: 'color/brand', id: 'V:2', hex: '#FF0000', source: 'variable:Semantic' },
  { name: 'color/scrim', id: 'V:3', hex: '#00000080', source: 'variable:Semantic' },
];

test('tolerances match the spec', () => {
  assert.deepEqual(TOLERANCE, { colorDeltaE: 3, exactDeltaE: 0.5, number: 2, textSize: 1 });
});

test('matchColor exact, snap and ask', () => {
  assert.equal(matchColor('#3B3B3B', colors).verdict, 'exact');
  const snap = matchColor('#3E3E3E', colors);
  assert.equal(snap.verdict, 'snap');
  assert.equal(snap.best.name, 'color/text/secondary');
  assert.equal(matchColor('#00FF00', colors).verdict, 'ask');
});

test('matchColor never snaps across different alpha', () => {
  assert.equal(matchColor('#000000', colors.slice(2)).verdict, 'ask');
  assert.equal(matchColor('#00000080', colors.slice(2)).verdict, 'exact');
});

test('matchNumber', () => {
  const sp = [{ name: 'space/4', id: 'S4', value: 16 }, { name: 'space/3', id: 'S3', value: 12 }];
  assert.equal(matchNumber(16, sp).verdict, 'exact');
  const s = matchNumber(14, sp);
  assert.equal(s.verdict, 'snap');
  assert.equal(matchNumber(20, sp).verdict, 'ask');
  assert.equal(matchNumber(8, []).verdict, 'ask');
});

test('matchNumber snaps only onto the observed scale', () => {
  const sp = [{ name: 'space/4', id: 'S4', value: 16 }, { name: 'space/3', id: 'S3', value: 12 }];
  assert.equal(matchNumber(14, sp, [16, 24]).verdict, 'snap');
  const off = matchNumber(14, sp, [12, 24]);
  assert.equal(off.verdict, 'ask');
  assert.equal(off.reason, 'not on observed scale');
  assert.equal(off.best.name, 'space/4');
  assert.equal(matchNumber(14, sp, []).verdict, 'snap');
  assert.equal(matchNumber(16, sp, [8]).verdict, 'exact');
});

test('lineHeightPx', () => {
  assert.equal(lineHeightPx('20px', 16), 20);
  assert.equal(lineHeightPx('150%', 16), 24);
  assert.equal(lineHeightPx('20', 16), 20);
  assert.equal(lineHeightPx(20, 16), 20);
  assert.equal(lineHeightPx('AUTO', 16), null);
});

test('matchText', () => {
  const styles = [
    { name: 'Body/M', id: 'T1', family: 'Inter', style: 'Regular', size: 16, lineHeight: '24px' },
    { name: 'Body/S', id: 'T2', family: 'Inter', style: 'Regular', size: 14, lineHeight: '20px' },
    { name: 'Label/M', id: 'T3', family: 'Inter', style: 'Semi Bold', size: 16, lineHeight: '24px' },
  ];
  assert.equal(matchText({ family: 'Inter', style: 'Regular', size: 16, lineHeight: '24px' }, styles).verdict, 'exact');
  const s = matchText({ family: 'Inter', style: 'Regular', size: 15 }, styles);
  assert.equal(s.verdict, 'snap');
  assert.equal(matchText({ family: 'Inter', style: 'Bold', size: 16 }, styles).verdict, 'ask');
  assert.equal(matchText({ family: 'Inter', style: 'Regular', size: 20 }, styles).verdict, 'ask');
});
