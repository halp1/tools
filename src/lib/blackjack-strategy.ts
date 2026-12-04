export const dealerUpcards = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'] as const;

export const strategyMoves = {
	H: 'Hit',
	S: 'Stand',
	D: 'Double if allowed, otherwise hit',
	Ds: 'Double if allowed, otherwise stand',
	P: 'Split'
} as const;

type Move = keyof typeof strategyMoves;
type StrategyRow = [
	label: string,
	...moves: [Move, Move, Move, Move, Move, Move, Move, Move, Move, Move]
];

export const strategy = {
	Hard: [
		['4-8', 'H', 'H', 'H', 'H', 'H', 'H', 'H', 'H', 'H', 'H'],
		['9', 'H', 'D', 'D', 'D', 'D', 'H', 'H', 'H', 'H', 'H'],
		['10', 'D', 'D', 'D', 'D', 'D', 'D', 'D', 'D', 'H', 'H'],
		['11', 'D', 'D', 'D', 'D', 'D', 'D', 'D', 'D', 'D', 'H'],
		['12', 'H', 'H', 'S', 'S', 'S', 'H', 'H', 'H', 'H', 'H'],
		['13-16', 'S', 'S', 'S', 'S', 'S', 'H', 'H', 'H', 'H', 'H'],
		['17-21', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S']
	],
	Soft: [
		['A,2', 'H', 'H', 'H', 'D', 'D', 'H', 'H', 'H', 'H', 'H'],
		['A,3', 'H', 'H', 'H', 'D', 'D', 'H', 'H', 'H', 'H', 'H'],
		['A,4', 'H', 'H', 'D', 'D', 'D', 'H', 'H', 'H', 'H', 'H'],
		['A,5', 'H', 'H', 'D', 'D', 'D', 'H', 'H', 'H', 'H', 'H'],
		['A,6', 'H', 'D', 'D', 'D', 'D', 'H', 'H', 'H', 'H', 'H'],
		['A,7', 'S', 'Ds', 'Ds', 'Ds', 'Ds', 'S', 'S', 'H', 'H', 'H'],
		['A,8', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S'],
		['A,9', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S'],
		['A,10', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S']
	],
	Pairs: [
		['2,2', 'P', 'P', 'P', 'P', 'P', 'P', 'H', 'H', 'H', 'H'],
		['3,3', 'P', 'P', 'P', 'P', 'P', 'P', 'H', 'H', 'H', 'H'],
		['4,4', 'H', 'H', 'H', 'P', 'P', 'H', 'H', 'H', 'H', 'H'],
		['5,5', 'D', 'D', 'D', 'D', 'D', 'D', 'D', 'D', 'H', 'H'],
		['6,6', 'P', 'P', 'P', 'P', 'P', 'H', 'H', 'H', 'H', 'H'],
		['7,7', 'P', 'P', 'P', 'P', 'P', 'P', 'H', 'H', 'H', 'H'],
		['8,8', 'P', 'P', 'P', 'P', 'P', 'P', 'P', 'P', 'P', 'P'],
		['9,9', 'P', 'P', 'P', 'P', 'P', 'S', 'P', 'P', 'S', 'S'],
		['10,10', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S'],
		['A,A', 'P', 'P', 'P', 'P', 'P', 'P', 'P', 'P', 'P', 'P']
	]
} satisfies Record<string, StrategyRow[]>;
