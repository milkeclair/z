import type { SimpleCommandSemantic, SimpleCommandSyntax } from '../../../../ast';
import { createDeclarationSemantic } from './declaration';
import { createSourceSemantic } from './source';

export function createSimpleCommandSemantic(syntax: SimpleCommandSyntax): SimpleCommandSemantic {
  const source = createSourceSemantic(syntax);

  if (source) {
    return source;
  } else {
    const declaration = createDeclarationSemantic(syntax);

    if (declaration) {
      return declaration;
    } else {
      return { role: 'normal' };
    }
  }
}
