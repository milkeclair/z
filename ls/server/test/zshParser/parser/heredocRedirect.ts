import { expect } from 'vitest';
import { listItem } from '../../support/listItem';
import { astContractViolations } from './contractViolations';
import { parse } from './helper';

// 直置き・置換内ともにcatのリダイレクトとして読む。後続のprintは本文に含めない。
function heredocRedirect(command: string, isNested: boolean) {
  const source = `${isNested ? `print "$(${command})"\n` : command}print after\n`;
  const parsed = parse(source);

  expect(parsed.lexer.diagnostics).toEqual([]);
  expect(parsed.diagnostics).toEqual([]);
  expect(astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source })).toEqual([]);
  expect(parsed.ast.syntax.body.items).toHaveLength(2);
  const first = listItem(parsed.ast.syntax.body.items[0]).simple;
  const after = listItem(parsed.ast.syntax.body.items[1]).simple;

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
      ? listItem(substitution.body?.items[0]).simple
      : first;

  expect(cat.syntax.commandName?.value).toBe('cat');
  expect(cat.syntax.redirects).toHaveLength(1);

  return cat.syntax.redirects[0];
}

type HeaderCase = {
  readonly header: string;
  readonly delimiter: string;
  readonly placement?: 'direct' | 'both';
};
type BodyCase = { readonly header: string; readonly input: string; readonly raw: string };

/** 通常のリダイレクトとコマンド置換で、終端の解釈と後続するコマンドの境界を比較する。 */
export function expectHeredoc(sample: HeaderCase | BodyCase): void {
  const { header } = sample;
  const input = 'input' in sample ? sample.input : `) # literal\n${sample.delimiter}\n`;
  const direct = 'placement' in sample && sample.placement === 'direct';

  for (const nested of direct ? [false] : [false, true]) {
    const redirect = heredocRedirect(`cat <<${header}\n${input}`, nested);

    if ('raw' in sample) {
      expect(redirect.hereDocument?.raw).toBe(sample.raw);

      continue;
    }

    const target = redirect.target;

    expect(target?.parts).toEqual([{ kind: 'stringLiteral', range: target?.range, value: header }]);
    expect(redirect.hereDocument).toMatchObject({
      header: { delimiter: sample.delimiter },
      raw: ') # literal\n',
    });
  }
}
