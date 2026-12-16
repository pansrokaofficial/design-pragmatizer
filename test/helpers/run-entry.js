'use strict';
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

async function runBuilt(relPath, figma, params) {
  const code = readFileSync(join(__dirname, '..', '..', relPath), 'utf8');
  if (!code.includes('__PARAMS__')) throw new Error(`${relPath} has no __PARAMS__ placeholder`);
  const fn = new AsyncFunction('figma', code.replace('__PARAMS__', JSON.stringify(params || {})));
  return fn(figma);
}
module.exports = { runBuilt };
