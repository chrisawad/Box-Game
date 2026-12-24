import { expect, test } from "@playwright/test";

test("rotating setup keeps one size selector, its heading level and focus", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");
  const more = page.getByRole("button", { name: "More columns" });
  await more.focus();
  for (const [width, height, level] of [[568, 320, 2], [390, 844, 3]]) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole("heading", { name: "Board size", level })).toBeVisible();
    await expect(more).toBeFocused();
    await expect(page.locator(".board-options")).toHaveCount(1);
    await page.keyboard.press("Enter");
    await expect(page.locator(".field-head")).toContainText(level === 2 ? "20 boxes" : "24 boxes");
    await expect(more).toBeFocused();
  }
});

test("rotate an active match and play the bottom edge without scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");
  await expect(page.getByRole("dialog", { name: "Install Boxes" })).toBeHidden();
  await page.getByRole("button", { name: "Local", exact: true }).click();
  await page.getByRole("button", { name: "Start game" }).click();
  for (const [width, height] of [[844, 390], [667, 375], [568, 320]]) {
    await page.setViewportSize({ width, height });
    for (const selector of ["header", ".scores", ".turn", ".board-shell", ".progress-row", "[data-action=exit]"]) {
      await expect(page.locator(selector)).toBeInViewport({ ratio: 1 });
    }
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  const hit = await page.locator('[data-edge="h_4_3"]').boundingBox();
  expect(hit!.height).toBeGreaterThanOrEqual(40);
  const missed = await page.locator(".edge").evaluateAll(edges => edges.flatMap(edge => {
    const { x, y, width, height } = edge.getBoundingClientRect();
    const across = edge.classList.contains("horizontal");
    const probes = [[0.1, 0.5], [0.9, 0.5], [0.5, 0.12], [0.5, 0.88]];
    return probes.filter(([along, offset]) => document.elementFromPoint(
      x + width * (across ? along : offset), y + height * (across ? offset : along),
    ) !== edge).map(() => edge.getAttribute("data-edge"));
  }));
  expect(missed).toEqual([]);
  await page.locator('[data-edge="h_4_3"]').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('[data-edge="h_4_3"]')).toHaveClass(/owned/);
  await expect(page.locator(".progress-row")).toContainText("1 / 40 lines");
});

for (const [columns, rows] of [[2, 10], [10, 2]]) {
  test(`a ${columns} × ${rows} board keeps square cells in landscape`, async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
    await page.goto("./");
    for (const [dimension, size] of [["columns", columns], ["rows", rows]] as const) {
      const button = page.getByRole("button", { name: (size > 4 ? "More " : "Fewer ") + dimension });
      for (let step = 0; step < Math.abs(size - 4); step++) await button.click();
    }
    await page.getByRole("button", { name: "Start game" }).click();
    await page.setViewportSize({ width: 740, height: 320 });
    await expect(page.locator(".board-shell")).toBeInViewport({ ratio: 1 });
    const board = (await page.locator(".board").boundingBox())!;
    expect(board.width / columns).toBeGreaterThan(12);
    expect(board.width / columns).toBeCloseTo(board.height / rows, 1);
  });
}
