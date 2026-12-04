<script lang="ts">
	import { dealerUpcards, strategy, strategyMoves } from '$lib/blackjack-strategy';

	const handKinds = ['Hard', 'Soft', 'Pairs'] as const;
	let kind = $state<(typeof handKinds)[number]>('Hard');
	const descriptions = {
		Hard: 'No ace counts as 11. Use your hand total.',
		Soft: 'An ace counts as 11. For example, A,7 is soft 18.',
		Pairs: 'Use this chart when your first two cards can be split.'
	};
</script>

<section aria-label="Basic strategy">
	<div
		class="grid grid-cols-3 gap-px border border-border bg-border"
		role="group"
		aria-label="Hand type"
	>
		{#each handKinds as handKind (handKind)}
			<button
				type="button"
				aria-pressed={kind === handKind}
				onclick={() => (kind = handKind)}
				class="min-h-11 cursor-pointer bg-surface px-1 text-sm text-text hover:text-accent focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-accent aria-pressed:bg-accent aria-pressed:text-bg"
				>{handKind}</button
			>
		{/each}
	</div>
	<p class="mt-3 mb-4 text-sm text-text/75">{descriptions[kind]}</p>

	<table class="strategy-table">
		<caption class="sr-only">{kind} hand recommendations by dealer upcard</caption>
		<colgroup><col class="hand-column" /></colgroup>
		<colgroup span="10"></colgroup>
		<thead>
			<tr class="axis">
				<th rowspan="2" scope="col">You</th>
				<th colspan="10" scope="colgroup">Dealer upcard</th>
			</tr>
			<tr>
				{#each dealerUpcards as card (card)}
					<th scope="col">{card}</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each strategy[kind] as [hand, ...moves] (hand)}
				<tr>
					<th scope="row">{hand}</th>
					{#each moves as move, i (i)}
						<td data-move={move}>
							<span aria-hidden="true">{move}</span>
							<span class="sr-only">{strategyMoves[move]}</span>
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>

	<ul class="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-text/80" aria-label="Strategy key">
		{#each Object.entries(strategyMoves) as [move, label] (move)}
			<li class="flex items-baseline gap-2">
				<span class="key" data-move={move}>{move}</span>
				<span>{label}</span>
			</li>
		{/each}
	</ul>
	<p class="mt-5 border-t border-border pt-4 text-sm text-text/65">
		Six decks. Dealer stands on soft 17. Double after split allowed. No surrender.
	</p>
</section>

<style>
	.strategy-table {
		width: 100%;
		table-layout: fixed;
		border-collapse: collapse;
		font-size: clamp(0.75rem, 2.9vw, 0.9375rem);
		font-variant-numeric: tabular-nums;
		text-align: center;
	}

	.hand-column {
		width: 3rem;
	}

	@media (min-width: 40rem) {
		.hand-column {
			width: 4rem;
		}
	}

	th,
	td {
		border: 1px solid var(--border);
		height: 2.15rem;
		padding: 0.125rem 0;
		font-weight: 500;
	}

	@media (min-width: 40rem) {
		th,
		td {
			height: 2.5rem;
		}
	}

	th {
		background: var(--surface);
	}

	.axis th {
		color: var(--accent);
	}

	.axis {
		font-size: 0.75rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.key {
		display: inline-grid;
		min-width: 1.75rem;
		padding: 0.125rem 0.25rem;
		place-items: center;
	}

	[data-move='H'] {
		background: var(--surface);
		color: var(--text);
	}

	[data-move='S'] {
		background: #273322;
		color: #d4f3a1;
	}

	[data-move='D'],
	[data-move='Ds'] {
		background: #332819;
		color: #ffda8e;
	}

	[data-move='P'] {
		background: #262b40;
		color: #ced8ff;
	}
</style>
