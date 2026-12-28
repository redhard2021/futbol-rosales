export type Player = { id: string; name: string; rating: number };
export type Teams = [Player[], Player[]];
export type Match = {
  id: string;
  date: string;
  a: Player[];
  b: Player[];
  goalsA: number;
  goalsB: number;
};
export type State = {
  players: Player[];
  selected: string[];
  matches: Match[];
  teams: Teams | null;
};
const sample = [
  "Juan",
  "Carlos",
  "Lucas",
  "Martín",
  "Nico",
  "Fede",
  "Tomás",
  "Santi",
  "Facu",
  "Diego",
  "Pablo",
  "Gonza",
].map((name, i) => ({
  id: String(i + 1),
  name,
  rating: [10, 9, 8, 8, 7, 7, 6, 6, 5, 4, 7, 8][i],
}));
export const total = (xs: Player[]) => xs.reduce((n, p) => n + p.rating, 0);
const player = (p: any): p is Player =>
  !!p &&
  typeof p.id === "string" &&
  !!p.id &&
  typeof p.name === "string" &&
  !!p.name.trim() &&
  Number.isInteger(p.rating) &&
  p.rating >= 1 &&
  p.rating <= 10;
const roster = (ps: any): ps is Player[] =>
  Array.isArray(ps) &&
  ps.every(player) &&
  new Set(ps.map((p) => p.id)).size === ps.length;
const pair = (t: any): t is Teams =>
  Array.isArray(t) &&
  t.length === 2 &&
  t.every((x) => Array.isArray(x) && x.length === 5) &&
  roster(t.flat());
const goal = (n: number) => Number.isSafeInteger(n) && n >= 0;
const validMatch = (m: any) =>
  m &&
  typeof m.id === "string" &&
  typeof m.date === "string" &&
  pair([m.a, m.b]) &&
  goal(m.goalsA) &&
  goal(m.goalsB);
export const called = (s: State) =>
  s.players.filter((p) => s.selected.includes(p.id));
export function balanced(
  players: Player[],
  previous: Teams | null = null,
  random = Math.random,
): Teams {
  if (!roster(players) || players.length !== 10)
    throw Error(
      "Se necesitan 10 jugadores distintos con puntajes del 1 al 10.",
    );
  const options: { a: Player[]; b: Player[]; delta: number }[] = [];
  // Fix one player to enumerate each unordered partition once.
  for (let mask = 1; mask < 1024; mask += 2) {
    const a = players.filter((_, i) => mask & (1 << i));
    if (a.length !== 5) continue;
    const b = players.filter((_, i) => !(mask & (1 << i)));
    options.push({ a, b, delta: Math.abs(total(a) - total(b)) });
  }
  const best = Math.min(...options.map((o) => o.delta));
  const shortlist = options.filter((o) => o.delta <= best + 2);
  const fresh = shortlist.filter(
    ({ a }) =>
      !previous?.some((team) =>
        team.every((p) => a.some((x) => x.id === p.id)),
      ),
  );
  const pool = fresh.length ? fresh : shortlist;
  const { a, b } = pool[Math.floor(random() * pool.length)];
  return random() < 0.5 ? [a, b] : [b, a];
}
export function update(s: State, players: Player[], ids: string[]): State {
  if (!roster(players)) throw Error("Plantel inválido");
  const selected = [...new Set(ids)]
    .filter((id) => players.some((p) => p.id === id))
    .slice(0, 10);
  const teams =
    s.teams &&
    s.teams
      .flat()
      .every(
        (x) =>
          selected.includes(x.id) &&
          players.some(
            (p) => p.id === x.id && p.rating === x.rating && p.name === x.name,
          ),
      )
      ? s.teams
      : null;
  return { ...s, players, selected, teams };
}
export function result(
  s: State,
  a: string,
  b: string,
  id: string,
  date: string,
): State {
  if (!s.teams || ![a, b].every((x) => /^\d{1,2}$/.test(x)))
    throw Error("Ingresá goles enteros de 0 a 99.");
  const [left, right] = s.teams;
  const m = {
    id,
    date,
    a: left.map((p) => ({ ...p })),
    b: right.map((p) => ({ ...p })),
    goalsA: Number(a),
    goalsB: Number(b),
  };
  return { ...s, teams: null, matches: [m, ...s.matches] };
}
export function stats(ms: Match[]) {
  const a = ms.filter((m) => m.goalsA > m.goalsB).length,
    b = ms.filter((m) => m.goalsB > m.goalsA).length;
  return [ms.length, a, b, ms.length - a - b];
}
export function read(get: (k: string) => string | null) {
  let error = false;
  function load<T>(key: string, fallback: T, valid: (v: any) => boolean): T {
    try {
      const raw = get("rosales-" + key);
      if (raw === null) return fallback;
      const v = JSON.parse(raw);
      if (valid(v)) return v;
    } catch {}
    error = true;
    return fallback;
  }
  const players = load("players", sample, roster);
  const selected = load(
    "selected",
    players.slice(0, 10).map((p) => p.id),
    Array.isArray,
  );
  const matches = load<Match[]>(
    "matches",
    [],
    (v) => Array.isArray(v) && v.every(validMatch),
  );
  const teams = load<Teams | null | undefined>(
    "teams",
    undefined,
    (v) => v === null || pair(v),
  );
  const state = update(
    { players, selected, matches, teams: teams ?? null },
    players,
    selected,
  );
  if (
    !error &&
    teams === undefined &&
    !matches.length &&
    state.selected.length === 10
  )
    state.teams = balanced(called(state));
  return { state, error };
}
export function persist(s: State, set: (k: string, v: string) => void) {
  for (const key of ["players", "selected", "matches", "teams"] as const)
    set("rosales-" + key, JSON.stringify(s[key]));
}
