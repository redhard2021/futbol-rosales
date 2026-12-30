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
export const formats = [5, 7, 8, 11] as const;
export type Size = (typeof formats)[number];
const validSize = (n: unknown): n is Size => formats.some((size) => size === n);
export type State = {
  size?: Size;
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
  t.every(
    (x) => Array.isArray(x) && x.length === t[0].length && validSize(x.length),
  ) &&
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
  const n = players.length / 2;
  if (!roster(players) || !validSize(n))
    throw Error(
      "Se necesitan 10, 14, 16 o 22 jugadores distintos con puntajes del 1 al 10.",
    );
  const sum = total(players);
  const previousSide = previous?.find((team) =>
    team.some((p) => p.id === players[0].id),
  );
  const old =
    previousSide?.length === n
      ? players.reduce(
          (mask, p, i) =>
            previousSide.some((x) => x.id === p.id) ? mask | (1 << i) : mask,
          0,
        )
      : 0;
  // Pin player 0 to avoid mirrored partitions. Keep only one uniform sample per
  // difference, even with 352,716 possible 11v11 splits.
  const counts = new Uint32Array(10 * n + 1),
    samples = new Uint32Array(counts.length);
  let best = Infinity,
    oldDelta = Infinity;
  function visit(start: number, left: number, mask: number, points: number) {
    if (left === 0) {
      const delta = Math.abs(sum - 2 * points);
      best = Math.min(best, delta);
      if (mask === old) {
        oldDelta = delta;
        return;
      }
      if (random() * ++counts[delta] < 1) samples[delta] = mask;
      return;
    }
    for (let i = start; i <= players.length - left; i++)
      visit(i + 1, left - 1, mask | (1 << i), points + players[i].rating);
  }
  visit(1, n - 1, 1, players[0].rating);
  const weight = counts[best] + (counts[best + 2] ?? 0);
  const chosen = weight
    ? random() * weight < counts[best]
      ? samples[best]
      : samples[best + 2]
    : old;
  if (!chosen || (!weight && oldDelta > best + 2))
    throw Error("No se pudo armar el partido.");
  const a = players.filter((_, i) => chosen & (1 << i));
  const b = players.filter((_, i) => !(chosen & (1 << i)));
  return random() < 0.5 ? [a, b] : [b, a];
}
export function changeSize(s: State, size: Size): State {
  if ((s.size ?? 5) === size) return s;
  return { ...s, size, selected: s.selected.slice(0, 2 * size), teams: null };
}
export function update(s: State, players: Player[], ids: string[]): State {
  if (!roster(players)) throw Error("Plantel inválido");
  const selected = [...new Set(ids)]
    .filter((id) => players.some((p) => p.id === id))
    .slice(0, (s.size ?? 5) * 2);
  const teams =
    s.teams &&
    s.teams[0].length === (s.size ?? 5) &&
    selected.length === (s.size ?? 5) * 2 &&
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
  const size = load<Size>("size", 5, validSize);
  const players = load("players", sample, roster);
  const selected = load(
    "selected",
    players.slice(0, 2 * size).map((p) => p.id),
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
    { size, players, selected, matches, teams: teams ?? null },
    players,
    selected,
  );
  if (
    !error &&
    teams === undefined &&
    !matches.length &&
    state.selected.length === 2 * size
  )
    state.teams = balanced(called(state));
  return { state, error };
}
export function persist(s: State, set: (k: string, v: string) => void) {
  for (const key of [
    "size",
    "players",
    "selected",
    "matches",
    "teams",
  ] as const)
    set(
      "rosales-" + key,
      JSON.stringify(key === "size" ? (s.size ?? 5) : s[key]),
    );
}
