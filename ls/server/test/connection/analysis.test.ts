import { describe, expect, test } from "vitest";
import { queueAnalysis } from "../../src/connection/analysis";
import { analysisDelay } from "../../src/connection/analysisDelay";

describe("queueAnalysis", () => {
	describe("連続する変更を保留する場合", () => {
		test("bufferのみの変更を保持し、パスの重複をまとめ、過去状態を変更しない", () => {
			const first = queueAnalysis({ previous: null, changedPaths: [], now: 0 });
			const changed = queueAnalysis({
				previous: first,
				changedPaths: ["a.zsh", "b.zsh", "a.zsh"],
				now: 20,
			});
			const next = queueAnalysis({
				previous: changed,
				changedPaths: ["b.zsh", "c.zsh"],
				now: 40,
			});

			expect(first).toEqual({ since: 0, changedPaths: [] });
			expect(changed).toEqual({ since: 0, changedPaths: ["a.zsh", "b.zsh"] });
			expect(next).toEqual({
				since: 0,
				changedPaths: ["a.zsh", "b.zsh", "c.zsh"],
			});
		});

		test("全同期要求は後続のパス変更やbuffer変更に対して保持する", () => {
			const first = queueAnalysis({
				previous: null,
				changedPaths: ["a.zsh"],
				now: 0,
			});
			const full = queueAnalysis({
				previous: first,
				changedPaths: undefined,
				now: 20,
			});

			expect(full).toEqual({ since: 0, changedPaths: undefined });
			expect(
				queueAnalysis({ previous: full, changedPaths: [], now: 40 }),
			).toEqual(full);
			expect(
				queueAnalysis({ previous: full, changedPaths: ["b.zsh"], now: 50 }),
			).toEqual(full);
			expect(
				queueAnalysis({ previous: null, changedPaths: undefined, now: 60 }),
			).toEqual({
				since: 60,
				changedPaths: undefined,
			});
		});

		test("変更直後は50ms待機する", () => {
			const now = 0;
			const delay = 50;

			const first = queueAnalysis({ previous: null, changedPaths: [], now: 0 });
			const next = queueAnalysis({
				previous: first,
				changedPaths: ["a.zsh"],
				now,
			});

			expect(next.since).toBe(0);
			expect(analysisDelay(next, now)).toBe(delay);
		});

		test("100ms経過時は50ms待機する", () => {
			const now = 100;
			const delay = 50;

			const first = queueAnalysis({ previous: null, changedPaths: [], now: 0 });
			const next = queueAnalysis({
				previous: first,
				changedPaths: ["a.zsh"],
				now,
			});

			expect(next.since).toBe(0);
			expect(analysisDelay(next, now)).toBe(delay);
		});

		test("170ms経過時は残り30ms待機する", () => {
			const now = 170;
			const delay = 30;

			const first = queueAnalysis({ previous: null, changedPaths: [], now: 0 });
			const next = queueAnalysis({
				previous: first,
				changedPaths: ["a.zsh"],
				now,
			});

			expect(next.since).toBe(0);
			expect(analysisDelay(next, now)).toBe(delay);
		});

		test("199ms経過時は残り1ms待機する", () => {
			const now = 199;
			const delay = 1;

			const first = queueAnalysis({ previous: null, changedPaths: [], now: 0 });
			const next = queueAnalysis({
				previous: first,
				changedPaths: ["a.zsh"],
				now,
			});

			expect(next.since).toBe(0);
			expect(analysisDelay(next, now)).toBe(delay);
		});

		test("200ms到達時は待機しない", () => {
			const now = 200;
			const delay = 0;

			const first = queueAnalysis({ previous: null, changedPaths: [], now: 0 });
			const next = queueAnalysis({
				previous: first,
				changedPaths: ["a.zsh"],
				now,
			});

			expect(next.since).toBe(0);
			expect(analysisDelay(next, now)).toBe(delay);
		});

		test("200ms超過時は待機しない", () => {
			const now = 250;
			const delay = 0;

			const first = queueAnalysis({ previous: null, changedPaths: [], now: 0 });
			const next = queueAnalysis({
				previous: first,
				changedPaths: ["a.zsh"],
				now,
			});

			expect(next.since).toBe(0);
			expect(analysisDelay(next, now)).toBe(delay);
		});

		test("flush後の新しい変更では待機の開始時刻を取り直す", () => {
			const next = queueAnalysis({
				previous: null,
				changedPaths: [],
				now: 1000,
			});

			expect(analysisDelay(next, 1000)).toBe(50);
			expect(analysisDelay(next, 1190)).toBe(10);
		});
	});
});
