import { castDraft } from "immer";
import { again } from "../../../util/again";
import { produce } from "../../../util/collections";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import { pushStack, type Stack } from "../../../util/stack";
import type {
	AssignNode,
	AstNode,
	CaseCommandNode,
	FileNode,
	ForCommandNode,
	ForeachCommandNode,
	FunctionDefinitionNode,
	GroupCommandNode,
	IfCommandNode,
	PipelineNode,
	RedirectNode,
	SelectCommandNode,
	SimpleCommandNode,
	SimpleCommandSemantic,
} from "..";
import type { ChildCursor } from "./children";
import { relatedChildCursor } from "./relatedChildCursor";
import { someChild } from "./someChild";

type NodeMap = ReadonlyMap<AstNode, () => AstNode>;

type Frame = {
	readonly node: AstNode;
	readonly children: ChildCursor | null;
};

function ofKind<K extends AstNode["kind"]>(
	node: AstNode,
	kind: K,
): node is Extract<
	AstNode,
	{
		readonly kind: K;
	}
> {
	return node.kind === kind;
}

function getMappedNode<K extends AstNode["kind"]>({
	mapped,
	node,
	kind,
}: {
	readonly mapped: NodeMap;
	readonly node: AstNode;
	readonly kind: K;
}): Extract<
	AstNode,
	{
		readonly kind: K;
	}
> {
	const result = mapped.get(node)?.() ?? node;

	if (!ofKind(result, kind)) {
		throw new Error("AST transformation changed a node kind");
	}

	return result;
}

/** 関連辺を含む共有ノードを1回だけ変換する。shouldVisitがfalseの部分木は元の参照を保つ。 */
export function mapAst({
	file,
	transform,
	shouldVisit,
}: {
	readonly file: FileNode;
	readonly transform: (node: AstNode) => AstNode;
	readonly shouldVisit?: (node: AstNode) => boolean;
}): FileNode {
	const mapped = new Map<AstNode, () => AstNode>();
	const active = new Map<AstNode, true>([[file, true]]);
	const initial = pushStack<Frame>({
		node: file,
		children: relatedChildCursor(file),
	});

	const result = produce({ mapped, active }, ({ mapped, active }) => {
		loop<Stack<Frame> | null, void>(initial, (stack) => {
			if (!stack) {
				return done(undefined);
			}

			const frame = stack.value;
			const child = frame.children;

			if (child) {
				const frames = pushStack(
					{ ...frame, children: child.tail() },
					stack.next,
				);

				if (shouldVisit && !shouldVisit(child.node)) {
					return again(frames);
				}

				if (active.has(castDraft(child.node))) {
					throw new Error("Cyclic AST ownership");
				}

				if (mapped.has(castDraft(child.node))) {
					return again(frames);
				}

				active.set(castDraft(child.node), true);

				return again(
					pushStack(
						{ node: child.node, children: relatedChildCursor(child.node) },
						frames,
					),
				);
			}

			const changed = someChild(
				relatedChildCursor(frame.node),
				(source) => (mapped.get(castDraft(source))?.() ?? source) !== source,
			);
			const node = changed ? rebuildNode(frame.node, mapped) : frame.node;
			const transformed = transform(node);

			if (transformed.kind !== node.kind) {
				throw new Error("AST transformation changed a node kind");
			}

			// 関数を介して保持し、共有ノードをdraftに変換せず元の参照を返す。
			mapped.set(castDraft(frame.node), () => transformed);
			active.delete(castDraft(frame.node));

			return again(stack.next);
		});
	});

	return getMappedNode({ mapped: result.mapped, node: file, kind: "file" });
}

function rebuildPipeline(node: PipelineNode, mapped: NodeMap): AstNode {
	return {
		...node,
		prefix: {
			timing: node.prefix.timing
				? getMappedNode({
						mapped,
						node: node.prefix.timing,
						kind: "pipelineTiming",
					})
				: null,
			modifier: node.prefix.modifier
				? getMappedNode({
						mapped,
						node: node.prefix.modifier,
						kind: "pipelineModifier",
					})
				: null,
		},
		first: getMappedNode({ mapped, node: node.first, kind: node.first.kind }),
		rest: node.rest.map((continuation) => ({
			operator: getMappedNode({
				mapped,
				node: continuation.operator,
				kind: "pipelineOperator",
			}),
			command: getMappedNode({
				mapped,
				node: continuation.command,
				kind: continuation.command.kind,
			}),
		})),
	};
}

function rebuildSemantic(
	semantic: SimpleCommandSemantic,
	mapped: NodeMap,
): SimpleCommandSemantic {
	if (semantic.role === "source") {
		return {
			...semantic,
			source: {
				...semantic.source,
				target: semantic.source.target
					? getMappedNode({
							mapped,
							node: semantic.source.target,
							kind: "word",
						})
					: null,
			},
		};
	}
	if (semantic.role === "declaration") {
		return {
			...semantic,
			declaration: {
				...semantic.declaration,
				options: semantic.declaration.options.map((option) =>
					getMappedNode({ mapped, node: option, kind: "option" }),
				),
				assignments: semantic.declaration.assignments.map((assignment) =>
					getMappedNode({ mapped, node: assignment, kind: "assign" }),
				),
				names: semantic.declaration.names.map((variable) =>
					getMappedNode({ mapped, node: variable, kind: "variableName" }),
				),
			},
		};
	}
	return semantic;
}

function rebuildSimpleCommand(
	node: SimpleCommandNode,
	mapped: NodeMap,
): AstNode {
	return {
		...node,
		semantic: rebuildSemantic(node.semantic, mapped),
		prefix: {
			precommandModifiers: node.prefix.precommandModifiers.map((modifier) =>
				getMappedNode({ mapped, node: modifier, kind: "precommandModifier" }),
			),
			prefixAssignments: node.prefix.prefixAssignments.map((assignment) =>
				getMappedNode({ mapped, node: assignment, kind: "assign" }),
			),
		},
		invocation: {
			commandName: node.invocation.commandName
				? getMappedNode({
						mapped,
						node: node.invocation.commandName,
						kind: "commandName",
					})
				: null,
			arguments: node.invocation.arguments.map((word) =>
				getMappedNode({ mapped, node: word, kind: "word" }),
			),
			redirects: node.invocation.redirects.map((redirect) =>
				getMappedNode({ mapped, node: redirect, kind: "redirect" }),
			),
		},
	};
}

function rebuildFunctionDefinition(
	node: FunctionDefinitionNode,
	mapped: NodeMap,
): AstNode {
	const { header } = node;

	return {
		...node,
		header: {
			...header,
			options: header.options.map((option) =>
				getMappedNode({ mapped, node: option, kind: "option" }),
			),
			names: header.names.map((word) =>
				getMappedNode({ mapped, node: word, kind: "word" }),
			),
			leadingDoc: header.leadingDoc
				? getMappedNode({ mapped, node: header.leadingDoc, kind: "docBlock" })
				: null,
		},
		body: getMappedNode({ mapped, node: node.body, kind: node.body.kind }),
		postBodyRedirects: node.postBodyRedirects.map((redirect) =>
			getMappedNode({ mapped, node: redirect, kind: "redirect" }),
		),
	};
}

function rebuildGroupCommand(node: GroupCommandNode, mapped: NodeMap): AstNode {
	return {
		...node,
		body: getMappedNode({ mapped, node: node.body, kind: "list" }),
		block: {
			...node.block,
			always: node.block.always
				? getMappedNode({
						mapped,
						node: node.block.always,
						kind: "alwaysClause",
					})
				: null,
		},
		postBodyRedirects: node.postBodyRedirects.map((redirect) =>
			getMappedNode({ mapped, node: redirect, kind: "redirect" }),
		),
	};
}

function rebuildIfCommand(node: IfCommandNode, mapped: NodeMap): AstNode {
	return {
		...node,
		branches: node.branches.map((branch) =>
			getMappedNode({ mapped, node: branch, kind: "ifBranch" }),
		),
		elseBody: node.elseBody
			? getMappedNode({ mapped, node: node.elseBody, kind: "list" })
			: null,
		syntax: {
			...node.syntax,
			postBodyRedirects: node.syntax.postBodyRedirects.map((redirect) =>
				getMappedNode({ mapped, node: redirect, kind: "redirect" }),
			),
		},
	};
}

function rebuildIteration(
	node: ForCommandNode | SelectCommandNode | ForeachCommandNode,
	mapped: NodeMap,
): AstNode {
	return {
		...node,
		header: {
			variables: node.header.variables.map((word) =>
				getMappedNode({ mapped, node: word, kind: "word" }),
			),
			words:
				node.header.words?.map((word) =>
					getMappedNode({ mapped, node: word, kind: "word" }),
				) ?? null,
			arithmetic: node.header.arithmetic
				? getMappedNode({
						mapped,
						node: node.header.arithmetic,
						kind: "arithmeticExpansion",
					})
				: null,
		},
		body: getMappedNode({ mapped, node: node.body, kind: "list" }),
		syntax: {
			...node.syntax,
			postBodyRedirects: node.syntax.postBodyRedirects.map((redirect) =>
				getMappedNode({ mapped, node: redirect, kind: "redirect" }),
			),
		},
	};
}

function rebuildCaseCommand(node: CaseCommandNode, mapped: NodeMap): AstNode {
	return {
		...node,
		subject: node.subject
			? getMappedNode({ mapped, node: node.subject, kind: "word" })
			: null,
		arms: node.arms.map((arm) =>
			getMappedNode({ mapped, node: arm, kind: "caseArm" }),
		),
		syntax: {
			...node.syntax,
			postBodyRedirects: node.syntax.postBodyRedirects.map((redirect) =>
				getMappedNode({ mapped, node: redirect, kind: "redirect" }),
			),
		},
	};
}

function rebuildAssignment(node: AssignNode, mapped: NodeMap): AstNode {
	return {
		...node,
		target: {
			name: getMappedNode({
				mapped,
				node: node.target.name,
				kind: "variableName",
			}),
			subscript: node.target.subscript
				? getMappedNode({ mapped, node: node.target.subscript, kind: "word" })
				: null,
		},
		value: node.value
			? getMappedNode({ mapped, node: node.value, kind: "variableValue" })
			: null,
	};
}

function rebuildRedirect(node: RedirectNode, mapped: NodeMap): AstNode {
	return {
		...node,
		target: node.target
			? getMappedNode({ mapped, node: node.target, kind: "word" })
			: null,
		hereDocument: node.hereDocument
			? getMappedNode({ mapped, node: node.hereDocument, kind: "hereDocument" })
			: null,
	};
}

function rebuildNode(node: AstNode, mapped: NodeMap): AstNode {
	switch (node.kind) {
		case "file":
			return {
				...node,
				body: getMappedNode({ mapped, node: node.body, kind: "list" }),
				source: {
					...node.source,
					eof: getMappedNode({ mapped, node: node.source.eof, kind: "eof" }),
				},
				comments: node.comments.map((comment) =>
					getMappedNode({ mapped, node: comment, kind: "comment" }),
				),
			};
		case "list":
			return {
				...node,
				items: node.items.map((item) =>
					getMappedNode({ mapped, node: item, kind: "listItem" }),
				),
			};
		case "listItem":
			return {
				...node,
				sublist: getMappedNode({
					mapped,
					node: node.sublist,
					kind: node.sublist.kind,
				}),
				terminator: node.terminator
					? getMappedNode({ mapped, node: node.terminator, kind: "terminator" })
					: null,
			};
		case "sublist":
			return {
				...node,
				first: getMappedNode({ mapped, node: node.first, kind: "pipeline" }),
				rest: node.rest.map((continuation) => ({
					operator: getMappedNode({
						mapped,
						node: continuation.operator,
						kind: "logicalOperator",
					}),
					pipeline: getMappedNode({
						mapped,
						node: continuation.pipeline,
						kind: "pipeline",
					}),
				})),
			};
		case "pipeline":
			return rebuildPipeline(node, mapped);
		case "simpleCommand":
			return rebuildSimpleCommand(node, mapped);
		case "functionDefinition":
			return rebuildFunctionDefinition(node, mapped);
		case "groupCommand":
			return rebuildGroupCommand(node, mapped);
		case "subshellCommand":
			return {
				...node,
				body: getMappedNode({ mapped, node: node.body, kind: "list" }),
				postBodyRedirects: node.postBodyRedirects.map((redirect) =>
					getMappedNode({ mapped, node: redirect, kind: "redirect" }),
				),
			};
		case "alwaysClause":
			return {
				...node,
				body: getMappedNode({ mapped, node: node.body, kind: node.body.kind }),
			};
		case "ifCommand":
			return rebuildIfCommand(node, mapped);
		case "ifBranch":
			return {
				...node,
				condition: getMappedNode({
					mapped,
					node: node.condition,
					kind: "list",
				}),
				body: getMappedNode({ mapped, node: node.body, kind: "list" }),
			};
		case "whileCommand":
		case "untilCommand":
			return {
				...node,
				condition: getMappedNode({
					mapped,
					node: node.condition,
					kind: "list",
				}),
				body: getMappedNode({ mapped, node: node.body, kind: "list" }),
				syntax: {
					...node.syntax,
					postBodyRedirects: node.syntax.postBodyRedirects.map((redirect) =>
						getMappedNode({ mapped, node: redirect, kind: "redirect" }),
					),
				},
			};
		case "forCommand":
		case "selectCommand":
		case "foreachCommand":
			return rebuildIteration(node, mapped);
		case "repeatCommand":
			return {
				...node,
				count: node.count
					? getMappedNode({ mapped, node: node.count, kind: "word" })
					: null,
				body: getMappedNode({ mapped, node: node.body, kind: "list" }),
				syntax: {
					...node.syntax,
					postBodyRedirects: node.syntax.postBodyRedirects.map((redirect) =>
						getMappedNode({ mapped, node: redirect, kind: "redirect" }),
					),
				},
			};
		case "caseCommand":
			return rebuildCaseCommand(node, mapped);
		case "caseArm":
			return {
				...node,
				patterns: node.patterns.map((word) =>
					getMappedNode({ mapped, node: word, kind: "word" }),
				),
				body: getMappedNode({ mapped, node: node.body, kind: "list" }),
			};
		case "opaqueCommand":
			return {
				...node,
				postBodyRedirects: node.postBodyRedirects.map((redirect) =>
					getMappedNode({ mapped, node: redirect, kind: "redirect" }),
				),
			};
		case "precommandModifier":
			return {
				...node,
				options: node.options.map((option) =>
					getMappedNode({ mapped, node: option, kind: "option" }),
				),
			};
		case "commandName":
			return {
				...node,
				word: getMappedNode({ mapped, node: node.word, kind: "word" }),
			};
		case "option":
			return {
				...node,
				value: node.value
					? getMappedNode({ mapped, node: node.value, kind: "word" })
					: null,
			};
		case "assign":
			return rebuildAssignment(node, mapped);
		case "variableValue":
			return {
				...node,
				value: getMappedNode({ mapped, node: node.value, kind: "word" }),
			};
		case "word":
			return {
				...node,
				parts: node.parts.map((part) =>
					getMappedNode({ mapped, node: part, kind: part.kind }),
				),
			};
		case "variableReference":
			return {
				...node,
				name: getMappedNode({ mapped, node: node.name, kind: "variableName" }),
			};
		case "commandSubstitution":
		case "processSubstitution":
			return {
				...node,
				body: node.body
					? getMappedNode({ mapped, node: node.body, kind: "list" })
					: null,
			};
		case "redirect":
			return rebuildRedirect(node, mapped);
		case "docBlock":
			return {
				...node,
				comments: node.comments.map((comment) =>
					getMappedNode({ mapped, node: comment, kind: "comment" }),
				),
			};
		case "hereDocument":
		case "comment":
		case "eof":
		case "unknown":
		case "logicalOperator":
		case "pipelineOperator":
		case "pipelineModifier":
		case "pipelineTiming":
		case "terminator":
		case "variableName":
		case "stringLiteral":
		case "parameterExpansion":
		case "arithmeticExpansion":
			return node;
	}

	const exhaustive: never = node;

	return exhaustive;
}
