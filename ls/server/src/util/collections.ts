import { type Draft, enableMapSet, Immer } from "immer";

enableMapSet();

// ASTやSDKから借りた値には凍結を適用せず、公開する型で読み取り専用にする。
const immer = new Immer({ autoFreeze: false });

export function produce<State>(
	progress: State,
	update: (draft: Draft<State>) => void,
): State {
	return immer.produce(progress, update);
}
