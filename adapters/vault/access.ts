// Host-only API. Tool payloads cannot supply a session, grant, path or callback.
export type Right = 'read' | 'release' | 'propose' | 'review' | 'apply' | 'infer';
export type Session = Readonly<{
  actor: 'human' | 'assistant'; principal: string; destination: string;
  vault: string; purpose: string;
}>;
export type Grant = Session & {
  id: string; expires: number; revoked: boolean; rights: readonly Right[];
  scopes: readonly string[];
};
export type Access = {
  session: Session;
  current: () => Grant | undefined;
};

export function authorize(access: Access, scope: string, ...rights: Right[]) {
  const s = {...access.session};
  let id: string | undefined;
  function verify(...extra: Right[]) {
    const g = access.current();
    if (!g || !g.id || (id !== undefined && g.id !== id) || g.revoked !== false ||
        !Number.isSafeInteger(g.expires) || g.expires <= Date.now() ||
        !s.vault || !s.principal || !s.destination || !s.purpose || !['human','assistant'].includes(s.actor) ||
        (['actor','principal','destination','vault','purpose'] as const).some(k =>
          s[k] !== g[k] || s[k] !== access.session[k]) ||
        !Array.isArray(g.scopes) || !g.scopes.includes(scope) || !Array.isArray(g.rights) ||
        [...rights,...extra].some(r => !g.rights.includes(r) ||
          (s.actor !== 'human' && ['review','apply'].includes(r)))) throw Error('Access denied');
    id = g.id;
  }
  verify();
  return verify;
}

// Re-read live authority after computation. A grant replacement cannot finish
// an operation that began under a revoked grant.
export function privateAnswer<T>(access: Access, scope: string, compute: () => T) {
  const verify = authorize(access, scope, 'read', 'release');
  const result = compute();
  if (result instanceof Promise) throw Error('Expected synchronous computation');
  verify();
  return result;
}
