import { test, expect, type Page } from "@playwright/test";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const draw = (page: Page) => button(page, "Volver a sortear").click();
async function visit(page: Page, agent: string, installed = false) {
  await page.addInitScript(
    ({ agent, installed }) => {
      Object.defineProperties(navigator, {
        userAgent: { value: agent },
        standalone: { value: installed },
      });
      window.addEventListener(
        "beforeinstallprompt",
        (e) => {
          if (e.isTrusted) {
            e.preventDefault();
            e.stopImmediatePropagation();
          }
        },
        true,
      );
    },
    { agent, installed },
  );
  await page.goto("/");
}
for (const device of ["iPhone", "Android"]) {
  test(device + " · guía animada, pasos y recordatorio", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await visit(page, device);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toHaveCount(0);
    await draw(page);
    await button(page, "Ver cómo instalar").click();
    await expect(dialog).toContainText(
      device === "Android" ? "Chrome" : "Safari",
    );
    await expect(dialog).toContainText("Paso 1 de 3");
    await expect(dialog).toContainText("Paso 2 de 3", { timeout: 7000 });
    await button(page, "Pausar guía").click();
    await page.locator(".tour-step").last().click();
    await expect(dialog).toContainText("Paso 3 de 3");
    await expect(page.locator(".tour-frame b")).toHaveText(
      device === "Android" ? "Instalar" : "Agregar",
    );
    expect(
      await dialog.evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth &&
          el.scrollHeight <= el.clientHeight,
      ),
    ).toBe(true);
    await page.screenshot({ path: "test-results/" + device + ".png" });
    await button(page, "Entendido").click();
    const days = await page.evaluate(
      () =>
        (Number(localStorage.getItem("rosales-install-after")) - Date.now()) /
        86400000,
    );
    expect(days).toBeCloseTo(7, 2);
    await page.reload();
    await draw(page);
    await expect(dialog).toHaveCount(0);
    await button(page, "Instalar aplicación").click();
    await expect(dialog).toContainText("Paso 1 de 3");
    await page.keyboard.press("Escape");
    await page.evaluate(() =>
      localStorage.setItem("rosales-install-after", "1"),
    );
    await page.reload();
    await draw(page);
    await button(page, "Quizás más tarde").click();
    await draw(page);
    await expect(dialog).toHaveCount(0);
  });
}
test("Android · se consume la invitación nativa solo al tocar el botón", async ({
  page,
}) => {
  await visit(page, "Android");
  await page.evaluate(() =>
    window.dispatchEvent(
      Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
        prompt: async () => {
          document.body.dataset.prompted = "yes";
          return { outcome: "dismissed" };
        },
      }),
    ),
  );
  await draw(page);
  await expect(page.locator("body")).not.toHaveAttribute("data-prompted");
  await button(page, "Instalar ahora").click();
  await expect(page.locator("body")).toHaveAttribute("data-prompted", "yes");
  await button(page, "Instalar aplicación").click();
  await expect(page.locator(".tour")).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(button(page, "Instalar aplicación")).toHaveCount(0);
});
test("Desde Inicio no se ofrece instalar", async ({ page }) => {
  await visit(page, "iPhone", true);
  await draw(page);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(button(page, "Instalar aplicación")).toHaveCount(0);
});
test("Navegador integrado y movimiento reducido", async ({ page }) => {
  await visit(page, "iPhone Instagram");
  await button(page, "Instalar aplicación").click();
  await expect(page.getByRole("dialog")).toContainText("Abrir en Safari");
  await expect(button(page, "Copiar enlace")).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  const p = await page.context().newPage();
  await p.emulateMedia({ reducedMotion: "reduce" });
  await visit(p, "Android");
  await button(p, "Instalar aplicación").click();
  await expect(button(p, "Reproducir guía")).toBeVisible();
  await expect(p.locator(".tour-frame")).toHaveCSS("animation-name", "none");
});
