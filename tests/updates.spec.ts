import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";

test("Actualización automática, edición pendiente y datos offline", async ({
  page,
  context,
}) => {
  const original = readFileSync("dist/sw.js", "utf8").match(
    /rosales-app-[a-f0-9]{16}/,
  )![0];
  const next = "rosales-app-0000000000000002";
  const last = "rosales-app-0000000000000003";
  let release = original;
  const server = createServer((req, res) => {
    const path = req.url === "/" ? "/index.html" : req.url!;
    const type = path.endsWith(".js")
      ? "text/javascript"
      : path.endsWith(".css")
        ? "text/css"
        : path.endsWith(".html")
          ? "text/html"
          : "application/octet-stream";
    try {
      const file = readFileSync("dist" + path);
      res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" });
      res.end(
        ["/sw.js", "/index.html"].includes(path)
          ? file.toString().replaceAll(original, release)
          : file,
      );
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await page.goto(
      "http://127.0.0.1:" + (server.address() as AddressInfo).port,
    );
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const saved = await page.evaluate(() =>
      localStorage.getItem("rosales-teams"),
    );
    expect(saved).toBeTruthy();
    await page.getByRole("button", { name: "Resultado" }).click();
    const goals = page.locator(".score input").first();
    await goals.fill("4");
    release = next;
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.waitForFunction(
      async (id) =>
        (await caches.keys()).includes(id) &&
        !(await caches.keys()).includes(
          document.documentElement.dataset.build!,
        ),
      next,
    );
    await expect(goals).toHaveValue("4");
    await goals.fill("");
    await page.getByRole("button", { name: "Cerrar" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-build", next);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await expect(page.locator(".team")).toHaveCount(2);
    release = last;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(page.locator("html")).toHaveAttribute("data-build", last);
    await expect(page.locator(".team")).toHaveCount(2);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-build", last);
    await expect(page.locator(".team")).toHaveCount(2);
    expect(
      await page.evaluate(() => localStorage.getItem("rosales-teams")),
    ).toBe(saved);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
