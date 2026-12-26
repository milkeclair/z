import type { ResolutionContext } from '../../src/diagnostics/resolutionContext';
import { declarationFixture } from './declarationFixture';

/** プロジェクトの宣言やシェル環境の取得に依存しない関数解決の入力。 */
export function isolatedResolutionContext(): ResolutionContext {
  return {
    declarations: declarationFixture(),
    environment: { kind: 'unavailable', reason: 'not-started' },
    projectRoot: '',
  };
}
