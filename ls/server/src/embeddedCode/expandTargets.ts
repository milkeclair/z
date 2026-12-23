import type { SimpleCommandNode } from "../zshParser/ast";
import { codeArguments } from "./arguments";
import { expandArgument } from "./expandArgument";
import type { AnalysisProgress } from "./index";

export function expandTargets({
	targets,
	reported,
	context,
}: {
	readonly targets: ReadonlyMap<
		SimpleCommandNode,
		import("../zshParser/ast").FunctionDefinitionNode
	>;
	readonly reported: AnalysisProgress;
	readonly context: import("./expandArgument").ExpansionContext;
}) {
	const current = context.parentScope.current;

	return [...targets].reduce((progress, [command, target]) => {
		const batch = codeArguments({
			command,
			target,
			context: current.scope.context,
			maxText: progress.textBudget,
			allowUnterminated: true,
		});
		const bounded = {
			programs: progress.programs,
			pending: progress.pending,
			diagnostics: progress.diagnostics,
			textBudget: progress.textBudget - batch.inspected,
		};

		return batch.arguments.reduce(
			(previous, argument) =>
				expandArgument({
					progress: previous,
					argument,
					context,
				}),
			bounded,
		);
	}, reported);
}
