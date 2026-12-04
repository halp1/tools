<script lang="ts">
	import PageHeader from '$lib/components/PageHeader.svelte';
	import SoloTable from './SoloTable.svelte';
	import StrategyChart from './StrategyChart.svelte';

	let mode = $state<'strategy' | 'solo'>('strategy');
</script>

<svelte:head>
	<title>Blackjack | HALP/TOOLS</title>
	<meta
		name="description"
		content="Look up basic blackjack strategy or practice against the dealer with optional virtual chips."
	/>
</svelte:head>

<div class="mx-auto w-full max-w-3xl px-3 pt-6 pb-10 sm:px-8 sm:pt-8">
	<PageHeader title="Blackjack" />

	<div
		class="mt-5 mb-5 grid grid-cols-2 gap-3 border-b border-border"
		role="group"
		aria-label="Blackjack mode"
	>
		<button
			type="button"
			aria-pressed={mode === 'strategy'}
			onclick={() => (mode = 'strategy')}
			class="mode-button">Strategy</button
		>
		<button
			type="button"
			aria-pressed={mode === 'solo'}
			onclick={() => (mode = 'solo')}
			class="mode-button">Solo</button
		>
	</div>

	<div hidden={mode !== 'strategy'}><StrategyChart /></div>
	<div hidden={mode !== 'solo'}><SoloTable /></div>
</div>

<style>
	.mode-button {
		min-height: 2.75rem;
		border-bottom: 2px solid transparent;
		color: color-mix(in srgb, var(--text) 75%, transparent);
		cursor: pointer;
		font-size: 1rem;
	}

	.mode-button:hover,
	.mode-button[aria-pressed='true'] {
		color: var(--accent);
	}

	.mode-button[aria-pressed='true'] {
		border-color: var(--accent);
	}

	.mode-button:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
</style>
