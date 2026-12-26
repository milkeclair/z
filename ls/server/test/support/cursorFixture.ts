import { refreshFunctionSnapshot } from '../../src/refreshFunctions/main';
import { markedDocument } from './markedDocument';

/** プロジェクト外で開いた文書の索引とカーソル座標を、同じ文書から用意する。 */
export function cursorFixture(source: string, uri = 'file:///fixture.zsh') {
  const { document, offset } = markedDocument(source, uri);
  const snapshot = refreshFunctionSnapshot({ projectRoot: '', documents: [document] });

  return { documents: snapshot.documents, document, offset };
}
