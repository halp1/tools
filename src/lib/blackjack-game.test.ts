import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	blackjackReducer,
	createBlackjackGame,
	createBlackjackShoe,
	getBlackjackActions,
	needsBlackjackShoe,
	scoreBlackjackHand,
	type BlackjackGameOptions,
	type Card
} from './blackjack-game.ts';

const cards = (...ranks: Card['rank'][]): Card[] => ranks.map((rank) => ({ rank, suit: 'spades' }));
const deal = (ranks: Card['rank'][], options: BlackjackGameOptions = {}) =>
	blackjackReducer(createBlackjackGame({ ...options, shoe: cards(...ranks) }), { type: 'deal' });

test('scores multiple aces at 1 or 11 as needed', () => {
	assert.deepEqual(scoreBlackjackHand(cards('A', 'A', '9')), {
		total: 21,
		soft: true,
		bust: false
	});
	assert.deepEqual(scoreBlackjackHand(cards('A', 'A', '9', 'K')), {
		total: 21,
		soft: false,
		bust: false
	});
	assert.deepEqual(scoreBlackjackHand(cards('A', 'A', '9', 'K', '2')), {
		total: 23,
		soft: false,
		bust: true
	});
});

test('builds a repeatable six-deck shoe and refills only between rounds', () => {
	const shoe = createBlackjackShoe(() => 0.42);
	assert.deepEqual(
		shoe,
		createBlackjackShoe(() => 0.42)
	);
	const counts = new Map<string, number>();
	for (const { rank, suit } of shoe) {
		const key = `${rank}:${suit}`;
		counts.set(key, (counts.get(key) ?? 0) + 1);
	}
	assert.equal(counts.size, 52);
	assert.ok([...counts.values()].every((count) => count === 6));

	const first = deal(['9', 'K', '10', '8', 'A', 'A', 'K', 'K']);
	const settled = blackjackReducer(first, { type: 'stand' });
	assert.equal(needsBlackjackShoe(settled), true);
	assert.equal(blackjackReducer(first, { type: 'deal', shoe }), first);
	const continued = blackjackReducer(settled, { type: 'deal' });
	assert.equal(continued.hands[0].outcome, 'push');
	assert.equal(continued.stats.rounds, 2);
	const replaced = blackjackReducer(settled, { type: 'deal', shoe });
	assert.equal(needsBlackjackShoe(replaced), false);
	assert.deepEqual(replaced.dealer.slice(0, 2), [shoe[1], shoe[3]]);
});

test('settles initial naturals immediately and pays 3:2 exactly, including odd wagers', () => {
	for (const [ranks, outcome, bankroll, wins, losses, pushes, blackjacks] of [
		[['A', '6', 'K', '8'], 'blackjack', 5.5, 1, 0, 0, 1],
		[['A', 'K', 'Q', 'A'], 'push', 4, 0, 0, 1, 0],
		[['8', 'A', '8', 'J'], 'loss', 3, 0, 1, 0, 0]
	] as const) {
		const state = deal([...ranks], { chips: true, initialChips: 4, defaultBet: 1 });
		assert.equal(state.phase, 'settled');
		assert.equal(state.activeHandIndex, null);
		assert.equal(state.hands[0].outcome, outcome);
		assert.equal(state.bankroll, bankroll);
		assert.deepEqual(state.stats, {
			rounds: 1,
			wins,
			losses,
			pushes,
			blackjacks,
			net: bankroll - 4
		});
		assert.equal(blackjackReducer(state, { type: 'hit' }), state);
	}
});

test('dealer stands on soft 17 but hits soft 16, including a hard 17 push', () => {
	const soft17 = deal(['K', 'A', '8', '6']);
	const won = blackjackReducer(soft17, { type: 'stand' });
	assert.equal(won.hands[0].outcome, 'win');
	assert.deepEqual(won.dealer, cards('A', '6'));
	assert.equal(won.bankroll, null);
	assert.equal(won.stats.net, 0);

	const soft16 = deal(['K', 'A', '7', '5', 'K', 'A']);
	const tied = blackjackReducer(soft16, { type: 'stand' });
	assert.equal(tied.hands[0].outcome, 'push');
	assert.deepEqual(tied.dealer, cards('A', '5', 'K', 'A'));
});

test('hit stops at 21 or bust, and a third card removes doubling eligibility', () => {
	const original = deal(['6', 'K', '5', '6', '2', '8', '2']);
	const hit = blackjackReducer(original, { type: 'hit' });
	assert.deepEqual(getBlackjackActions(hit), ['hit', 'stand']);
	assert.equal(blackjackReducer(hit, { type: 'double' }), hit);
	assert.deepEqual(original.hands[0].cards, cards('6', '5'));
	assert.equal(original.phase, 'player');
	const won = blackjackReducer(hit, { type: 'hit' });
	assert.equal(won.phase, 'settled');
	assert.equal(won.hands[0].status, 'stood');
	assert.equal(won.hands[0].outcome, 'win');
	assert.deepEqual(won.dealer, cards('K', '6', '2'));

	const bust = blackjackReducer(deal(['K', '6', '5', '9', '8']), { type: 'hit' });
	assert.equal(bust.phase, 'settled');
	assert.equal(bust.hands[0].status, 'bust');
	assert.equal(bust.hands[0].outcome, 'loss');
	assert.deepEqual(bust.dealer, cards('6', '9'));
});

test('resplits rank pairs up to four hands, plays them in turn and doubles after splitting', () => {
	const initial = deal(['8', '10', '8', '6', '8', '8', '8', '2', 'K', '10', '3', '3'], {
		chips: true,
		initialChips: 60
	});
	const split = blackjackReducer(initial, { type: 'split' });
	const resplit = blackjackReducer(split, { type: 'split' });
	const four = blackjackReducer(resplit, { type: 'split' });
	assert.equal(four.hands.length, 4);
	assert.equal(four.activeHandIndex, 0);
	assert.equal(four.bankroll, 20);
	assert.deepEqual(four.hands[0].cards, cards('8', '8'));
	assert.deepEqual(getBlackjackActions(four), ['hit', 'stand', 'double']);
	assert.equal(blackjackReducer(four, { type: 'split' }), four);

	const second = blackjackReducer(four, { type: 'stand' });
	assert.equal(second.activeHandIndex, 1);
	assert.deepEqual(second.hands[1].cards, cards('8', '2'));
	const doubled = blackjackReducer(second, { type: 'double' });
	assert.equal(doubled.activeHandIndex, 2);
	assert.equal(doubled.bankroll, 10);
	assert.equal(doubled.hands[1].bet, 20);
	assert.deepEqual(doubled.hands[1].cards, cards('8', '2', 'K'));
	assert.deepEqual(doubled.hands[2].cards, cards('8', '10'));
	const thirdStood = blackjackReducer(doubled, { type: 'stand' });
	assert.equal(thirdStood.activeHandIndex, 3);
	const final = blackjackReducer(thirdStood, { type: 'stand' });
	assert.deepEqual(
		final.hands.map(({ outcome }) => outcome),
		['loss', 'win', 'loss', 'loss']
	);
	assert.equal(final.bankroll, 50);
	assert.deepEqual(final.stats, {
		rounds: 1,
		wins: 1,
		losses: 3,
		pushes: 0,
		blackjacks: 0,
		net: -10
	});
	assert.deepEqual(initial.hands[0].cards, cards('8', '8'));
	assert.equal(initial.bankroll, 50);
});

test('split aces take exactly one card even when another ace appears, and split 21 is a normal win', () => {
	const initial = deal(['A', '10', 'A', '7', 'A', 'K'], { chips: true, initialChips: 30 });
	const final = blackjackReducer(initial, { type: 'split' });
	assert.equal(final.phase, 'settled');
	assert.equal(final.activeHandIndex, null);
	assert.deepEqual(
		final.hands.map(({ cards }) => cards.length),
		[2, 2]
	);
	assert.deepEqual(
		final.hands.map(({ outcome }) => outcome),
		['loss', 'win']
	);
	assert.deepEqual(getBlackjackActions(final), ['deal']);
	assert.equal(final.bankroll, 30);
	assert.equal(final.stats.blackjacks, 0);
});

test('split requires matching ranks and chip mode rejects invalid bets or extra stakes', () => {
	const initial = createBlackjackGame({
		chips: true,
		initialChips: 5.5,
		shoe: cards('Q', 'K', 'Q', '8')
	});
	for (const bet of [0, -1, 1.5, 6, NaN, Infinity]) {
		assert.equal(blackjackReducer(initial, { type: 'deal', bet }), initial);
	}
	const playing = blackjackReducer(initial, { type: 'deal', bet: 5 });
	assert.deepEqual(getBlackjackActions(playing), ['hit', 'stand']);
	assert.equal(blackjackReducer(playing, { type: 'split' }), playing);
	assert.equal(blackjackReducer(playing, { type: 'double' }), playing);
	const won = blackjackReducer(playing, { type: 'stand' });
	assert.equal(won.bankroll, 10.5);

	const unmatched = deal(['10', 'K', 'J', '8']);
	assert.deepEqual(getBlackjackActions(unmatched), ['hit', 'stand', 'double']);
	const broke = blackjackReducer(deal(['8', 'K', '8', '9'], { chips: true, initialChips: 5.5 }), {
		type: 'stand'
	});
	assert.equal(broke.bankroll, 0.5);
	assert.deepEqual(getBlackjackActions(broke), []);
	assert.equal(blackjackReducer(broke, { type: 'deal' }), broke);
});
