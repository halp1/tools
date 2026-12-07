import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test, type TestContext } from 'node:test';
import { compileModule } from 'svelte/compiler';
import ts from 'typescript';

const storageKey = 'halp-tools:scoreboard';
const sixHours = 6 * 60 * 60 * 1000;

// Use Svelte's client transform so the tests can run with Bun and no browser dependency.
const source = readFileSync(new URL('./scoreboard.svelte.ts', import.meta.url), 'utf8');
const javascript = ts.transpileModule(source, {
	compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext }
}).outputText;
const clientModule = compileModule(javascript, { generate: 'client' })
	.js.code.replace(
		"'svelte/internal/client'",
		JSON.stringify(import.meta.resolve('svelte/internal/client'))
	)
	.replace("import { browser } from '$app/environment';", 'const browser = true;');

async function openScoreboard() {
	const freshModule = `${clientModule}\n// ${crypto.randomUUID()}`;
	const url = `data:text/javascript;base64,${Buffer.from(freshModule).toString('base64')}`;
	return (await import(url)) as typeof import('./scoreboard.svelte.ts');
}

function withStorage(t: TestContext) {
	const storage = new Map<string, string>();
	t.mock.method(Date, 'now', () => 100);
	const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
	Object.defineProperty(globalThis, 'localStorage', {
		configurable: true,
		value: {
			getItem: (key: string) => storage.get(key) ?? null,
			setItem: (key: string, value: string) => storage.set(key, value),
			removeItem: (key: string) => storage.delete(key)
		}
	});
	t.after(() => {
		if (original) Object.defineProperty(globalThis, 'localStorage', original);
		else Reflect.deleteProperty(globalThis, 'localStorage');
	});
	return storage;
}

type Scoreboard = Awaited<ReturnType<typeof openScoreboard>>;

function startRound(board: Scoreboard) {
	const player = board.game.players[0];
	player.name = 'Alice';
	board.start();
	board.adjust(player.id, 5);
	return board.game.players[0];
}

test('opening a saved board without changing it does not extend its expiry', async (t) => {
	const storage = withStorage(t);
	const board = await openScoreboard();
	startRound(board);
	board.saveGame();
	const initialSave = storage.get(storageKey);

	const reopened = await openScoreboard();
	t.mock.method(Date, 'now', () => sixHours);
	reopened.loadGame();
	assert.equal(reopened.game.players[0].score, 5);
	reopened.saveGame();
	assert.equal(storage.get(storageKey), initialSave);

	reopened.adjust(reopened.game.players[0].id, 1);
	reopened.saveGame();
	const updated = JSON.parse(storage.get(storageKey)!);
	assert.equal(updated.savedAt, sixHours);
	assert.equal(updated.players[0].score, 6);
});

test('same-tab navigation keeps undo, but a fresh tab or an external edit does not', async (t) => {
	const storage = withStorage(t);
	const board = await openScoreboard();
	startRound(board);
	board.saveGame();

	board.loadGame();
	assert.deepEqual(board.lastChange(), { name: 'Alice', delta: 5 });

	const fresh = await openScoreboard();
	fresh.loadGame();
	assert.equal(fresh.game.players[0].score, 5);
	assert.equal(fresh.lastChange(), null);

	board.undo();
	assert.equal(board.game.players[0].score, 0);
	board.adjust(board.game.players[0].id, 2);
	board.saveGame();
	const updated = JSON.parse(storage.get(storageKey)!);
	updated.players[0].score = 10;
	storage.set(storageKey, JSON.stringify(updated));

	board.loadGame();
	assert.equal(board.game.players[0].score, 10);
	assert.equal(board.lastChange(), null);
});

test('reopening clears a deleted save but keeps the board if storage is unavailable', async (t) => {
	const storage = withStorage(t);
	const board = await openScoreboard();
	startRound(board);
	board.saveGame();

	const read = t.mock.method(localStorage, 'getItem', () => {
		throw new Error('Storage unavailable');
	});
	board.loadGame();
	assert.equal(board.game.players[0].score, 5);
	assert.deepEqual(board.lastChange(), { name: 'Alice', delta: 5 });
	read.mock.restore();

	storage.delete(storageKey);
	board.loadGame();
	board.saveGame();
	assert.equal(board.game.phase, 'setup');
	assert.equal(board.lastChange(), null);
	assert.equal(storage.has(storageKey), false);

	const unsaved = await openScoreboard();
	startRound(unsaved);
	t.mock.method(localStorage, 'setItem', () => {
		throw new Error('Storage full');
	});
	unsaved.saveGame();
	unsaved.loadGame();
	assert.equal(unsaved.game.players[0].score, 5);
	assert.deepEqual(unsaved.lastChange(), { name: 'Alice', delta: 5 });
});

test('reopening an expired board in the same tab clears the old game', async (t) => {
	const storage = withStorage(t);
	const board = await openScoreboard();
	startRound(board);
	board.saveGame();

	t.mock.method(Date, 'now', () => sixHours + 101);
	board.loadGame();
	board.saveGame();
	assert.equal(board.game.phase, 'setup');
	assert.equal(board.game.players[0].name, '');
	assert.equal(storage.has(storageKey), false);
});

test('a large finite score survives a reload and an overflowing adjustment leaves it intact', async (t) => {
	withStorage(t);
	const board = await openScoreboard();
	const player = startRound(board);
	board.adjust(player.id, 1e308);
	board.adjust(player.id, 1e308);
	board.saveGame();

	const reopened = await openScoreboard();
	reopened.loadGame();
	assert.equal(reopened.game.phase, 'board');
	assert.equal(reopened.game.players[0].score, 1e308);
});

test('a rounded no-op does not consume undo or replace the last change', async () => {
	const board = await openScoreboard();
	const player = startRound(board);
	board.adjust(player.id, 0.001);

	assert.equal(player.score, 5);
	assert.deepEqual(board.lastChange(), { name: 'Alice', delta: 5 });
	board.undo();
	assert.equal(player.score, 0);
});

test('undo restores the exact previous score when a fractional change was rounded', async () => {
	const board = await openScoreboard();
	const player = startRound(board);
	board.adjust(player.id, 0.005);
	assert.equal(player.score, 5.01);

	board.undo();
	assert.equal(player.score, 5);
});

test('undo still reaches the remaining players after a name is cleared in setup', async () => {
	const board = await openScoreboard();
	const [alice, bob] = board.game.players;
	alice.name = 'Alice';
	bob.name = 'Bob';
	board.start();
	board.adjust(alice.id, 5);
	board.adjust(bob.id, 1);

	board.editSetup();
	board.game.players[1].name = '';
	board.start();

	assert.deepEqual(board.lastChange(), { name: 'Alice', delta: 5 });
	board.undo();
	assert.equal(board.game.players[0].score, 0);
});
