const BLOCKING_DIALOG_OVERLAY_SELECTOR = [
  '[data-slot="dialog-overlay"]',
  '[data-slot="alert-dialog-overlay"]',
  '[data-slot="drawer-overlay"]',
].join(', ')

export function hasBlockingDialogOpen() {
  if (typeof document === 'undefined') {
    return false
  }

  return document.querySelector(BLOCKING_DIALOG_OVERLAY_SELECTOR) !== null
}
