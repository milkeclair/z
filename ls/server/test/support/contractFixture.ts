import { TextDocument } from 'vscode-languageserver-textdocument';
import { analyzeFixture, type DiagnosticState } from './analyzeFixture';
import { createDiagnosticFixture } from './diagnosticFixture';

function messages(revision: DiagnosticState, uri: string): string[] {
  return revision.diagnostics.files.get(uri)?.items.map((item) => item.message) ?? [];
}

export function contractFixture() {
  const fixture = createDiagnosticFixture({ definitionFile: 'definitions.zsh', zshrc: '' });

  const original =
    '# Original docs\n# $1: first\n# $2: second\ngreet() { print "$1" "$2" }\nsecond() { : }\n';

  function refreshDefinition({
    project,
    text,
    previous = project,
    version = 1,
  }: {
    readonly project: ReturnType<typeof fixture.prepare>;
    readonly text: string;
    readonly previous?: DiagnosticState;
    readonly version?: number;
  }) {
    const changed = TextDocument.create(project.definitionUri, 'shellscript', version, text);

    return analyzeFixture({
      projectRoot: project.root,
      documents: [project.textDocument, changed],
      environment: fixture.environment(),
      previous,
    });
  }

  return { fixture, original, refreshDefinition, messages };
}
