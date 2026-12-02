// Map vote: three options, the most-voted map wins, ties and no-votes stay inside the options.
import assert from 'node:assert/strict';
import { voteOptions, voteWinner } from '../server/matchmaker.js';
import { STAGES } from '../shared/stages.js';

const opts = voteOptions();
assert.equal(opts.length, 3, 'three maps to vote on');
assert.equal(new Set(opts).size, 3, 'no duplicates');
for (const id of opts) assert.ok(STAGES.some(s => s.id === id), `${id} is a real stage`);
const [a, b, c] = [{}, {}, {}];
const votes = new Map([[a, opts[1]], [b, opts[1]], [c, opts[2]]]);
assert.equal(voteWinner(opts, votes, [a, b, c]), opts[1], 'most votes wins');
assert.equal(voteWinner(opts, votes, [c]), opts[2], 'only the players in this match count');
for (let i = 0; i < 20; i++) assert.ok(opts.includes(voteWinner(opts, new Map(), [a])), 'no votes: one of the options');
console.log('Map vote\n  ✓ three options, most votes wins, only this match counts');
