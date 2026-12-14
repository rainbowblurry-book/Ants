/** STUB: replaced at merge by the Settings/PWA branch (DR-095 install hint sheet). */
export function needsInstallHint(): boolean {
  return false;
}
export function isStandalone(): boolean {
  return false;
}
export function openInstallSheet(onClose: () => void): void {
  onClose();
}
