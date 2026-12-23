import { describe, expect, test } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import { zCompletion } from "../../src/connection/completion";
import { zDefinition } from "../../src/connection/definition";
import { zHover } from "../../src/connection/hover";
import { createTestProject } from "./provider";

describe("zCompletion", () => {
	describe("キャッシュ済みの解析結果を利用する場合", () => {
		test("未反映のversionには古いASTを返さない", checkVersion);
	});
});

function checkVersion() {
	const { request, document: requestDocument } = createTestProject("gr¦eet");
	const changedDocument = TextDocument.create(
		requestDocument.uri,
		"shellscript",
		2,
		"other",
	);
	const changedRequest = {
		...request,
		documents: {
			get: (uri: string) =>
				uri === changedDocument.uri ? changedDocument : undefined,
		},
	};

	const hover = zHover(changedRequest);

	expect(hover).toBeNull();
	const definition = zDefinition(changedRequest);

	expect(definition).toBeNull();
	const completion = zCompletion(changedRequest);

	expect(completion).toEqual([]);
}
