import { expect, test, type Browser, type Page } from "@playwright/test";
import { board, freeSlots, hint, moveCount, pushOnce, seeded, settled, waitForTurn } from "./helpers";

/**
 * iPhone 13 mini (375 × 812), eingebettet in Matchdesk: Das Spielfenster ist mit eingeblendeten Safari-Leisten
 * etwa 459 px hoch, mit ausgeblendeten etwa 578 px. In beiden Fällen muss das Spiel ohne Scrollen passen,
 * die Symbole müssen gut erkennbar bleiben, und beim Antippen und Schieben darf nichts verrutschen.
 */
const MINI = { width: 375, height: 459 };
const MINI_NO_BARS = { width: 375, height: 578 };
const EMBED = "/?embed=1&solo=easy&name=Ren%C3%A9";

async function phone(browser: Browser, viewport: { width: number; height: number }) {
  const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return { context, page, errors };
}

/** Lage von Brett, Anzeige und Knopfplatz auf dem Bildschirm, auf ganze Pixel gerundet. */
async function layout(page: Page) {
  return page.evaluate(() => {
    const box = (selector: string) => {
      const r = document.querySelector(selector)!.getBoundingClientRect();
      return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
    };
    return { board: box(".board"), display: box(".display"), slot: box(".confirm-slot"), scrollY: Math.round(scrollY) };
  });
}

/** Größe einer Zelle und welcher Anteil des Symbols von der Punkte-Plakette bedeckt ist. */
async function tileMetrics(page: Page) {
  return page.evaluate(() => {
    const cell = document.querySelector(".grid .cell")!.getBoundingClientRect();
    const tile = document.querySelector(".grid .tile")!.getBoundingClientRect();
    const badge = document.querySelector(".grid .tile-value")!.getBoundingClientRect();
    return { cell: cell.width, covered: (badge.width * badge.height) / (tile.width * tile.height) };
  });
}

for (const viewport of [MINI, MINI_NO_BARS]) {
  test(`iPhone 13 mini in Matchdesk (${viewport.height} px hoch): alles sichtbar, Symbole groß genug`, async ({ browser }) => {
    const { context, page, errors } = await phone(browser, viewport);
    await page.goto(EMBED);
    await waitForTurn(page);

    // Brett, Anzeige und Knopfplatz passen ohne Scrollen ins Spielfenster
    const wrap = await page.locator(".board-wrap").boundingBox();
    expect(wrap!.y).toBeGreaterThanOrEqual(0);
    expect(wrap!.y + wrap!.height).toBeLessThanOrEqual(viewport.height);

    // Steine mindestens 34 px breit, die Zahl verdeckt höchstens ein Fünftel des Symbols
    const tiles = await tileMetrics(page);
    expect(tiles.cell).toBeGreaterThanOrEqual(34);
    expect(tiles.covered).toBeLessThanOrEqual(0.2);
    await context.close();
    expect(errors).toEqual([]);
  });
}

test("iPhone 13 mini in Matchdesk: Antippen und Schieben verschieben nichts, Partie per Finger bis zum Ende", async ({ browser }) => {
  test.setTimeout(240_000);
  const { context, page, errors } = await phone(browser, MINI);
  await page.goto(EMBED);
  await waitForTurn(page);
  const before = await layout(page);

  // Antippen zeigt die Vorschau und den Knopf, ohne dass Brett oder Anzeige springen
  const slot = freeSlots(page).nth(2);
  await slot.tap();
  await expect(slot).toHaveClass(/active/);
  const confirm = page.getByRole("button", { name: /schieben$/ });
  await expect(confirm).toBeVisible();
  expect(await layout(page)).toEqual(before);

  // Der Stein am Finger taucht direkt an der Einschubstelle auf, ohne quer über das Brett zu gleiten
  const carrier = await page.getByTestId("carrier").boundingBox();
  const target = await slot.boundingBox();
  expect(Math.abs(carrier!.x + carrier!.width / 2 - (target!.x + target!.width / 2))).toBeLessThan(2);
  expect(Math.abs(carrier!.y + carrier!.height / 2 - (target!.y + target!.height / 2))).toBeLessThan(2);

  // Schieben: Knopf verschwindet, Hinweis steht am selben Platz, nichts verrutscht
  const moves = await moveCount(page);
  await confirm.tap();
  await settled(page, moves);
  expect(await layout(page)).toEqual(before);

  // Weiter per Finger bis zum Ende; nach jedem Zug liegt alles noch an seinem Platz
  const rnd = seeded(13);
  let turns = 0;
  for (; turns < 80; turns++) {
    if (!(await waitForTurn(page, 30_000))) break;
    expect(await layout(page)).toEqual(before);
    await pushOnce(page, { random: rnd, touch: true });
  }
  expect(turns).toBeLessThan(80);
  await expect(hint(page)).toHaveText("Partie vorbei.");
  await expect(board(page)).toHaveAttribute("data-phase", "over");
  await expect(page.locator(".celebration")).toHaveCount(1);
  expect(await layout(page)).toEqual(before);
  await context.close();
  expect(errors).toEqual([]);
});

test("Bildrate-Anzeige lässt sich mit ?fps=1 einschalten", async ({ browser }) => {
  const { context, page, errors } = await phone(browser, MINI);
  await page.goto(EMBED);
  await expect(page.getByTestId("fps-meter")).toHaveCount(0);
  await page.goto(`${EMBED}&fps=1`);
  await expect(page.getByTestId("fps-meter")).toContainText(/\d+ fps · Ruckler \d+ · max \d+ ms/);
  await pushOnce(page, { pick: (await freeSlots(page).first().getAttribute("data-move"))!, touch: true });
  await context.close();
  expect(errors).toEqual([]);
});
