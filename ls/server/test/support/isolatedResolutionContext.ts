import { emptyDeclarations } from '../../src/diagnostics/declarations';
import { emptyShellEnvironment } from '../../src/diagnostics/shellEnvironment';

/** プロジェクトの宣言やシェル環境の取得に依存しない関数解決の入力。 */
export function isolatedResolutionContext() {
  return {
    declarations: emptyDeclarations(),
    environment: emptyShellEnvironment(),
    projectRoot: '',
  };
}
