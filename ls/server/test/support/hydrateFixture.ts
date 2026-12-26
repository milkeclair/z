import { hydrateZshFile } from '../../src/zshHydrator/fileHydration';

/** 単独のテスト文書を、同じソース名とファイル名で実際に解析・hydrationする。 */
export function hydrateFixture({
  file,
  content,
  options,
}: Omit<Parameters<typeof hydrateZshFile>[0], 'sourceFile'>) {
  return hydrateZshFile({ sourceFile: file, file, content, options });
}
