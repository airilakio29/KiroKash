/**
 * Optimistic UI Mutation Helper for KampusKash
 *
 * Applies the local UI change immediately so buttons and forms feel instant,
 * then syncs to Firestore in the background. If the remote write fails,
 * automatically rolls back to the pre-mutation snapshot and notifies the user
 * via a toast callback.
 */

export function runOptimisticMutation({
  applyOptimistic,
  syncRemote,
  rollback,
  onError,
  errorMessage = 'Could not save changes to cloud. Your last change was rolled back.'
}) {
  if (typeof applyOptimistic === 'function') {
    applyOptimistic();
  }

  if (typeof syncRemote !== 'function') {
    return Promise.resolve({ ok: true, rolledBack: false });
  }

  try {
    const result = syncRemote();
    if (!result || typeof result.then !== 'function') {
      return Promise.resolve({ ok: true, rolledBack: false, value: result });
    }

    return result
      .then((value) => ({ ok: true, rolledBack: false, value }))
      .catch((err) => {
        if (typeof rollback === 'function') {
          try {
            rollback(err);
          } catch (rollbackErr) {
            console.error('[OptimisticSync] Rollback failed:', rollbackErr);
          }
        }
        if (typeof onError === 'function') {
          onError(errorMessage, err);
        }
        return { ok: false, rolledBack: true, error: err };
      });
  } catch (err) {
    if (typeof rollback === 'function') {
      try {
        rollback(err);
      } catch (rollbackErr) {
        console.error('[OptimisticSync] Sync rollback failed:', rollbackErr);
      }
    }
    if (typeof onError === 'function') {
      onError(errorMessage, err);
    }
    return Promise.resolve({ ok: false, rolledBack: true, error: err });
  }
}
