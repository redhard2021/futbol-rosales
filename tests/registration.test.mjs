import { test } from "node:test";
import assert from "node:assert/strict";
import register from "../api/register.js";
import { loginId } from "../identity.js";

test("Identificadores de usuario y correo sin mezclar cuentas", async () => {
  assert.equal(
    await loginId("  Nombre.1 "),
    "nombre.1@usuarios.rosales.invalid",
  );
  const id = await loginId("ejemplo@example.org");
  assert.equal(id, await loginId("EJEMPLO@example.org"));
  assert.match(id, /^[a-f0-9]{64}@cuentas\.rosales\.invalid$/);
  assert.notEqual(id, await loginId("ejemplo"));
});
test("El servidor rechaza registros incompletos antes de contactar a Supabase", async () => {
  for (const bad of [
    { identifier: "x" },
    { identifier: "a @b.com" },
    { identifier: "a@usuarios.rosales.invalid" },
    { password: "123" },
    { code: "1234" },
    { code: "AAA" },
    { code: null },
    { code: undefined },
  ]) {
    const req = {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: { identifier: "ejemplo", password: "test only", code: "", ...bad },
    };
    const res = {
      setHeader() {},
      status(n) {
        this.n = n;
        return this;
      },
      json() {},
    };
    await register(req, res);
    assert.equal(res.n, 400);
  }
});
