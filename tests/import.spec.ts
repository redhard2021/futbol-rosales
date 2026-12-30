import { test, expect } from "@playwright/test";
test.use({ baseURL: "http://127.0.0.1:4187" });
for (const scenario of [
  "importar",
  "omitir",
  "invitado",
  "sin datos",
  "equipo modificado",
]) {
  test("Registro e importación: " + scenario, async ({ page }) => {
    const guest = scenario === "invitado";
    const players = Array.from({ length: 14 }, (_, i) => ({
      id: String(i),
      name: "Demo" + i,
      rating: 1 + (i % 10),
    }));
    const a = players.slice(0, 7),
      b = players.slice(7);
    const local = {
      players,
      selected: players.map((p) => p.id),
      size: 7,
      teams: [a, b],
      matches: [
        { id: "m", a, b, date: new Date().toISOString(), goalsA: 3, goalsB: 2 },
      ],
    };
    const empty = { players: [], selected: [], teams: null, matches: [] };
    let row = {
      revision: scenario === "equipo modificado" ? 2 : 1,
      payload: empty,
    };
    let writes = 0;
    const user = { id: "test-admin", email: "demo@usuarios.rosales.invalid" };
    await page.route("**/api/register", (route) => {
      expect(route.request().postDataJSON().code).toBe(guest ? "ABCD" : "");
      return route.fulfill({
        status: 201,
        json: { created: true, userId: user.id },
      });
    });
    await page.route("https://test.supabase.co/**", (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (url.pathname.endsWith("/token"))
        return route.fulfill({
          json: {
            access_token: "test",
            refresh_token: "test",
            expires_in: 3600,
            user,
            token_type: "bearer",
          },
        });
      if (url.pathname.endsWith("/my_rosales_team"))
        return route.fulfill({
          json: [{ club: 1, admin: !guest, code: guest ? null : "ABCD" }],
        });
      if (req.method() === "PATCH") {
        expect(url.searchParams.get("revision")).toBe("eq.1");
        if (++writes === 1)
          return route.fulfill({ status: 403, json: { message: "test" } });
        row = { revision: 2, payload: req.postDataJSON().payload };
        return route.fulfill({ json: [row] });
      }
      return route.fulfill({ json: row });
    });
    const click = (name: string) =>
      page.getByRole("button", { name, exact: true }).click();
    await page.goto("/");
    if (scenario !== "sin datos") {
      await page.evaluate(
        (x) => localStorage.setItem("rosales-device-v2", JSON.stringify(x)),
        local,
      );
      await page.reload();
    }
    await click("Registrarme");
    await page.locator("[name=email]").fill("demo");
    await page.locator("[name=password]").fill("demo-12345");
    if (guest) await page.locator("[name=code]").fill("abcd");
    await click(guest ? "Unirme al equipo" : "Crear equipo");
    const modal = page.locator(".import-data");
    if (scenario === "importar" || scenario === "omitir") {
      await expect(modal).toContainText("14 jugadores");
      await expect(modal).toContainText("1 partido");
      expect(writes).toBe(0);
      if (scenario === "omitir") {
        await click("Empezar desde cero");
        await page.reload();
        await expect(page.getByText("Importar", { exact: true })).toBeVisible();
        await expect(modal).toHaveCount(0);
        await click("Importar");
        await page.keyboard.press("Escape");
      } else {
        await click("Sí, importar mis datos");
        await expect(modal.getByRole("alert")).toBeVisible();
        await click("Sí, importar mis datos");
        await expect(modal).toHaveCount(0);
        expect(row.payload).toEqual(local);
        await page.reload();
        await expect(page.locator(".team")).toHaveCount(2);
        await click("Historial");
        await expect(page.locator(".match")).toHaveCount(1);
      }
    } else {
      await expect(page.locator(".team-access span")).toHaveText(
        guest ? "Miembro" : "Admin",
      );
      await expect(page.getByText("Importar", { exact: true })).toHaveCount(0);
    }
    await expect(modal).toHaveCount(0);
    expect(writes).toBe(scenario === "importar" ? 2 : 0);
    if (scenario !== "sin datos")
      expect(
        await page.evaluate(() =>
          JSON.parse(localStorage.getItem("rosales-device-v2")!),
        ),
      ).toEqual(local);
  });
}
