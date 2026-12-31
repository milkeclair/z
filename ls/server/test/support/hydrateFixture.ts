import { hydrateZshFile } from '../../src/zshHydrator/fileHydration';

/** 単独のテスト文書を、指定がなければファイル名をソース名として実際に解析・hydrationする。 */
export function hydrateFixture({
  file,
  content,
  sourceFile = file,
  options,
}: Omit<Parameters<typeof hydrateZshFile>[0], 'sourceFile'> & { readonly sourceFile?: string }) {
  return hydrateZshFile({ sourceFile, file, content, options });
}
