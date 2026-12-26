import { describe, expect, test } from 'vitest';
import { ClassHydration } from '../../src/zshHydrator/classes';
import { hydrateZshFile } from '../../src/zshHydrator/fileHydration';
import { hydrateAst } from '../../src/zshHydrator/hydrate';
import { findAll } from '../../src/zshParser/astTraversal/findAll';
import { mapAst } from '../../src/zshParser/astTraversal/map';
import { Lexer } from '../../src/zshParser/lexer';
import { Parser } from '../../src/zshParser/parser';
import { astContractViolations } from '../zshParser/parser/contractViolations';

const source = [
  'z.cls.draw Counter',
  '  z.cls.attr count default=0',
  '  z.cls.method increment',
  '    (( ++count ))',
  '    print "$1"',
  '  z.cls.method.defined',
  '  z.cls.method value \'"$self.count.get"\'',
  '  z.cls.drew',
  'z.cls.new Counter object',
  '',
].join('\n');

function fixture(content = source) {
  return hydrateZshFile({
    sourceFile: '/project/classes.zsh',
    file: 'classes.zsh',
    content,
  });
}

describe('hydrateZshFile', () => {
  describe('クラスの定義と索引を付加する場合', () => {
    test('重複した本体収集形式のメソッドはクラスを破棄する', rejectRepeatedBlock);

    test('重複した引数形式のメソッドは元の本体を保持する', retainFirstInlineBody);

    test('重複した属性は元の初期値を保持しクラスを破棄する', retainFirstDefault);

    test('索引の再構築が既存索引を変更せず返却ASTの参照を保持する', rebuildIndex);

    test('実行時と同じ予約接頭辞だけを除外する', excludeReservedPrefix);

    test('クラスのないASTは追加コピーせず返す', reuseOrdinaryAst);

    test('深い構文内の終了名ではメソッドを閉じない', ignoreNestedEnd);

    test('変数で指定したクラス名を決め打ちしない', ignoreDynamicName);

    test('予約済みのクラス名を登録しない', rejectReservedClass);

    test('不正な名前でインスタンスを登録しない', rejectInvalidBinding);

    test('変数名のないインスタンス宣言を登録しない', rejectMissingBinding);

    test('不正なクラス名で定義を開始しない', rejectInvalidClass);
  });
  describe('ASTと索引の参照を照合する場合', () => {
    test('同名のインスタンスを宣言元の関数スコープへ結び付ける', bindInstanceScope);

    test('子のコマンドに情報を付加しても初期値のWord参照が古くならない', retainUpdatedWord);

    test('既存のクラス付加情報が入力に残っていても現在の構文から更新する', clearStaleInformation);

    test('クラス・属性・メソッド・インスタンスの情報を既存の構文ノードへ付加する', hydrateCommands);

    test('索引と属性値・名前が返却ASTと同じノードを参照する', shareSyntaxNodes);

    test('本体を元の範囲または引数のWordとして保持する', retainMethodBody);

    test('入力ASTへ情報を付加し直しても意味情報を重複させない', rehydrateAst);

    test('未完了と破棄済みのクラスを公開済みのクラスと区別する', distinguishIncompleteClass);
  });
  describe('宣言のスコープを識別する場合', declarationCases);
  describe('属性の初期値を取り出す場合', attributeCases);
  describe('クラスとメソッドの範囲を識別する場合', scopeCases);
});

function declarationCases() {
  test('文字列・コメント・関数以外の呼出しをクラスと誤認しない', ignoreText);

  test(
    '通常の関数ごとのクラスを独立して解釈し、本体内の引数スコープを保持する',
    isolateFunctionClasses,
  );

  test('入れ子の関数にある終端名で外側のメソッドを閉じない', ignoreFunctionEnd);

  test('メソッド内のインスタンス宣言をメソッドのスコープへ結び付ける', bindMethodInstance);

  test('関数内のクラスと外側のクラスを同じ定義中の状態にしない', isolateNestedClass);
}

function attributeCases() {
  test('defaultという属性名と名前付き初期値を区別する', resolveDefaultName);

  test('属性名より前のdefault引数を元の単語へ結び付ける', allowLeadingDefault);

  test('明示した空のdefault値を長さ0の範囲で保持する', retainEmptyValue);

  test('引用した空のdefault値を長さ0の範囲で保持する', retainQuotedEmptyValue);

  test('引用した日本語の初期値を元ソースの値の位置へ結び付ける', locateJapaneseDefault);

  test('引用全体が名前付き引数の場合に値だけの範囲を保持する', locateQuotedArgument);

  test('展開を含むdefault値の構文と値の位置を保持する', locateExpansion);

  test('defaultを省略した属性があるクラスを公開しない', rejectMissingDefault);

  test.each(['REPLY', 'reply'])('予約属性 %s を持つクラスを公開しない', (name) => {
    const file = fixture(
      ['z.cls.draw Counter', '  z.cls.attr ' + name + ' default=0', 'z.cls.drew', ''].join('\n'),
    );
    const definition = file.indexes.classes.definitions[0];

    expect(definition.state).toBe('aborted');
    expect(definition.attributes).toEqual([]);
  });

  test('位置引数の初期値を名前付きdefaultとして扱わない', rejectPositionalDefault);

  test('defaultを重複指定したクラスを公開しない', rejectDuplicateDefault);
}

function scopeCases() {
  test('拒否した入れ子のクラスのメンバーと終端を外側へ混ぜない', isolateRejectedClass);

  test('拒否した定義のメソッド内のマーカーで外側を閉じない', ignoreRejectedBody);

  test('拒否した定義内の関数と置換のクラスを外へ混ぜない', isolateRejectedScopes);

  test('同じスコープで公開済みのクラス名を上書きしない', retainPublishedClass);

  test.each(['\n', '\r\n', '\r'])(
    '使用例のselfを契約と区別し、実際の契約を読み取る（改行 %j）',
    (newline) => {
      const text = [
        'z.cls.draw Counter',
        '  # $self [Counter<read>]: 読み取り',
        '  # example:',
        '  #   $self [Counter<write>]: 例の中だけの記述',
        "  z.cls.method value 'print read'",
        '  # example:',
        '  #   $self [Counter<read>]: 例の中だけの記述',
        "  z.cls.method update 'print write'",
        'z.cls.drew',
        '',
      ].join(newline);

      const file = fixture(text);

      expect(file.indexes.classes.definitions[0].methods.map(({ access }) => access)).toEqual([
        'read',
        'write',
      ]);
    },
  );

  test('メソッド本体のdrawとdrewを終了マーカーとして扱わない', ignoreDrawInBody);

  test('論理演算・パイプ・非同期実行中のmethod.definedでメソッドを閉じない', ignoreChainedEnd);

  test('Zshグループ内の属性をクラス宣言に追加する', collectGroupedAttribute);
}

function rejectRepeatedBlock() {
  const file = fixture(
    [
      'z.cls.draw Duplicate',
      "  z.cls.method run ':'",
      '  z.cls.method run',
      '  z.cls.method.defined',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );

  expect(file.indexes.classes.definitions[0].state).toBe('aborted');
  expect(file.indexes.classes.definitions[0].methods).toHaveLength(1);
}

function retainFirstInlineBody() {
  const file = fixture(
    [
      'z.cls.draw Duplicate',
      "  z.cls.method run 'print first'",
      "  z.cls.method run 'print second'",
      '  z.cls.drew',
      '',
    ].join('\n'),
  );
  const definition = file.indexes.classes.definitions[0];
  const method = definition.methods[0];

  expect(definition.state).toBe('published');
  expect(definition.methods).toHaveLength(1);
  expect(method.body.kind).toBe('inline');

  if (method.body.kind !== 'inline') {
    throw new Error('Expected an inline method');
  }

  expect(method.body.value.raw).toBe("'print first'");
}

function retainFirstDefault() {
  const file = fixture(
    [
      'z.cls.draw Duplicate',
      '  z.cls.attr value default=first',
      '  z.cls.attr value default=second',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );
  const definition = file.indexes.classes.definitions[0];

  expect(definition.state).toBe('aborted');
  expect(definition.attributes).toHaveLength(1);
  expect(definition.attributes[0].defaultValue.raw).toBe('default=first');
}

function rebuildIndex() {
  const file = fixture();
  const original = file.indexes.classes;
  const rebuilt = ClassHydration.fromAst(file.analysis.ast);

  expect(rebuilt).toEqual(original);
  expect(rebuilt.definitions).not.toBe(original.definitions);
  expect(rebuilt.definitions[0].attributes).not.toBe(original.definitions[0].attributes);
  expect(rebuilt.definitions[0].attributes[0].defaultValue).toBe(
    original.definitions[0].attributes[0].defaultValue,
  );
  expect(rebuilt.instances[0].declaration).toBe(original.instances[0].declaration);
}

function excludeReservedPrefix() {
  const file = fixture(
    ['z.cls.draw __z_cls_Box', '  z.cls.attr __z_cls_value default=0', '  z.cls.drew', ''].join(
      '\n',
    ),
  );

  expect(file.indexes.classes.definitions[0].name).toBe('__z_cls_Box');
  expect(file.indexes.classes.definitions[0].attributes[0].name).toBe('__z_cls_value');
}

function reuseOrdinaryAst() {
  const text = 'print hello\n';
  const file = fixture(text);

  expect(ClassHydration.hydrate(file.analysis.ast, text)).toBe(file.analysis.ast);
}

function ignoreNestedEnd() {
  const text = source.replace(
    '(( ++count ))',
    'if true; then z.cls.method.defined; fi\n    print deeper',
  );
  const file = fixture(text);
  const method = file.indexes.classes.definitions[0].methods[0];

  expect(method.body.kind).toBe('block');

  if (method.body.kind !== 'block') {
    throw new Error('Expected a block method');
  }

  expect(method.body.end?.start.offset).toBe(text.lastIndexOf('z.cls.method.defined'));
  expect(ClassHydration.methodAt(file.indexes.classes, null, text.indexOf('print deeper'))).toBe(
    method,
  );
}

function ignoreDynamicName() {
  const file = fixture('z.cls.new $class object\n');

  expect(file.indexes.classes.definitions).toEqual([]);
  expect(file.indexes.classes.instances).toEqual([]);
}

function rejectReservedClass() {
  const file = fixture('z.cls.new z_cls_reserved object\n');

  expect(file.indexes.classes.definitions).toEqual([]);
  expect(file.indexes.classes.instances).toEqual([]);
}

function rejectInvalidBinding() {
  const file = fixture('z.cls.new Counter bad-name\n');

  expect(file.indexes.classes.definitions).toEqual([]);
  expect(file.indexes.classes.instances).toEqual([]);
}

function rejectMissingBinding() {
  const file = fixture('z.cls.new Counter\n');

  expect(file.indexes.classes.definitions).toEqual([]);
  expect(file.indexes.classes.instances).toEqual([]);
}

function rejectInvalidClass() {
  const file = fixture('z.cls.draw bad-name\n');

  expect(file.indexes.classes.definitions).toEqual([]);
  expect(file.indexes.classes.instances).toEqual([]);
}

function bindInstanceScope() {
  const file = fixture(
    'z.cls.new Counter object\nload() { local object=""; z.cls.new Other object; }\n',
  );

  expect(file.indexes.classes.instances[0].scope.kind).toBe('file');
  const binding = file.indexes.classes.instances[1];

  expect(binding.scope.kind).toBe('function');

  if (binding.scope.kind !== 'function') {
    throw new Error('Expected function ownership');
  }

  expect(binding.scope.declaration).toBe(file.indexes.definitions[0]);
}

function retainUpdatedWord() {
  const file = fixture(
    [
      'z.cls.draw Holder',
      '  z.cls.attr value default="$(z.cls.new Other inside)"',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );
  const attribute = file.indexes.classes.definitions[0].attributes[0];

  expect(attribute.defaultValue).toBe(attribute.declaration.syntax.arguments[1]);
  const binding = file.indexes.classes.instances.find((item) => item.name === 'inside');

  expect(binding).toBeDefined();
  expect(findAll(attribute.defaultValue, 'simpleCommand')).toContain(binding?.declaration);
  expect(file.indexes.classes.definitions[0].file).toBe(file.analysis.ast);
}

function clearStaleInformation() {
  const information = ClassHydration.informationOf(
    fixture().indexes.classes.definitions[0].declaration,
  );

  if (!information) {
    throw new Error('Expected class information');
  }

  const ordinary = fixture('print hello\n');
  const stale = mapAst(ordinary.analysis.ast, {
    transform: { simpleCommand: (node) => ({ ...node, hydration: information }) },
  });
  const refreshed = hydrateAst({ ast: stale, source: 'print hello\n' });

  expect(findAll(refreshed, 'simpleCommand').map(ClassHydration.informationOf)).toEqual([null]);
  expect(ClassHydration.fromAst(refreshed).definitions).toEqual([]);
  expect(findAll(stale, 'simpleCommand').map(ClassHydration.informationOf)).toEqual([information]);
}

function hydrateCommands() {
  const file = fixture();
  const definition = file.indexes.classes.definitions[0];

  expect(definition).toMatchObject({
    kind: 'classDefinition',
    name: 'Counter',
    state: 'published',
  });
  expect(definition.declaration.kind).toBe('simpleCommand');
  expect(ClassHydration.informationOf(definition.declaration)?.kind).toBe('classDefinition');
  expect(definition.attributes.map((item) => item.name)).toEqual(['count']);
  expect(definition.methods.map((item) => item.name)).toEqual(['increment', 'value']);
  expect(file.indexes.classes.instances[0]).toMatchObject({
    kind: 'classInstance',
    className: 'Counter',
    name: 'object',
  });
  expect(
    astContractViolations({ ast: file.analysis.ast, tokens: file.analysis.tokens, source }),
  ).toEqual([]);
}

function shareSyntaxNodes() {
  const file = fixture();
  const commands = findAll(file.analysis.ast, 'simpleCommand');
  const definition = file.indexes.classes.definitions[0];

  expect(commands).toContain(definition.declaration);
  expect(definition.nameNode).toBe(definition.declaration.syntax.arguments[0]);
  const attribute = definition.attributes[0];

  expect(commands).toContain(attribute.declaration);
  expect(attribute.nameNode).toBe(attribute.declaration.syntax.arguments[0]);
  expect(attribute.defaultValue).toBe(attribute.declaration.syntax.arguments[1]);
  expect(file.indexes.classes.instances[0].nameNode).toBe(
    file.indexes.classes.instances[0].declaration.syntax.arguments[1],
  );
  expect(ClassHydration.fromAst(file.analysis.ast)).toEqual(file.indexes.classes);
}

function retainMethodBody() {
  const file = fixture();
  const [block, inline] = file.indexes.classes.definitions[0].methods;

  expect(block.body.kind).toBe('block');

  if (block.body.kind !== 'block') {
    throw new Error('Expected a block method');
  }

  expect(source.slice(block.body.range.start.offset, block.body.range.end.offset)).toContain(
    '(( ++count ))',
  );
  expect(source.slice(block.body.range.start.offset, block.body.range.end.offset)).not.toContain(
    'z.cls.method.defined',
  );
  expect(inline.body.kind).toBe('inline');

  if (inline.body.kind !== 'inline') {
    throw new Error('Expected an inline method');
  }

  expect(inline.body.value).toBe(inline.declaration.syntax.arguments[1]);
  expect(ClassHydration.methodAt(file.indexes.classes, null, source.indexOf('print "$1"'))).toBe(
    block,
  );
  expect(
    ClassHydration.methodAt(file.indexes.classes, null, source.indexOf('z.cls.method.defined')),
  ).toBeNull();
}

function rehydrateAst() {
  const parsed = Parser.parse(Lexer.tokenize(source, { sourceFile: 'x' }).tokens, {
    sourceFile: 'x',
    path: 'x',
  });
  const ast = hydrateAst({ ast: parsed.ast, source });

  expect(
    findAll(parsed.ast, 'simpleCommand').map(ClassHydration.informationOf).filter(Boolean),
  ).toEqual([]);
  expect(hydrateAst({ ast, source })).toEqual(ast);
  expect(ClassHydration.fromAst(ast).definitions).toHaveLength(1);
}

function distinguishIncompleteClass() {
  const incomplete = fixture(
    ['z.cls.draw Open', '  z.cls.method run', '    print "$1"', ''].join('\n'),
  );

  expect(incomplete.indexes.classes.definitions[0]).toMatchObject({
    name: 'Open',
    state: 'incomplete',
  });
  expect(incomplete.indexes.classes.definitions[0].methods[0].body).toMatchObject({
    kind: 'block',
    end: null,
  });
  const aborted = fixture(
    ['z.cls.draw Discarded', '  z.cls.attr count default=0', '  z.cls.abort', ''].join('\n'),
  );

  expect(aborted.indexes.classes.definitions[0]).toMatchObject({
    name: 'Discarded',
    state: 'aborted',
  });
}

function ignoreText() {
  const file = fixture(
    '# z.cls.draw Comment\nprint "z.cls.draw String"\ncommand z.cls.draw External\nbuiltin z.cls.new Counter object\n',
  );

  expect(file.indexes.classes.definitions).toEqual([]);
  expect(file.indexes.classes.instances).toEqual([]);
}

function isolateFunctionClasses() {
  const text = [
    'load() {',
    '  z.cls.draw Counter',
    '    z.cls.attr count default=0',
    '    z.cls.method increment',
    '      (( ++count ))',
    '      print "$1"',
    '    z.cls.method.defined',
    '    z.cls.method value \'"$self.count.get"\'',
    '    z.cls.drew',
    '}',
    '',
  ].join('\n');
  const file = fixture(text);
  const owner = file.indexes.definitions.find((fn) =>
    fn.syntax.header.names.some((word) => word.raw === 'load'),
  );

  expect(file.indexes.classes.definitions[0].scope).toBe(owner);
  expect(
    owner && ClassHydration.methodAt(file.indexes.classes, owner, text.indexOf('print "$1"'))?.name,
  ).toBe('increment');
  expect(
    ClassHydration.methodAt(file.indexes.classes, null, text.indexOf('print "$1"')),
  ).toBeNull();
}

function ignoreFunctionEnd() {
  const file = fixture(
    source.replace(
      '(( ++count ))',
      'helper() { z.cls.method.defined }\n    print "z.cls.method.defined"',
    ),
  );

  expect(file.indexes.classes.definitions[0].methods.map((method) => method.name)).toEqual([
    'increment',
    'value',
  ]);
}

function bindMethodInstance() {
  const file = fixture(source.replace('(( ++count ))', 'z.cls.new Other nested'));
  const binding = file.indexes.classes.instances.find((instance) => instance.name === 'nested');

  expect(binding?.scope.kind).toBe('classMethod');

  if (binding?.scope.kind !== 'classMethod') {
    throw new Error('Expected a method scope');
  }

  expect(binding.scope.declaration).toBe(
    file.indexes.classes.definitions[0].methods[0].declaration,
  );
}

function isolateNestedClass() {
  const text = [
    'z.cls.draw Outer',
    '  helper() {',
    '    z.cls.draw Inner',
    '      z.cls.drew',
    '  }',
    '  z.cls.drew',
    '',
  ].join('\n');
  const file = fixture(text);

  expect(file.indexes.classes.definitions.map((definition) => definition.name)).toEqual([
    'Outer',
    'Inner',
  ]);
  expect(
    file.indexes.classes.definitions.find((definition) => definition.name === 'Inner')?.scope,
  ).toBe(file.indexes.definitions[0]);
}

function resolveDefaultName() {
  const text = [
    'z.cls.draw BusinessValue',
    '  z.cls.attr default default=0',
    '  z.cls.drew',
    '',
  ].join('\n');
  const file = fixture(text);
  const attribute = file.indexes.classes.definitions[0].attributes[0];

  expect(attribute.name).toBe('default');
  expect(attribute.nameNode).toBe(attribute.declaration.syntax.arguments[0]);
  expect(attribute.defaultValue).toBe(attribute.declaration.syntax.arguments[1]);
  expect(
    text.slice(attribute.defaultValueRange.start.offset, attribute.defaultValueRange.end.offset),
  ).toBe('0');
}

function allowLeadingDefault() {
  const file = fixture(
    ['z.cls.draw Reversed', '  z.cls.attr default=0 price', '  z.cls.drew', ''].join('\n'),
  );
  const attribute = file.indexes.classes.definitions[0].attributes[0];

  expect(attribute.name).toBe('price');
  expect(attribute.nameNode).toBe(attribute.declaration.syntax.arguments[1]);
  expect(attribute.defaultValue).toBe(attribute.declaration.syntax.arguments[0]);
  expect(attribute.defaultValueRange.start.offset).toBe(
    attribute.defaultValue.range.start.offset + 'default='.length,
  );
}

function retainEmptyValue() {
  const file = fixture(
    ['z.cls.draw EmptyDefault', '  z.cls.attr value default=', '  z.cls.drew', ''].join('\n'),
  );
  const attribute = file.indexes.classes.definitions[0].attributes[0];

  expect(file.indexes.classes.definitions[0].state).toBe('published');
  expect(attribute.defaultValue.raw).toBe('default=');
  expect(attribute.defaultValueRange).toEqual({
    start: attribute.defaultValue.range.end,
    end: attribute.defaultValue.range.end,
  });
}

function retainQuotedEmptyValue() {
  const file = fixture(
    ['z.cls.draw QuotedEmpty', '  z.cls.attr value default=""', '  z.cls.drew', ''].join('\n'),
  );
  const attribute = file.indexes.classes.definitions[0].attributes[0];

  expect(attribute.defaultValue).toBe(attribute.declaration.syntax.arguments[1]);
  expect(attribute.defaultValueRange).toEqual({
    start: attribute.defaultValue.range.end,
    end: attribute.defaultValue.range.end,
  });
}

function locateJapaneseDefault() {
  const text = [
    'z.cls.draw QuotedDefault',
    '  z.cls.attr label default="日本語の値"',
    '  z.cls.drew',
    '',
  ].join('\n');
  const file = fixture(text);
  const attribute = file.indexes.classes.definitions[0].attributes[0];

  expect(attribute.defaultValue).toBe(attribute.declaration.syntax.arguments[1]);
  expect(attribute.defaultValueRange.start).toEqual({
    offset: text.indexOf('日本語の値'),
    line: 1,
    character: '  z.cls.attr label default="'.length,
  });
  expect(
    text.slice(attribute.defaultValueRange.start.offset, attribute.defaultValueRange.end.offset),
  ).toBe('日本語の値');
}

function locateQuotedArgument() {
  const text = [
    'z.cls.draw QuotedArgument',
    "  z.cls.attr value 'default=two words'",
    '  z.cls.drew',
    '',
  ].join('\n');
  const file = fixture(text);
  const attribute = file.indexes.classes.definitions[0].attributes[0];

  expect(attribute.defaultValue).toBe(attribute.declaration.syntax.arguments[1]);
  expect(
    text.slice(attribute.defaultValueRange.start.offset, attribute.defaultValueRange.end.offset),
  ).toBe('two words');
}

function locateExpansion() {
  const text = [
    'z.cls.draw DynamicDefault',
    '  z.cls.attr value default="$(print text)"',
    '  z.cls.drew',
    '',
  ].join('\n');
  const file = fixture(text);
  const attribute = file.indexes.classes.definitions[0].attributes[0];

  expect(attribute.defaultValue).toBe(attribute.declaration.syntax.arguments[1]);
  expect(findAll(attribute.defaultValue, 'commandSubstitution')).toHaveLength(1);
  expect(
    text.slice(attribute.defaultValueRange.start.offset, attribute.defaultValueRange.end.offset),
  ).toBe('$(print text)');
}

function rejectMissingDefault() {
  const file = fixture(
    ['z.cls.draw MissingDefault', '  z.cls.attr price', '  z.cls.drew', ''].join('\n'),
  );

  expect(file.indexes.classes.definitions[0].state).toBe('aborted');
  expect(file.indexes.classes.definitions[0].attributes).toEqual([]);
}

function rejectPositionalDefault() {
  const file = fixture(
    ['z.cls.draw PositionalDefault', '  z.cls.attr price 0', '  z.cls.drew', ''].join('\n'),
  );

  expect(file.indexes.classes.definitions[0].state).toBe('aborted');
  expect(file.indexes.classes.definitions[0].attributes).toEqual([]);
}

function rejectDuplicateDefault() {
  const file = fixture(
    [
      'z.cls.draw DuplicateDefault',
      '  z.cls.attr price default=0 default=1',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );

  expect(file.indexes.classes.definitions[0].state).toBe('aborted');
  expect(file.indexes.classes.definitions[0].attributes).toEqual([]);
}

function isolateRejectedClass() {
  const file = fixture(
    [
      'z.cls.draw Outer',
      '  z.cls.attr kept default=0',
      '  z.cls.draw Inner',
      '    z.cls.attr leaked default=1',
      '    z.cls.drew',
      '  z.cls.attr tail default=2',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );

  expect(file.indexes.classes.definitions.map((definition) => definition.name)).toEqual(['Outer']);
  expect(file.indexes.classes.definitions[0].state).toBe('published');
  expect(file.indexes.classes.definitions[0].attributes.map((attribute) => attribute.name)).toEqual(
    ['kept', 'tail'],
  );
}

function ignoreRejectedBody() {
  const file = fixture(
    [
      'z.cls.draw Outer',
      '  z.cls.draw Rejected',
      '    z.cls.method run',
      '      z.cls.draw Business',
      '      z.cls.drew',
      '      z.cls.abort',
      '    z.cls.method.defined',
      '    z.cls.abort',
      '    z.cls.drew',
      '  z.cls.attr kept default=0',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );

  expect(file.indexes.classes.definitions.map((definition) => definition.name)).toEqual(['Outer']);
  expect(file.indexes.classes.definitions[0].state).toBe('published');
  expect(file.indexes.classes.definitions[0].attributes.map((attribute) => attribute.name)).toEqual(
    ['kept'],
  );
}

function isolateRejectedScopes() {
  const file = fixture(
    [
      'z.cls.draw Outer',
      '  z.cls.draw Rejected',
      '    helper() { z.cls.draw Hidden; z.cls.drew }',
      '    z.cls.attr ignored default="$(z.cls.drew)"',
      '    z.cls.drew',
      '  z.cls.attr kept default=0',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );

  expect(file.indexes.classes.definitions.map((definition) => definition.name)).toEqual(['Outer']);
  expect(file.indexes.classes.definitions[0].attributes.map((attribute) => attribute.name)).toEqual(
    ['kept'],
  );
  expect(
    file.indexes.definitions.flatMap((fn) => fn.syntax.header.names.map((word) => word.raw)),
  ).toContain('helper');
}

function retainPublishedClass() {
  const file = fixture(
    [
      'z.cls.draw Duplicate',
      '  z.cls.attr first default=0',
      '  z.cls.drew',
      'z.cls.draw Duplicate',
      '  z.cls.attr leaked default=1',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );

  expect(file.indexes.classes.definitions).toHaveLength(1);
  expect(file.indexes.classes.definitions[0].attributes.map((attribute) => attribute.name)).toEqual(
    ['first'],
  );
}

function ignoreDrawInBody() {
  const text = [
    'z.cls.draw MethodMarkers',
    '  z.cls.method run',
    '    z.cls.draw Business',
    '    z.cls.drew',
    '  z.cls.method.defined',
    '  z.cls.drew',
    '',
  ].join('\n');
  const file = fixture(text);
  const method = file.indexes.classes.definitions[0].methods[0];

  expect(file.indexes.classes.definitions[0].state).toBe('published');
  expect(method.body.kind).toBe('block');

  if (method.body.kind !== 'block') {
    throw new Error('Expected a block method');
  }

  expect(text.slice(method.body.range.start.offset, method.body.range.end.offset)).toContain(
    'z.cls.drew',
  );
  expect(method.body.end?.start.offset).toBe(text.indexOf('z.cls.method.defined'));
}

function ignoreChainedEnd() {
  const text = [
    'z.cls.draw MethodBoundary',
    '  z.cls.method run',
    '    true && z.cls.method.defined',
    '    print value | z.cls.method.defined',
    '    z.cls.method.defined &',
    '    print tail',
    '  z.cls.method.defined',
    '  z.cls.drew',
    '',
  ].join('\n');
  const file = fixture(text);
  const method = file.indexes.classes.definitions[0].methods[0];

  expect(method.body.kind).toBe('block');

  if (method.body.kind !== 'block') {
    throw new Error('Expected a block method');
  }

  expect(method.body.end?.start.offset).toBe(text.lastIndexOf('z.cls.method.defined'));
  expect(ClassHydration.methodAt(file.indexes.classes, null, text.indexOf('print tail'))).toBe(
    method,
  );
}

function collectGroupedAttribute() {
  const file = fixture(
    ['z.cls.draw Grouped; {', '  z.cls.attr price default=0', '  z.cls.drew', '}', ''].join('\n'),
  );

  expect(file.indexes.classes.definitions[0].state).toBe('published');
  expect(file.indexes.classes.definitions[0].attributes.map((attribute) => attribute.name)).toEqual(
    ['price'],
  );
}
