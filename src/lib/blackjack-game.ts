const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'] as const;
const MAX_HANDS = 4;
const SHOE_CUT_POINT = 78;

export type Card = {
	readonly rank: (typeof RANKS)[number];
	readonly suit: (typeof SUITS)[number];
};

export type BlackjackOutcome = 'win' | 'loss' | 'push' | 'blackjack';

export type BlackjackHand = {
	readonly cards: readonly Card[];
	readonly bet: number;
	readonly status: 'playing' | 'stood' | 'bust';
	readonly outcome: BlackjackOutcome | null;
	readonly fromSplit: boolean;
};

export type BlackjackStats = {
	readonly rounds: number;
	readonly wins: number;
	readonly losses: number;
	readonly pushes: number;
	readonly blackjacks: number;
	readonly net: number;
};

export type BlackjackGameState = {
	readonly phase: 'ready' | 'player' | 'settled';
	readonly dealer: readonly Card[];
	readonly hands: readonly BlackjackHand[];
	readonly activeHandIndex: number | null;
	readonly bankroll: number | null;
	readonly defaultBet: number;
	readonly stats: BlackjackStats;
	readonly shoe: readonly Card[];
	readonly shoeIndex: number;
};

export type BlackjackGameOptions = {
	chips?: boolean;
	initialChips?: number;
	defaultBet?: number;
	shoe?: readonly Card[];
	rng?: () => number;
};

export type BlackjackPlayerAction = 'hit' | 'stand' | 'double' | 'split';
export type BlackjackAction =
	| { type: 'deal'; bet?: number; shoe?: readonly Card[] }
	| { type: BlackjackPlayerAction };

export function createBlackjackShoe(rng: () => number = Math.random): Card[] {
	const cards: Card[] = [];
	for (let deck = 0; deck < 6; deck++) {
		for (const suit of SUITS) {
			for (const rank of RANKS) cards.push({ rank, suit });
		}
	}
	for (let i = cards.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		[cards[i], cards[j]] = [cards[j], cards[i]];
	}
	return cards;
}

export function scoreBlackjackHand(cards: readonly Card[]): {
	total: number;
	soft: boolean;
	bust: boolean;
} {
	let total = 0;
	let hasAce = false;
	for (const { rank } of cards) {
		if (rank === 'A') {
			hasAce = true;
			total += 1;
		} else {
			total += Number(rank) || 10;
		}
	}
	const soft = hasAce && total <= 11;
	if (soft) total += 10;
	return { total, soft, bust: total > 21 };
}

export function createBlackjackGame(options: BlackjackGameOptions = {}): BlackjackGameState {
	const { chips = false, initialChips = 100, defaultBet = 10, shoe, rng } = options;
	if (chips && (!Number.isSafeInteger(initialChips * 2) || initialChips < 0)) {
		throw new RangeError('Initial chips must be a nonnegative multiple of half a chip');
	}
	if (!Number.isSafeInteger(defaultBet) || defaultBet < 1) {
		throw new RangeError('The default bet must be a positive whole number of chips');
	}
	return {
		phase: 'ready',
		dealer: [],
		hands: [],
		activeHandIndex: null,
		bankroll: chips ? initialChips : null,
		defaultBet,
		stats: { rounds: 0, wins: 0, losses: 0, pushes: 0, blackjacks: 0, net: 0 },
		shoe: shoe ? copyShoe(shoe) : createBlackjackShoe(rng),
		shoeIndex: 0
	};
}

// Supply a fresh shoe on the next deal at the cut point. Injected test shoes may run shorter.
export function needsBlackjackShoe(state: BlackjackGameState): boolean {
	return state.shoe.length - state.shoeIndex < SHOE_CUT_POINT;
}

export function getBlackjackActions(state: BlackjackGameState): readonly BlackjackAction['type'][] {
	if (state.phase !== 'player') {
		return state.bankroll === null || state.bankroll >= 1 ? ['deal'] : [];
	}
	const hand = state.hands[state.activeHandIndex!];
	const actions: BlackjackPlayerAction[] = ['hit', 'stand'];
	if (hand.cards.length === 2 && (state.bankroll === null || state.bankroll >= hand.bet)) {
		actions.push('double');
		if (state.hands.length < MAX_HANDS && hand.cards[0].rank === hand.cards[1].rank) {
			actions.push('split');
		}
	}
	return actions;
}

export function blackjackReducer(
	state: BlackjackGameState,
	action: BlackjackAction
): BlackjackGameState {
	if (!getBlackjackActions(state).includes(action.type)) return state;
	if (action.type === 'deal') return deal(state, action.bet, action.shoe);

	const index = state.activeHandIndex!;
	const hand = state.hands[index];
	switch (action.type) {
		case 'hit': {
			const [card, next] = draw(state);
			const updated = withCard(hand, card);
			const result = replaceHand(next, index, updated);
			return updated.status === 'playing' ? result : advance(result, index + 1);
		}
		case 'stand':
			return advance(replaceHand(state, index, { ...hand, status: 'stood' }), index + 1);
		case 'double': {
			const [card, next] = draw(stake(state, hand.bet));
			const updated = withCard({ ...hand, bet: hand.bet * 2 }, card, true);
			return advance(replaceHand(next, index, updated), index + 1);
		}
		case 'split': {
			const [firstCard, secondCard] = hand.cards;
			const left = makeHand([firstCard], hand.bet, true);
			const right = makeHand([secondCard], hand.bet, true);
			const next = {
				...stake(state, hand.bet),
				hands: [...state.hands.slice(0, index), left, right, ...state.hands.slice(index + 1)]
			};
			if (firstCard.rank === 'A') {
				const [leftDraw, afterLeft] = draw(next);
				const [rightDraw, afterRight] = draw(afterLeft);
				const bothStood = replaceHand(
					replaceHand(afterRight, index, withCard(left, leftDraw, true)),
					index + 1,
					withCard(right, rightDraw, true)
				);
				return advance(bothStood, index + 2);
			}
			return advance(next, index);
		}
	}
}

function copyShoe(shoe: readonly Card[]): Card[] {
	return shoe.map((card) => ({ ...card }));
}

function deal(
	state: BlackjackGameState,
	requestedBet: number | undefined,
	shoe: readonly Card[] | undefined
): BlackjackGameState {
	const bet =
		state.bankroll === null
			? 0
			: (requestedBet ?? Math.min(state.defaultBet, Math.floor(state.bankroll)));
	if (state.bankroll !== null && (!Number.isSafeInteger(bet) || bet < 1 || bet > state.bankroll)) {
		return state;
	}
	const next = shoe ? { ...state, shoe: copyShoe(shoe), shoeIndex: 0 } : state;
	const [firstPlayer, afterFirstPlayer] = draw(next);
	const [upCard, afterUpCard] = draw(afterFirstPlayer);
	const [secondPlayer, afterSecondPlayer] = draw(afterUpCard);
	const [holeCard, afterHoleCard] = draw(afterSecondPlayer);
	const hand = makeHand([firstPlayer, secondPlayer], bet);
	const dealer = [upCard, holeCard];
	const round: BlackjackGameState = {
		...stake(afterHoleCard, bet),
		phase: 'player',
		activeHandIndex: 0,
		hands: [hand],
		dealer
	};
	if (isNatural(hand.cards) || isNatural(dealer)) {
		return settle(replaceHand(round, 0, { ...hand, status: 'stood' }));
	}
	return round;
}

function draw(state: BlackjackGameState): [Card, BlackjackGameState] {
	const card = state.shoe[state.shoeIndex];
	if (!card) throw new RangeError('The blackjack shoe ran out of cards');
	return [card, { ...state, shoeIndex: state.shoeIndex + 1 }];
}

function makeHand(cards: readonly Card[], bet: number, fromSplit = false): BlackjackHand {
	return { cards, bet, fromSplit, status: 'playing', outcome: null };
}

function withCard(hand: BlackjackHand, card: Card, mustStand = false): BlackjackHand {
	const cards = [...hand.cards, card];
	const { total, bust } = scoreBlackjackHand(cards);
	return {
		...hand,
		cards,
		status: bust ? 'bust' : mustStand || total === 21 ? 'stood' : 'playing'
	};
}

function replaceHand(
	state: BlackjackGameState,
	index: number,
	hand: BlackjackHand
): BlackjackGameState {
	return { ...state, hands: state.hands.map((current, i) => (i === index ? hand : current)) };
}

function stake(state: BlackjackGameState, bet: number): BlackjackGameState {
	return state.bankroll === null ? state : { ...state, bankroll: state.bankroll - bet };
}

function advance(state: BlackjackGameState, nextIndex: number): BlackjackGameState {
	let next = state;
	for (let index = nextIndex; index < next.hands.length; index++) {
		let hand = next.hands[index];
		if (hand.cards.length === 1) {
			const [card, afterDraw] = draw(next);
			hand = withCard(hand, card);
			next = replaceHand(afterDraw, index, hand);
		}
		if (hand.status === 'playing') return { ...next, activeHandIndex: index };
	}
	return settle(next);
}

function isNatural(cards: readonly Card[]): boolean {
	return cards.length === 2 && scoreBlackjackHand(cards).total === 21;
}

function settle(state: BlackjackGameState): BlackjackGameState {
	let next = state;
	const dealer = [...state.dealer];
	const dealerNatural = isNatural(dealer);
	const playerNatural = !state.hands[0].fromSplit && isNatural(state.hands[0].cards);
	if (!dealerNatural && !playerNatural && state.hands.some(({ status }) => status !== 'bust')) {
		while (scoreBlackjackHand(dealer).total < 17) {
			const [card, afterDraw] = draw(next);
			dealer.push(card);
			next = afterDraw;
		}
	}
	const dealerScore = scoreBlackjackHand(dealer);
	const stats = { ...state.stats, rounds: state.stats.rounds + 1 };
	let returned = 0;
	let wagered = 0;
	const hands = state.hands.map((hand): BlackjackHand => {
		const playerScore = scoreBlackjackHand(hand.cards);
		let outcome: BlackjackOutcome;
		if (dealerNatural) outcome = playerNatural ? 'push' : 'loss';
		else if (playerNatural) outcome = 'blackjack';
		else if (playerScore.bust) outcome = 'loss';
		else if (dealerScore.bust || playerScore.total > dealerScore.total) outcome = 'win';
		else if (playerScore.total === dealerScore.total) outcome = 'push';
		else outcome = 'loss';

		wagered += hand.bet;
		switch (outcome) {
			case 'loss':
				stats.losses++;
				break;
			case 'push':
				stats.pushes++;
				returned += hand.bet;
				break;
			case 'blackjack':
				stats.wins++;
				stats.blackjacks++;
				returned += hand.bet * 2.5;
				break;
			case 'win':
				stats.wins++;
				returned += hand.bet * 2;
				break;
		}
		return { ...hand, outcome };
	});
	stats.net += returned - wagered;
	return {
		...next,
		phase: 'settled',
		activeHandIndex: null,
		dealer,
		hands,
		stats,
		bankroll: state.bankroll === null ? null : state.bankroll + returned
	};
}
