import { test, expect } from "@playwright/test";
test("Administración, sorteo, historial y recarga offline", async ({
  page,
  context,
}) => {
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect(page.locator(".team")).toHaveCount(2);
  await page.waitForTimeout(400);
  await page.screenshot({ path: "test-results/sorteo.png", fullPage: true });
  await click("Editar");
  await page.waitForTimeout(300);
  await page.screenshot({ path: "test-results/jugadores.png", fullPage: true });
  await page.getByRole("checkbox", { name: "Juan" }).uncheck();
  await click("Agregar");
  await page.getByLabel("Nombre").fill("José");
  await click("Guardar");
  await page.getByPlaceholder("Buscar jugador...").fill("jose");
  await page.getByRole("checkbox").check();
  await page.getByLabel("Puntaje de José").selectOption("8");
  await click("Sorteo");
  await expect(page.locator(".team")).toHaveCount(0);
  await click("Sortear equipos");
  await click("Volver a sortear");
  const lineup = await page.locator(".lineup").allTextContents();
  await page.reload();
  await expect(page.locator(".lineup")).toHaveText(lineup);
  await click("Resultado");
  await page.locator(".score input").first().fill("0");
  await page.locator(".score input").last().fill("3");
  await click("Guardar partido");
  await expect(page.locator(".stats b")).toHaveText(["1", "0", "1", "0"]);
  await click("Jugadores");
  await page.getByPlaceholder("Buscar jugador...").fill("José");
  await click("Editar José");
  page.once("dialog", (d) => d.accept());
  await click("Eliminar jugador");
  await context.setOffline(true);
  await page.reload();
  await click("Historial");
  await page.locator(".match").click();
  await expect(page.locator(".lineup")).toHaveText(lineup);
  await expect(page.getByText("José")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "test-results/historial.png", fullPage: true });
});
test("Manifest, íconos y pantallas angostas", async ({ page }) => {
  await page.goto("/");
  const manifest = await (
    await page.request.get("/manifest.webmanifest")
  ).json();
  expect(manifest.display).toBe("standalone");
  for (const icon of manifest.icons)
    expect(
      (await page.request.get(icon.src)).headers()["content-type"],
    ).toContain("png");
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [390, 844],
    [430, 932],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height });
    for (const name of ["Sorteo", "Jugadores", "Historial"]) {
      await page.getByRole("button", { name, exact: true }).click();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollHeight))
        .toBe(height);
    }
  }
});

test("Chrome no informa impedimentos de instalación", async ({
  playwright,
  baseURL,
}) => {
  const context = await playwright.chromium.launchPersistentContext("", {
    channel: process.env.CHROME ? "chrome" : undefined,
    baseURL,
  });
  try {
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Page.enable");
    await page.goto("/");
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    const { installabilityErrors } = await cdp.send(
      "Page.getInstallabilityErrors",
    );
    expect(installabilityErrors).toEqual([]);
  } finally {
    await context.close();
  }
});

test("Formatos, convocatoria, tarjetas e historial para 22 jugadores", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => {
    const players = Array.from({ length: 22 }, (_, i) => ({
      id: String(i + 1),
      name: "Jugador" + (i + 1),
      rating: 1 + (i % 10),
    }));
    localStorage.setItem("rosales-players", JSON.stringify(players));
    localStorage.setItem(
      "rosales-selected",
      JSON.stringify(players.slice(0, 10).map((p) => p.id)),
    );
    localStorage.setItem("rosales-teams", "null");
  });
  await page.reload();
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  for (const size of [5, 7, 8, 11]) {
    await click(size + "v" + size);
    if (size > 5) {
      await click("Completar convocatoria");
      while (
        (await page.getByRole("checkbox", { checked: false }).count()) ||
        (await page.getByText("Siguiente ›").isEnabled())
      ) {
        if (
          await page.getByText("Listo · " + 2 * size + "/" + 2 * size).count()
        )
          break;
        const boxes = page.getByRole("checkbox", { checked: false });
        if (await boxes.count()) await boxes.first().check();
        else await click("Siguiente ›");
      }
      await click("Sorteo");
    }
    await click("Sortear equipos");
    await expect(page.locator(".lineup strong")).toHaveCount(size * 2);
    await page.reload();
    await expect(page.locator(".formats [aria-pressed=true]")).toHaveText(
      size + "v" + size,
    );
    await expect(page.locator(".lineup strong")).toHaveCount(size * 2);
    await expect(page.locator(".team")).toHaveCount(2);
    for (const [width, height] of [
      [320, 568],
      [375, 667],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollHeight))
        .toBe(height);
    }
  }
  await click("Resultado");
  await page.locator(".score input").first().fill("2");
  await page.locator(".score input").last().fill("1");
  await click("Guardar partido");
  await expect(page.locator(".match")).toContainText("11v11");
  await page.locator(".match").click();
  await expect(page.locator(".detail .lineup strong")).toHaveCount(22);
});
