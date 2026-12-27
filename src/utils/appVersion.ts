export interface RemoteVersionPayload {
  version?: unknown;
  builtAt?: unknown;
}

export function isNewerBuildAvailable(currentBuildId: string, remoteBuildId: unknown): boolean {
  if (typeof remoteBuildId !== 'string') return false;
  const current = currentBuildId.trim();
  const remote = remoteBuildId.trim();
  if (!current || !remote || current === 'dev') return false;
  return remote !== current;
}

export function formatBuildLabel(buildId: string): string {
  const clean = buildId.trim();
  if (!clean || clean === 'dev') return 'desenvolvimento';
  return clean;
}
