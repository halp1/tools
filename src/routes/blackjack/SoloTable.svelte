<script lang="ts">
	import { tick } from 'svelte';
	import { Club, Diamond, Heart, Spade } from '@lucide/svelte';
	import {
		blackjackReducer,
		createBlackjackGame,
		createBlackjackShoe,
		getBlackjackActions,
		needsBlackjackShoe,
		scoreBlackjackHand,
		type Card
	} from '$lib/blackjack-game';

	const suits = { clubs: Club, diamonds: Diamond, hearts: Heart, spades: Spade };
	const outcomes = { blackjack: 'Blackjack', win: 'Win', loss: 'Loss', push: 'Push' };
	const actions = [
		['hit', 'Hit'],
		['stand', 'Stand'],
		['double', 'Double'],
		['split', 'Split']
	] as const;

	let chips = $state(false);
	let practice = $state.raw(createBlackjackGame({ shoe: [] }));
	let chipGame = $state.raw(createBlackjackGame({ chips: true, shoe: [] }));
	let bet = $state(10);
	let dealButton = $state<HTMLButtonElement>();
	let hitButton = $state<HTMLButtonElement>();
	let restartButton = $state<HTMLButtonElement>();

	const game = $derived(chips ? chipGame : practice);
	const playing = $derived(game.phase === 'player');
	const allowed = $derived(getBlackjackActions(game));
	const dealerCards = $derived(playing ? game.dealer.slice(0, 1) : game.dealer);
	const maxBet = $derived(Math.floor(game.bankroll ?? 0));
	const betOptions = $derived(
		[...new Set([1, 5, 10, 25, 50, 100, maxBet])].filter((value) => value > 0 && value <= maxBet)
	);
	const selectedBet = $derived(betOptions.includes(bet) ? bet : Math.min(10, maxBet));
	const roundStatus = $derived.by(() => {
		if (playing) {
			const hand = game.hands[game.activeHandIndex ?? 0];
			return `${game.hands.length > 1 ? `Hand ${(game.activeHandIndex ?? 0) + 1}: ` : 'Your hand: '}${handTotal(hand.cards)}. Choose a move.`;
		}
		if (game.phase === 'ready') return 'Deal to start.';
		const results = game.hands.map((hand) => (hand.outcome ? outcomes[hand.outcome] : ''));
		return results.length === 1
			? `${results[0]}.`
			: results.map((result, i) => `Hand ${i + 1}: ${result}.`).join(' ');
	});

	function handTotal(cards: readonly Card[]) {
		const { total, soft, bust } = scoreBlackjackHand(cards);
		return `${soft ? 'Soft ' : ''}${total}${bust ? ' (bust)' : ''}`;
	}

	async function play(type: (typeof actions)[number][0] | 'deal') {
		const next = blackjackReducer(
			game,
			type === 'deal'
				? {
						type,
						bet: selectedBet,
						shoe: needsBlackjackShoe(game) ? createBlackjackShoe() : undefined
					}
				: { type }
		);
		if (chips) chipGame = next;
		else practice = next;
		await tick();
		if (next.phase === 'player' && (type === 'deal' || document.activeElement === document.body))
			hitButton?.focus({ preventScroll: true });
		if (next.phase === 'settled') (restartButton ?? dealButton)?.focus({ preventScroll: true });
	}

	async function resetChips() {
		chipGame = createBlackjackGame({ chips: true, shoe: [] });
		bet = 10;
		await tick();
		dealButton?.focus({ preventScroll: true });
	}
</script>

{#snippet cardFace(card: Card)}
	{@const Suit = suits[card.suit]}
	<li class="playing-card" class:red={card.suit === 'hearts' || card.suit === 'diamonds'}>
		<span class="sr-only">{card.rank} of {card.suit}</span>
		<span aria-hidden="true">{card.rank}</span>
		<Suit class="card-suit" size={22} fill="currentColor" aria-hidden="true" />
	</li>
{/snippet}

<section aria-label="Solo blackjack">
	<div class="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
		<label
			class="flex min-h-11 cursor-pointer items-center gap-2 text-sm has-disabled:cursor-default"
		>
			<input
				type="checkbox"
				bind:checked={chips}
				disabled={playing}
				class="cursor-inherit size-5 rounded-none border-text/55 bg-input-bg text-accent focus:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-55"
			/>
			Virtual chips
		</label>
		{#if game.bankroll !== null}
			<p class="text-sm">
				<span class="text-text/75">Balance</span> <span class="text-accent">{game.bankroll}</span>
			</p>
		{/if}
	</div>

	<div
		class="relative border border-border bg-surface before:pointer-events-none before:absolute before:-top-px before:-right-px before:size-6 before:border-t-2 before:border-r-2 before:border-accent"
	>
		<div class="hand">
			<div class="hand-heading">
				<h2>Dealer</h2>
				{#if dealerCards.length}<span>{handTotal(dealerCards)}{playing ? ' showing' : ''}</span
					>{/if}
			</div>
			<ul class="cards" aria-label="Dealer cards">
				{#each dealerCards as card, i (i)}{@render cardFace(card)}{/each}
				{#if playing}
					<li class="playing-card card-back">
						<span class="sr-only">Face-down card</span><Spade size={24} aria-hidden="true" />
					</li>
				{:else if !dealerCards.length}
					<li class="playing-card placeholder" aria-hidden="true"></li>
					<li class="playing-card placeholder" aria-hidden="true"></li>
				{/if}
			</ul>
		</div>

		{#each game.hands as hand, i (i)}
			<div class="hand" class:active={i === game.activeHandIndex}>
				<div class="hand-heading">
					<h2>{game.hands.length === 1 ? 'You' : `Hand ${i + 1}`}</h2>
					{#if hand.cards.length > 1}<span>{handTotal(hand.cards)}</span>{/if}
					{#if hand.bet > 0}<span>{hand.bet} chips</span>{/if}
					{#if hand.outcome}<span class="result">{outcomes[hand.outcome]}</span>{/if}
				</div>
				<ul
					class="cards"
					aria-label={game.hands.length === 1 ? 'Your cards' : `Hand ${i + 1} cards`}
				>
					{#each hand.cards as card, j (j)}{@render cardFace(card)}{/each}
				</ul>
			</div>
		{:else}
			<div class="hand">
				<div class="hand-heading"><h2>You</h2></div>
				<ul class="cards" aria-label="Your cards">
					<li class="playing-card placeholder" aria-hidden="true"></li>
					<li class="playing-card placeholder" aria-hidden="true"></li>
				</ul>
			</div>
		{/each}
	</div>

	<p class="mt-3 mb-3 min-h-6 text-sm text-text/90" role="status">
		{chips && maxBet < 1 && !playing ? `${roundStatus} Not enough chips to deal.` : roundStatus}
	</p>

	{#if playing}
		<div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
			{#each actions as [action, label] (action)}
				{#if action === 'hit'}
					<button
						bind:this={hitButton}
						type="button"
						class="control primary"
						onclick={() => play(action)}>{label}</button
					>
				{:else}
					<button
						type="button"
						class="control"
						disabled={!allowed.includes(action)}
						onclick={() => play(action)}>{label}</button
					>
				{/if}
			{/each}
		</div>
	{:else if chips && maxBet < 1}
		<button
			bind:this={restartButton}
			type="button"
			class="control primary w-full"
			onclick={resetChips}>Start a new chip session</button
		>
	{:else}
		<div class={['grid grid-cols-1 gap-2', chips && 'sm:grid-cols-[1fr_2fr]']}>
			{#if chips}
				<label
					class="flex min-h-11 items-center justify-between gap-3 border border-border bg-surface px-3 text-sm"
				>
					Bet
					<select
						value={selectedBet}
						onchange={(event) => (bet = Number(event.currentTarget.value))}
						class="min-h-11 grow cursor-pointer border-0 bg-input-bg text-base text-text focus:ring-accent"
					>
						{#each betOptions as value (value)}<option {value}>{value} chips</option>{/each}
					</select>
				</label>
			{/if}
			<button
				bind:this={dealButton}
				type="button"
				class="control primary"
				onclick={() => play('deal')}>{game.phase === 'settled' ? 'Deal again' : 'Deal'}</button
			>
		</div>
	{/if}

	<dl class="mt-5 grid grid-cols-3 border-y border-border text-center text-sm">
		{#each Object.entries( { Wins: game.stats.wins, Losses: game.stats.losses, Pushes: game.stats.pushes } ) as [label, count] (label)}
			<div class="py-3 not-last:border-r not-last:border-border">
				<dt class="text-text/65">{label}</dt>
				<dd class="mt-1 tabular-nums">{count}</dd>
			</div>
		{/each}
	</dl>
</section>

<style>
	.hand {
		padding: 0.875rem clamp(0.875rem, 3vw, 1.5rem) 1rem;
	}

	.hand + .hand {
		border-top: 1px solid var(--border);
	}

	.hand.active {
		background: color-mix(in srgb, var(--accent) 6%, var(--surface));
	}

	.hand-heading {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.25rem 0.875rem;
		margin-bottom: 0.625rem;
		font-size: 0.875rem;
		color: color-mix(in srgb, var(--text) 78%, transparent);
	}

	.hand-heading h2 {
		color: var(--text);
		font-size: 0.8125rem;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}

	.active h2,
	.result {
		color: var(--accent);
	}

	.cards {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
	}

	.playing-card {
		display: grid;
		width: clamp(2.75rem, 10vw, 3.5rem);
		aspect-ratio: 3 / 4;
		padding: 0.25rem 0.375rem;
		background: var(--text);
		color: var(--bg);
		font-size: 1rem;
		font-weight: 500;
		line-height: 1.1;
	}

	.playing-card :global(.card-suit) {
		justify-self: end;
		align-self: end;
	}

	.playing-card.red {
		color: #992c40;
	}

	.card-back {
		place-items: center;
		border: 1px solid var(--accent);
		background: #273322;
		color: var(--accent);
	}

	.placeholder {
		border: 1px dashed #555;
		background: transparent;
	}

	.control {
		min-height: 2.75rem;
		padding: 0.5rem;
		border: 1px solid var(--border);
		background: var(--surface);
		cursor: pointer;
		font-size: 0.875rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.control.primary {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--bg);
	}

	.control:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.control:hover:enabled {
		border-color: var(--accent);
	}

	.control.primary:hover:enabled {
		background: color-mix(in srgb, var(--accent) 82%, var(--text));
	}

	.control:disabled {
		color: color-mix(in srgb, var(--text) 42%, var(--surface));
		cursor: not-allowed;
	}
</style>
