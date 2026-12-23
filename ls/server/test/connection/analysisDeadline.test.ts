import { describe, expect, test } from "vitest";
import { queueAnalysis } from "../../src/connection/analysis";
import { analysisDelay } from "../../src/connection/analysisDelay";

describe("queueAnalysis", () => {
	describe("連続する変更を保留する場合", () => {
		deadlineCases();
		expiredCases();
	});
});

function deadlineCases() {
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
}

function expiredCases() {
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
		const startedMs = 1000;
		const debounceMs = 50;
		const nearDeadlineMs = 1190;
		const next = queueAnalysis({
			previous: null,
			changedPaths: [],
			now: startedMs,
		});

		expect(analysisDelay(next, startedMs)).toBe(debounceMs);
		expect(analysisDelay(next, nearDeadlineMs)).toBe(10);
	});
}
