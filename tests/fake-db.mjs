/** Tiny in-memory stand-in for the parts of supabase-js the runners use, including unique keys.
 * uniques: { table: ['a', 'b'] } for one key, or { table: [['a'], ['b', 'c']] } for several.  Nulls never clash, as in Postgres.
 * End a key with { status: 'sending' } to apply it only to those rows. rpcs: { name: (args) => result } for database functions.
 * fails: { 'leads.update': error, 'rpc.name': error } to make one kind of call fail. */
export function fakeDb(tables, uniques = {}, rpcs = {}, fails = {}) {
  let n = 0;
  return {
    rpc: async (name, args) => (fails[`rpc.${name}`] ? { data: null, error: fails[`rpc.${name}`] } : { data: rpcs[name](args), error: null }),
    from(name) {
      const rows = (tables[name] ??= []);
      const filters = [];
      let op = 'select', body, one = false, maybe = false, max = Infinity;
      const orders = [];
      const run = () => {
        if (fails[`${name}.${op}`]) return { data: null, error: fails[`${name}.${op}`] };
        if (op === 'insert') {
          const keys = uniques[name] ?? [];
          const clash = (Array.isArray(keys[0]) ? keys : [keys]).some((key) => {
            const only = Object.entries(key.find((k) => typeof k === 'object') ?? {});
            const cols = key.filter((k) => typeof k === 'string');
            const applies = (r) => only.every(([k, v]) => r[k] === v);
            return cols.length && applies(body) && rows.some((r) => applies(r) && cols.every((k) => body[k] != null && r[k] === body[k]));
          });
          if (clash) return { data: null, error: { code: '23505', message: 'duplicate' } };
          const row = { id: name === 'wa_messages' ? ++n : `${name}-${++n}`, status: name === 'bill_reminders' ? 'sending' : 'publishing', updated_at: new Date().toISOString(), ...body };
          rows.push(row);
          return { data: one ? { ...row } : [{ ...row }], error: null };
        }
        const hit = rows.filter((r) => filters.every((f) => f(r)));
        if (op === 'update') hit.forEach((r) => Object.assign(r, body));
        if (op === 'delete') rows.splice(0, rows.length, ...rows.filter((r) => !hit.includes(r)));
        for (const [k, asc] of [...orders].reverse()) hit.sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * (asc ? 1 : -1));
        const data = hit.slice(0, max).map((r) => ({ ...r }));
        return { data: one || maybe ? data[0] ?? null : data, error: null };
      };
      const q = {
        select: () => q,
        order: (k, o) => (orders.push([k, o?.ascending !== false]), q),
        limit: (m) => ((max = m), q),
        delete: () => ((op = 'delete'), q),
        neq: (k, v) => (filters.push((r) => r[k] !== v), q),
        insert: (b) => ((op = 'insert'), (body = b), q),
        update: (b) => ((op = 'update'), (body = b), q),
        eq: (k, v) => (filters.push((r) => r[k] === v), q),
        is: (k, v) => (filters.push((r) => (r[k] ?? null) === v), q),
        in: (k, v) => (filters.push((r) => v.includes(r[k])), q),
        lt: (k, v) => (filters.push((r) => r[k] < v), q),
        lte: (k, v) => (filters.push((r) => r[k] <= v), q),
        gte: (k, v) => (filters.push((r) => r[k] >= v), q),
        single: () => ((one = true), q),
        maybeSingle: () => ((maybe = true), q),
        then: (ok, bad) => Promise.resolve().then(run).then(ok, bad),
      };
      return q;
    },
  };
}
