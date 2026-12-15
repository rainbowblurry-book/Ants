/** The build id stored with a match save and shown in Settings and on Title: the commit in CI, else "dev". */
export function buildId(): string {
  return String(import.meta.env.VITE_BUILD_ID ?? 'dev');
}
