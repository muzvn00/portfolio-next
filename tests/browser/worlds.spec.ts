import { test, expect, type Page } from "@playwright/test";

/**
 * Drawing without a graphics card is slow, so everything here may take long.
 * Tests tagged @gpu enter a world: too slow there, so CI leaves them out.
 */
test.setTimeout(240_000);

const worlds = (page: Page) => page.locator(".worlds");

async function open(page: Page) {
  await page.goto("/");
  await expect(worlds(page)).toHaveAttribute("data-dawn", "rise", {
    timeout: 90_000,
  });
}
async function enter(page: Page, id: "anas" | "muzvn00") {
  await page.locator(`.worlds-door-${id}`).click();
  await expect(worlds(page)).toHaveAttribute("data-stage", id, {
    timeout: 90_000,
  });
  await expect(worlds(page)).not.toHaveAttribute("data-leaving", {
    timeout: 90_000,
  });
}
/** Walks to the guide beside the phone box and says so. */
async function callHim(page: Page) {
  const contact = page
    .getByRole("navigation", { name: "Villages" })
    .getByRole("button", { name: "Contact" });
  const call = page.getByRole("button", { name: "I will call him" });
  // Asked again if the visitor was not free to walk yet.
  await expect(async () => {
    await contact.click();
    await expect(call).toBeVisible({ timeout: 40_000 });
  }).toPass({ timeout: 150_000 });
  await call.click();
  return call;
}

test("the page can be zoomed in front of the holes", async ({ page }) => {
  await open(page);
  const blocked = await page.locator(".worlds canvas").evaluate((canvas) =>
    [true, false].map((ctrlKey) => {
      const wheel = new WheelEvent("wheel", {
        deltaY: 10,
        ctrlKey,
        bubbles: true,
        cancelable: true,
      });
      canvas.dispatchEvent(wheel);
      return wheel.defaultPrevented;
    })
  );
  expect(blocked).toEqual([false, true]);
});

test(
  "a file that fails once can be asked for again",
  { tag: "@gpu" },
  async ({ page }) => {
    await page.route(
      /worlds\/visitor\.glb/,
      (route) => route.abort("connectionreset"),
      { times: 1 }
    );
    await open(page);
    await page.locator(".worlds-door-anas").click();
    await page
      .getByRole("button", { name: "Try again" })
      .click({ timeout: 90_000 });
    await expect(worlds(page)).toHaveAttribute("data-dawn", "rise", {
      timeout: 90_000,
    });
    await enter(page, "anas");
  }
);

test(
  "a message to Muzvn00 survives a closed panel",
  { tag: "@gpu" },
  async ({ page }) => {
    await open(page);
    await enter(page, "muzvn00");
    await callHim(page);
    const panel = page.locator(".worlds-panel");
    const message = page.getByLabel("After the tone");
    await message.fill("A message that takes a while to write.");
    expect(
      await panel.evaluate((el) => el.scrollWidth - el.clientWidth),
      "nothing scrolls sideways"
    ).toBe(0);
    await message.press("Escape");
    await expect(panel).toBeHidden();
    await page.keyboard.press("e");
    await expect(message).toHaveValue("A message that takes a while to write.");
  }
);

test(
  "a call that is not taken leaves nothing open",
  { tag: "@gpu" },
  async ({ page }) => {
    await open(page);
    await enter(page, "muzvn00");
    const call = await callHim(page);
    await expect(call).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(worlds(page)).toHaveAttribute("data-stage", "gate", {
      timeout: 90_000,
    });
    await page.waitForTimeout(2000);
    await expect(worlds(page)).not.toHaveAttribute("data-focus");
  }
);
