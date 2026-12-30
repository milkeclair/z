import type { FunctionParameter } from '../zshHydrator/contracts';

type LabelForm = 'call' | 'declaration';

function argumentName(argument: FunctionParameter): string {
  return argument.kind === 'positional' ? argument.position.toString() : argument.name;
}

function parameterToken(parameter: FunctionParameter, form: LabelForm): string {
  const name = argumentName(parameter);

  if (form === 'declaration') {
    return `$${name}${parameter.optional ? '?' : ''}`;
  } else if (parameter.kind === 'named') {
    return `${name}=`;
  } else {
    return `$${name}`;
  }
}

/** 型アノテーションを、関数コメントと同じ形式で表示する。 */
function typeAnnotation(arg: FunctionParameter): string {
  if (arg.annotation.classReference) {
    const { className, access } = arg.annotation.classReference;

    return '[' + className + '<' + access + '>]';
  }

  if (arg.annotation.code === null) {
    return '';
  }

  const values = arg.annotation.code.map(
    (value) => `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`,
  );

  return `[${['code', ...values].join(' | ')}]`;
}

/** 呼び出し用と宣言用の引数表記に同じ型アノテーションを付ける。 */
export function parameterLabel(parameter: FunctionParameter, form: LabelForm): string {
  const token = parameterToken(parameter, form);
  const annotation = typeAnnotation(parameter);

  return annotation ? `${token} ${annotation}` : token;
}
