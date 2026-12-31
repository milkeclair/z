import { collectDeclarations } from '../diagnostics/declarations';
import { emptyShellEnvironment } from '../diagnostics/shellEnvironment';
import type { DiagnosticSnapshot } from './model';

export function createDiagnosticSnapshot(): DiagnosticSnapshot {
  return {
    revision: 0,
    targets: new Map(),
    context: {
      environment: emptyShellEnvironment(),
      projectRoot: '',
      declarations: collectDeclarations().symbols,
    },
    files: new Map(),
  };
}
