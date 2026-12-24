/** Tiny in-memory stand-in for the parts of supabase-js the runners use, including unique keys. */
export function fakeDb(tables, uniques = {}) {
  let n = 0;
  return {
    from(name) {
      const rows = (tables[name] ??= []);
      const filters = [];
      let op = 'select', body, one = false, maybe = false;
      const run = () => {
        if (op === 'insert') {
          const clash = (uniques[name] ?? []).length && rows.some((r) => uniques[name].every((k) => r[k] === body[k]));
          if (clash) return { data: null, error: { code: '23505', message: 'duplicate' } };
          const row = { id: `${name}-${++n}`, status: name === 'bill_reminders' ? 'sending' : 'publishing', updated_at: new Date().toISOString(), ...body };
          rows.push(row);
          return { data: one ? { ...row } : [{ ...row }], error: null };
        }
        const hit = rows.filter((r) => filters.every((f) => f(r)));
        if (op === 'update') hit.forEach((r) => Object.assign(r, body));
        const data = hit.map((r) => ({ ...r }));
        return { data: one || maybe ? data[0] ?? null : data, error: null };
      };
      const q = {
        select: () => q, order: () => q, limit: () => q,
        insert: (b) => ((op = 'insert'), (body = b), q),
        update: (b) => ((op = 'update'), (body = b), q),
        eq: (k, v) => (filters.push((r) => r[k] === v), q),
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
