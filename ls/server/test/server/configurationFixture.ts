import fs from 'node:fs';
import path from 'node:path';
import { expect } from 'vitest';
import {
  ConfigurationRequest,
  DidChangeConfigurationNotification,
} from 'vscode-languageserver/node';
import type { createLspClient } from './client';
import { createProjectDirectory } from './projectDirectory';

type ConfigurationResponse = unknown[] | Promise<unknown[]>;

/** 設定要求が来た時点の応答と、要求回数をテストから制御する。 */
function configurationSource(
  connection: ReturnType<typeof createLspClient>['connection'],
  {
    initial,
    expected,
  }: {
    readonly initial: ConfigurationResponse;
    readonly expected?: readonly { readonly section: string; readonly scopeUri?: string }[];
  },
) {
  const exchange: { response: ConfigurationResponse; requestCount: number } = {
    response: initial,
    requestCount: 0,
  };
  connection.onRequest(ConfigurationRequest.type, (params) => {
    if (expected) {
      expect(params.items).toEqual(expected);
    }

    exchange.requestCount += 1;

    return exchange.response;
  });

  return {
    async change(response: ConfigurationResponse, settings: unknown = null) {
      exchange.response = response;
      await connection.sendNotification(DidChangeConfigurationNotification.type, { settings });
    },
    requests() {
      return exchange.requestCount;
    },
  };
}

function configurationProject(content: string): string {
  const root = createProjectDirectory();
  fs.writeFileSync(path.join(root, 'functions.zsh'), content);

  return root;
}

export const ConfigurationFixture = { source: configurationSource, project: configurationProject };
