import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WORKSPACE_PATH,
  WORKSPACES,
  extensionWorkspaceHref,
  getWorkspaceByPath,
  matchExtensionRoute,
} from '../../src/routes/workspaces';

describe('WORKSPACES metadata contract', () => {
  it('publishes the seven frozen workspaces in order', () => {
    expect(WORKSPACES.map((workspace) => workspace.id)).toEqual([
      'overview',
      'growth',
      'releases',
      'forecasts',
      'benchmarks',
      'github',
      'insights',
    ]);
  });

  it('uses unique ids and paths that match the id', () => {
    const ids = WORKSPACES.map((workspace) => workspace.id);
    const paths = WORKSPACES.map((workspace) => workspace.path);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(paths).size).toBe(paths.length);
    for (const workspace of WORKSPACES) {
      expect(workspace.path).toBe(workspace.id);
    }
  });

  it('documents a label, icon, goal, and description for every workspace', () => {
    for (const workspace of WORKSPACES) {
      expect(workspace.label.length).toBeGreaterThan(0);
      expect(workspace.icon.length).toBeGreaterThan(0);
      expect(workspace.goal.length).toBeGreaterThan(0);
      expect(workspace.description.length).toBeGreaterThan(0);
    }
  });

  it('keeps the plural forecasts path', () => {
    expect(getWorkspaceByPath('forecasts')?.label).toBe('Forecasting');
    expect(getWorkspaceByPath('forecast')).toBeUndefined();
    expect(getWorkspaceByPath(undefined)).toBeUndefined();
  });

  it('defaults to the overview workspace', () => {
    expect(DEFAULT_WORKSPACE_PATH).toBe('overview');
    expect(getWorkspaceByPath(DEFAULT_WORKSPACE_PATH)?.id).toBe('overview');
  });
});

describe('extensionWorkspaceHref', () => {
  it('builds a workspace link from the extension id', () => {
    expect(extensionWorkspaceHref('Veverke.chatwizard', 'growth')).toBe(
      '/extension/Veverke.chatwizard/growth'
    );
  });

  it('keeps the current query string', () => {
    expect(extensionWorkspaceHref('a.b', 'releases', '?range=30d')).toBe(
      '/extension/a.b/releases?range=30d'
    );
    expect(extensionWorkspaceHref('a.b', 'releases', 'range=30d')).toBe(
      '/extension/a.b/releases?range=30d'
    );
    expect(extensionWorkspaceHref('a.b', 'releases', '')).toBe(
      '/extension/a.b/releases'
    );
  });
});

describe('matchExtensionRoute', () => {
  it('extracts the extension id and workspace path', () => {
    expect(matchExtensionRoute('/extension/Veverke.chatwizard/growth')).toEqual({
      extensionId: 'Veverke.chatwizard',
      workspacePath: 'growth',
    });
  });

  it('supports the legacy extension-only route', () => {
    expect(matchExtensionRoute('/extension/Veverke.chatwizard')).toEqual({
      extensionId: 'Veverke.chatwizard',
      workspacePath: '',
    });
    expect(matchExtensionRoute('/extension/Veverke.chatwizard/')).toEqual({
      extensionId: 'Veverke.chatwizard',
      workspacePath: '',
    });
  });

  it('returns null outside extension routes', () => {
    expect(matchExtensionRoute('/overview')).toBeNull();
    expect(matchExtensionRoute('/discover/someone')).toBeNull();
    expect(matchExtensionRoute('/')).toBeNull();
  });

  it('decodes URL-encoded ids', () => {
    expect(matchExtensionRoute('/extension/a%2Eb/overview')).toEqual({
      extensionId: 'a.b',
      workspacePath: 'overview',
    });
  });

  it('returns null for a malformed encoding', () => {
    expect(matchExtensionRoute('/extension/%E0%A4%A/overview')).toBeNull();
  });
});
