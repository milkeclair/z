import { expect } from 'vitest';
import { astContractViolations } from './contractViolations';
import { parse, requireSimpleCommand } from './helper';

// 直置き・置換内ともにcatのリダイレクトとして読む。後続のprintは本文に含めない。
export function heredocRedirect(command: string, isNested: boolean) {
  const source = `${isNested ? `print "$(${command})"\n` : command}print after\n`;
  const parsed = parse(source);

  expect(parsed.lexerDiagnostics).toEqual([]);
  expect(parsed.diagnostics).toEqual([]);
  expect(astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source })).toEqual([]);
  expect(parsed.ast.syntax.body.items).toHaveLength(2);
  const first = requireSimpleCommand(parsed.ast.syntax.body.items[0]);
  const after = requireSimpleCommand(parsed.ast.syntax.body.items[1]);

  expect(after.syntax).toMatchObject({
    commandName: { value: 'print' },
    arguments: [{ raw: 'after' }],
    redirects: [],
  });

  if (isNested) {
    expect(first.syntax).toMatchObject({
      commandName: { value: 'print' },
      redirects: [],
      arguments: [
        {
          parts: [
            { kind: 'stringLiteral', value: '"' },
            { kind: 'commandSubstitution', body: { items: [expect.any(Object)] } },
            { kind: 'stringLiteral', value: '"' },
          ],
        },
      ],
    });
  }

  const substitution = first.syntax.arguments[0]?.parts[1];
  const cat =
    isNested && substitution?.kind === 'commandSubstitution'
      ? requireSimpleCommand(substitution.body?.items[0])
      : first;

  expect(cat.syntax.commandName?.value).toBe('cat');
  expect(cat.syntax.redirects).toHaveLength(1);

  return cat.syntax.redirects[0];
}
