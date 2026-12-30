import { test, expect } from "@playwright/test";

// Exercise the same anonymous path as production, with Supabase configured
// but no session. The demo build uses a different storage layout.
test.use({ baseURL: "http://127.0.0.1:4187" });
for (const legacy of [false, true]) {
  test(
    legacy
      ? "Plantel local anterior sin formato"
      : "Primer uso local sin cuenta",
    async ({ page }) => {
      const requests: string[] = [];
      await page.route("https://test.supabase.co/**", (route) => {
        requests.push(route.request().url());
        return route.abort();
      });
      await page.goto("/");
      await expect(page.getByText("Modo local")).toBeVisible();
      if (legacy) {
        await page.evaluate(() =>
          localStorage.setItem(
            "rosales-device-v2",
            JSON.stringify({
              players: [{ id: "original", name: "Anterior", rating: 8 }],
              selected: ["original"],
              matches: [],
              teams: null,
            }),
          ),
        );
        await page.reload();
      }
      const button = (name: string) =>
        page.getByRole("button", { name, exact: true });
      const player = page.getByRole("checkbox", { name: "Nuevo" });
      await expect(button("5v5")).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("alert")).toHaveCount(0);
      await button("Jugadores").click();
      await expect(page.getByRole("checkbox")).toHaveCount(legacy ? 1 : 0);
      await button("Agregar").click();
      await page.getByLabel("Nombre", { exact: true }).fill("Nuevo");
      await button("Guardar").click();
      await player.check();
      await page.getByLabel("Puntaje de Nuevo").selectOption("9");
      await page.reload();
      await button("Jugadores").click();
      await expect(player).toBeChecked();
      await expect(page.getByLabel("Puntaje de Nuevo")).toHaveValue("9");
      if (legacy)
        await expect(
          page.getByRole("checkbox", { name: "Anterior" }),
        ).toBeChecked();
      await button("Sorteo").click();
      await button("7v7").click();
      await page.reload();
      await expect(button("7v7")).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("alert")).toHaveCount(0);
      expect(requests).toEqual([]);
    },
  );
}
