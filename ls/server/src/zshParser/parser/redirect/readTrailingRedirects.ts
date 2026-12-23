import { again } from "../../../util/again";
import { appendItems } from "../../../util/appendItems";
import { collectArray } from "../../../util/collectArray";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import type { RedirectNode } from "../../ast";
import type { ParseState } from "../state";
import { skipInlineTrivia } from "../state/skipInlineTrivia";
import { type RedirectsReadResult, readRedirectNode } from "./index";
import { isRedirectStart } from "./isRedirectStart";

export function readTrailingRedirects(
	parserState: ParseState,
): RedirectsReadResult {
	const initial = {
		current: parserState,
		redirects: collectArray<RedirectNode>(),
	};

	return loop<typeof initial, RedirectsReadResult>(initial, (progress) => {
		const candidate = skipInlineTrivia(progress.current);

		if (!isRedirectStart(candidate)) {
			return done({
				redirects: progress.redirects,
				parserState: progress.current,
			});
		}

		const result = readRedirectNode(candidate);

		return again({
			current: result.parserState,
			redirects: appendItems(progress.redirects, result.node),
		});
	});
}
