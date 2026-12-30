import test from 'node:test';
import assert from 'node:assert/strict';
import { page, stamped } from '../scripts/stamp.mjs';

test('index.html carries the stamp of every file, else run: npm run stamp', () => { assert.equal(page(), stamped(page())); assert.equal(page().match(/\?v=/g).length, 4); });
