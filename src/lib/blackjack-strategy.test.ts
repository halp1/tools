import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dealerUpcards, strategy } from './blackjack-strategy.ts';

// Six decks, S17, double on any two cards, DAS, no surrender, dealer checks for naturals.
// Independent rules from https://www.blackjackinfo.com/blackjack-school/lesson-01-basic-strategy/
const hardMove = (total: number, dealer: number) => {
	if (total >= 17) return 'S';
	if (total >= 13) return dealer <= 6 ? 'S' : 'H';
	if (total === 12) return dealer >= 4 && dealer <= 6 ? 'S' : 'H';
	if (total === 11 && dealer <= 10) return 'D';
	if (total === 10 && dealer <= 9) return 'D';
	if (total === 9 && dealer >= 3 && dealer <= 6) return 'D';
	return 'H';
};

const softMove = (total: number, dealer: number) => {
	if (total >= 19) return 'S';
	if (total === 18) {
		if (dealer >= 3 && dealer <= 6) return 'Ds';
		return dealer <= 8 ? 'S' : 'H';
	}
	const firstDouble = total === 17 ? 3 : total >= 15 ? 4 : 5;
	return dealer >= firstDouble && dealer <= 6 ? 'D' : 'H';
};

const pairMove = (rank: number, dealer: number) => {
	if (rank === 11 || rank === 8) return 'P';
	if (rank === 9 && dealer <= 9 && dealer !== 7) return 'P';
	if ((rank === 2 || rank === 3 || rank === 7) && dealer <= 7) return 'P';
	if (rank === 6 && dealer <= 6) return 'P';
	if (rank === 4 && (dealer === 5 || dealer === 6)) return 'P';
	return hardMove(rank * 2, dealer);
};

function handValues(kind: keyof typeof strategy, label: string): number[] {
	if (kind === 'Hard') {
		assert.match(label, /^\d+(-\d+)?$/);
		const [first, last = first] = label.split('-').map(Number);
		return Array.from({ length: last - first + 1 }, (_, i) => first + i);
	}

	const [first, second] = label.split(',');
	if (kind === 'Soft') {
		assert.equal(first, 'A');
		return [11 + Number(second)];
	}

	assert.equal(first, second);
	return [first === 'A' ? 11 : Number(first)];
}

test('every basic strategy cell matches the six-deck S17 rules with DAS and no surrender', () => {
	assert.deepEqual(dealerUpcards, ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A']);
	const checked = { Hard: new Set<number>(), Soft: new Set<number>(), Pairs: new Set<number>() };
	const mismatches: string[] = [];

	for (const kind of ['Hard', 'Soft', 'Pairs'] as const) {
		for (const [label, ...moves] of strategy[kind]) {
			const expectedMove = { Hard: hardMove, Soft: softMove, Pairs: pairMove }[kind];

			for (const hand of handValues(kind, label)) {
				assert.ok(!checked[kind].has(hand), `Duplicate ${kind} hand ${hand}`);
				checked[kind].add(hand);
				for (const [index, upcard] of dealerUpcards.entries()) {
					const expected = expectedMove(hand, upcard === 'A' ? 11 : Number(upcard));
					if (moves[index] !== expected) {
						mismatches.push(`${kind} ${hand} vs ${upcard}: ${moves[index]} instead of ${expected}`);
					}
				}
			}
		}
	}

	assert.deepEqual(checked.Hard, new Set(Array.from({ length: 18 }, (_, i) => i + 4)));
	assert.deepEqual(checked.Soft, new Set([13, 14, 15, 16, 17, 18, 19, 20, 21]));
	assert.deepEqual(checked.Pairs, new Set([2, 3, 4, 5, 6, 7, 8, 9, 10, 11]));
	assert.deepEqual(mismatches, []);
});
