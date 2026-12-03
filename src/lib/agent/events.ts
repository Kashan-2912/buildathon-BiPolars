export interface ClaimStreamEvent {
  type: "state_change" | "tool_start" | "tool_finish" | "error" | "complete";
  claim_id: string;
  state?: string;
  tool?: string;
  message?: string;
  ts: string;
}

type Listener = (evt: ClaimStreamEvent) => void;

const listenersByClaim = new Map<string, Set<Listener>>();

export function subscribeClaimEvents(
  claimId: string,
  listener: Listener
): () => void {
  let set = listenersByClaim.get(claimId);
  if (!set) {
    set = new Set();
    listenersByClaim.set(claimId, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) {
      listenersByClaim.delete(claimId);
    }
  };
}

export function emitClaimEvent(evt: ClaimStreamEvent): void {
  const set = listenersByClaim.get(evt.claim_id);
  if (!set) return;
  for (const listener of set) {
    try {
      listener(evt);
    } catch {
      // Ignore closed SSE subscriber
    }
  }
}
