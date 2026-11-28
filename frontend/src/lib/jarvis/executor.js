// frontend/src/lib/jarvis/executor.js
// Estado de acción pendiente para confirmación de movimientos

let pendingAction = null;

export function setPendingAction(action) {
  pendingAction = action;
}

export function getPendingAction() {
  return pendingAction;
}

export function clearPendingAction() {
  pendingAction = null;
}

export function hasPendingAction() {
  return pendingAction !== null;
}