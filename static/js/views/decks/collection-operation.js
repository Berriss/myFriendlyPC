// Keep the last receipt ID even after success. Only an explicit new intent may replace it.
export function operationKey(owner, onlyMissing, copies, cloud) {
  return JSON.stringify(["hocg-batch-v1", cloud, owner, onlyMissing, copies]);
}

export async function submitOperation(key, previousId, send) {
  if (!navigator.locks) throw new Error("Se necesita un navegador con bloqueo entre pestañas.");
  return navigator.locks.request(key, async () => {
    const saved = JSON.parse(localStorage.getItem(key));
    const recover = saved && (!saved.completed || saved.id !== previousId);
    const id = recover ? saved.id : crypto.randomUUID();
    if (!recover) localStorage.setItem(key, JSON.stringify({ id, completed: false }));
    const added = await send(id);
    if (!Number.isInteger(added) || added < 0 || added > 71) throw new Error("Respuesta desconocida.");
    localStorage.setItem(key, JSON.stringify({ id, completed: true }));
    return { added, recovered: Boolean(recover) };
  });
}
