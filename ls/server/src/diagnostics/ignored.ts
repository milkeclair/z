import type { IgnoreControls } from "./controls";

/** 行全体の抑制、または指定された診断コードの抑制に一致するか判定する。 */
export function ignored({
	controls,
	line,
	code,
}: {
	readonly controls: IgnoreControls;
	readonly line: number;
	readonly code?: string;
}): boolean {
	const codes = controls.get(line);

	return (
		codes !== undefined &&
		(codes.size === 0 || (code !== undefined && codes.has(code)))
	);
}
