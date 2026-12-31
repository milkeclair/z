import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { analyzeFixture } from '../support/analyzeFixture';
import { codeDefinitions } from '../support/codeDefinitions';
import { markedDocument } from '../support/markedDocument';
import { projectFiles } from '../support/projectFiles';

const disk = projectFiles('z-code-provider-');

export function prepareEmbeddedRequest(
  source: string,
  {
    location = 'project',
    extraDefinitions = [],
  }: {
    readonly location?: 'project' | 'outside';
    readonly extraDefinitions?: readonly string[];
  } = {},
) {
  const root = disk.create({ 'definition.zsh': codeDefinitions + extraDefinitions.join('\n') });
  const definitionUri = pathToFileURL(path.join(root, 'definition.zsh')).href;
  const sourceFile =
    location === 'outside'
      ? path.join(path.dirname(root), `${path.basename(root)}-outside.zsh`)
      : path.join(root, 'caller.zsh');
  const { document, offset } = markedDocument(source, pathToFileURL(sourceFile).href);
  const { snapshot, diagnostics } = analyzeFixture({ projectRoot: root, documents: [document] });

  const programsFor = (uri: string) => diagnostics.files.get(uri)?.codePrograms ?? [];

  const programs = programsFor(document.uri);

  const documents = new Map([[document.uri, document]]);
  const params = { textDocument: { uri: document.uri }, position: document.positionAt(offset) };

  return {
    request: { snapshot, programs, params, documents, showPrivateFunctions: true },
    document,
    definitionUri,
    programsFor,
  };
}
