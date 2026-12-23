import { again, done, loop } from "../../../util/loop";

type ScanContext<State> = {
	readonly scanState: State;
	readonly done: (scanState: State) => boolean;
	readonly step: (scanState: State) => State;
};

export function scan<State>({
	scanState,
	done: isComplete,
	step,
}: ScanContext<State>): State {
	return loop(scanState, (current) =>
		isComplete(current) ? done(current) : again(step(current)),
	);
}
