import test from "node:test";
import assert from "node:assert/strict";
import {
  read,
  persist,
  update,
  called,
  stats,
  balanced,
  result,
  total,
} from "../src/model.ts";
const s = read(() => null).state;
const ten = called(s);
test("Balance frente a las 252 selecciones de cinco, con 100 planteles", () => {
  for (let i = 0; i < 100; i++) {
    const ps = ten.map((p, j) => ({
      ...p,
      rating: 1 + (((i + 7) * (j + 1) ** 2 + i * j) % 10),
    }));
    const sums = [];
    function choose(start, n, sum) {
      if (!n) return sums.push(sum);
      for (let j = start; j <= 10 - n; j++)
        choose(j + 1, n - 1, sum + ps[j].rating);
    }
    choose(0, 5, 0);
    assert.equal(sums.length, 252);
    const best = Math.min(...sums.map((n) => Math.abs(total(ps) - 2 * n)));
    for (let k = 0; k < 10; k++) {
      const [a, b] = balanced(ps);
      assert.equal(a.length, 5);
      assert.equal(b.length, 5);
      assert.deepEqual(new Set([...a, ...b]), new Set(ps));
      assert.ok(Math.abs(total(a) - total(b)) <= best + 2);
    }
  }
});
test("Alterna colores y evita repetir la partición", () => {
  const a = balanced(ten, null, () => 0);
  const b = balanced(ten, null, () => 0.999);
  assert.ok(a[0].includes(ten[0]) && b[1].includes(ten[0]));
  assert.notDeepEqual(balanced(ten, a, () => 0)[0], a[0]);
});
test("Rechaza planteles inválidos", () => {
  for (const ps of [
    ten.slice(1),
    s.players,
    [...ten.slice(1), ten[1]],
    ...[-1, 0, 11, 1.5].map((rating) => [
      { ...ten[0], rating },
      ...ten.slice(1),
    ]),
  ])
    assert.throws(() => balanced(ps));
});
test("Convocatoria limpia, bajas y cambios de puntaje", () => {
  assert.deepEqual(
    update(s, s.players, ["xxx", ...s.selected, ...s.selected, "11"]).selected,
    s.selected,
  );
  assert.equal(update(s, s.players.slice(1), s.selected).teams, null);
  assert.equal(
    update(
      s,
      s.players.map((p, i) => (i ? p : { ...p, rating: 1 })),
      s.selected,
    ).teams,
    null,
  );
  assert.deepEqual(
    update(s, s.players.slice(0, 10), s.selected).teams,
    s.teams,
  );
});
test("Resultados válidos, estadísticas e instantáneas", () => {
  for (const g of ["", "-1", "1.2", "100", "1e1", " "])
    assert.throws(() => result(s, g, "0", "1", ""));
  const saved = result(s, "0", "0", "1", "2026-01-01");
  assert.equal(saved.teams, null);
  assert.throws(() => result(saved, "0", "0", "2", ""));
  assert.notEqual(saved.matches[0].a[0], s.teams[0][0]);
  assert.deepEqual(
    stats([
      ...saved.matches,
      ...result(s, "2", "1", "2", "").matches,
      ...result(s, "0", "2", "3", "").matches,
    ]),
    [3, 1, 1, 1],
  );
});
test("Persistencia, formato anterior, datos corruptos y almacenamiento bloqueado", () => {
  const map = new Map();
  persist(result(s, "2", "1", "x", "1/2/2026"), (k, v) => map.set(k, v));
  map.delete("rosales-teams");
  assert.equal(
    read((k) => map.get(k) ?? null).state.matches[0].date,
    "1/2/2026",
  );
  assert.ok(read(() => "{").error);
  assert.ok(
    read(() => {
      throw Error();
    }).error,
  );
});
