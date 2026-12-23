import { expect, test, type Page } from "@playwright/test";
import { boot, NARROW, scan } from "./gate";

const SOLUTION = `def adversary(oracle) -> int:
    view = oracle.view(None)
    for index, who in enumerate(view["candidates"]):  # index 0 is C, index 1 is E
        edges = view["edges"][who]
        # You can unmask a candidate only if you know every mask it uses.
        if not all(edge in view["knownMasks"] for edge in edges):
            continue
        # broadcast = input XOR mask XOR mask, so XOR both masks away again.
        candidate_input = hex(view["broadcasts"][who])
        for edge in edges:
            candidate_input = xor(candidate_input, hex(view["knownMasks"][edge]))
        # The sender's input is the nonzero message; every other input is zero.
        sent = any(candidate_input)
        return index if sent else 1 - index
    # No candidate can be unmasked: any answer is a coin flip.
    return 0
`;

async function enter(page: Page): Promise<void> {
  await boot(page, "dark");
  await page.getByRole("tab", { name: "Challenge", exact: true }).click();
  await expect(page.locator("#challenge")).toBeVisible();
  await expect(page.locator("#student-code")).toBeVisible();
}

async function select(page: Page, id: string): Promise<void> {
  await page.locator("#student-exercise").selectOption(id);
}

async function loadWorked(page: Page): Promise<void> {
  const disclosure = page.locator("#student-worked");
  if ((await disclosure.getAttribute("open")) === null) {
    await disclosure.locator("summary").click();
  }
  await page.locator("#student-load-worked").click();
}

async function runBatch(page: Page, trials: number): Promise<number> {
  await page.locator("#student-trials").fill(String(trials));
  await page.locator("#student-run").click();
  await expect(page.locator("#student-state")).toHaveAttribute(
    "data-state",
    "complete",
    { timeout: 180_000 },
  );
  await expect(page.locator("#student-completed")).toHaveText(String(trials));
  return Number(await page.locator("#student-wins").textContent());
}

test.describe("Python Challenge", () => {
  test.setTimeout(300_000);

  test("standard identity, order, lazy runtime and legacy links remain exact", async ({
    page,
  }) => {
    const pythonRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/pyodide/"))
        pythonRequests.push(request.url());
    });
    await boot(page, "dark");
    await expect(page.locator(".cl-hero + .challenge-callout a")).toHaveText(
      "🎯 Challenge — write your own attack in Python and measure it →",
    );
    await page.locator(".challenge-callout a").click();
    expect(await page.locator("#challenge h2").count()).toBe(1);
    for (const anchor of [
      "student-adversary",
      "attack-challenge",
      "challenge",
    ]) {
      await page.goto(`#${anchor}`);
      await expect(page).toHaveURL(/#challenge$/);
      await expect(
        page.getByRole("tab", { name: "Challenge", exact: true }),
      ).toHaveAttribute("aria-selected", "true");
      await expect(page.locator("#student-code")).toBeVisible();
    }
    await expect(page.locator("#challenge h2")).toHaveText("Challenge");
    await expect(page.locator(".challenge-kind")).toHaveText("Distinguish");
    await expect(page.locator(".challenge-level")).toHaveText("Intermediate");
    await expect(page.locator("#challenge")).toHaveAttribute(
      "data-language",
      "python",
    );
    await expect(page.locator('input[name="student-language"]')).toHaveCount(0);
    await expect(page.locator("#student-code")).toHaveValue(
      /^def adversary\(oracle\) -> int:/,
    );
    expect(
      await page
        .locator("[data-challenge-part]")
        .evaluateAll((nodes) =>
          nodes.map((node) => (node as HTMLElement).dataset.challengePart),
        ),
    ).toEqual([
      "title",
      "goal",
      "intro",
      "reference",
      "editor",
      "execution",
      "results",
      "solution",
      "share",
      "kit",
    ]);
    await expect(page.locator("#student-python-kit a")).toHaveAttribute(
      "href",
      "dc-net-python-kit.zip",
    );
    expect(pythonRequests).toEqual([]);
  });

  test("worked Python attack reaches the independently derived predictions", async ({
    page,
  }) => {
    await enter(page);
    await select(page, "dc-isolating");
    await loadWorked(page);
    await expect(page.locator("#student-code")).toHaveValue(SOLUTION);
    expect(await runBatch(page, 10)).toBe(10);
    await expect(page.locator("#student-success")).toHaveAttribute(
      "data-value",
      "1",
    );

    for (const id of ["dc-observer", "dc-path"]) {
      await select(page, id);
      await page.locator("#student-code").fill(SOLUTION);
      const wins = await runBatch(page, 100);
      expect(wins, `${id} must remain consistent with chance`).toBeGreaterThan(
        29,
      );
      expect(wins, `${id} must remain consistent with chance`).toBeLessThan(71);
    }
  });

  test("edits retire results, no-op events preserve them, reruns are fresh, and duplicates are ignored", async ({
    page,
  }) => {
    await enter(page);
    await page
      .locator("#student-code")
      .fill("def adversary(oracle) -> int:\n    return 0\n");
    await page.locator("#student-trials").fill("10");
    await page.locator("#student-run").click();
    const first = await page
      .locator("#student-state")
      .getAttribute("data-run-id");
    await page.locator("#student-run").dispatchEvent("click");
    await expect(page.locator("#student-state")).toHaveAttribute(
      "data-state",
      "complete",
      {
        timeout: 180_000,
      },
    );
    await expect(page.locator("#student-batches-attempted")).toHaveText("1");
    await page.locator("#student-code").dispatchEvent("input");
    await page.locator("#student-trials").dispatchEvent("input");
    await expect(page.locator("#student-state")).toHaveAttribute(
      "data-state",
      "complete",
    );
    await expect(page.locator("#student-state")).toHaveAttribute(
      "data-run-id",
      first!,
    );
    await page.locator("#student-run").click();
    await expect(page.locator("#student-state")).toHaveAttribute(
      "data-state",
      "complete",
      {
        timeout: 180_000,
      },
    );
    const second = await page
      .locator("#student-state")
      .getAttribute("data-run-id");
    expect(second).not.toBe(first);
    await expect(page.locator("#student-batches-attempted")).toHaveText("2");
    await page
      .locator("#student-code")
      .fill("def adversary(oracle) -> int:\n    return 1\n");
    await expect(page.locator("#student-state")).toHaveAttribute(
      "data-state",
      "retired",
    );
    await expect(page.locator("#student-state")).toContainText("Run again");
    await expect(page.locator("#student-success")).toHaveText("—");
  });

  test("fail-closed errors identify wrong types, oracle refusal, timeout and oversized sharing", async ({
    page,
  }) => {
    await enter(page);
    for (const [source, message] of [
      [
        "def adversary(oracle) -> int:\n    return 2\n",
        "must return the number 0 or 1",
      ],
      [
        "def adversary(oracle) -> int:\n    oracle.view(1)\n    return 0\n",
        "Call view(None)",
      ],
      [
        "def adversary(oracle) -> int:\n    try:\n        oracle.view(1)\n    except Exception:\n        pass\n    return 0\n",
        "Call view(None)",
      ],
      [
        "def adversary(oracle) -> int:\n    oracle.view()\n    return 0\n",
        "Call view(None)",
      ],
      [
        "def adversary(oracle) -> int:\n    raise ValueError('student boom')\n",
        "student boom",
      ],
    ] as const) {
      await page.locator("#student-code").fill(source);
      await page.locator("#student-run").click();
      await expect(page.locator("#student-state")).toHaveAttribute(
        "data-state",
        "error",
        {
          timeout: 180_000,
        },
      );
      await expect(page.locator("#student-state")).toContainText(message);
      await expect(page.locator("#student-completed")).toHaveText("0");
    }

    await page
      .locator("#student-code")
      .fill("def adversary(oracle) -> int:\n    while True:\n        pass\n");
    await page.locator("#student-run").click();
    await expect(page.locator("#student-state")).toHaveAttribute(
      "data-state",
      "error",
      {
        timeout: 180_000,
      },
    );
    await expect(page.locator("#student-state")).toContainText("time limit");
    await page
      .locator("#student-code")
      .fill("def adversary(oracle) -> int:\n    return 0\n");
    await runBatch(page, 10);

    await page
      .locator("#student-code")
      .fill(
        `# ${"x".repeat(9000)}\ndef adversary(oracle) -> int:\n    return 0\n`,
      );
    await page.locator("#student-share").click();
    await expect(page.locator("#student-share-status")).toContainText(
      "too long to share as a link",
    );
  });

  test("runtime-load failure names the cause, links the kit, and recovers", async ({
    page,
  }) => {
    await page.route("**/pyodide/**", (route) =>
      route.fulfill({ status: 404, body: "gone" }),
    );
    await enter(page);
    await page
      .locator("#student-code")
      .fill("def adversary(oracle) -> int:\n    return 0\n");
    await page.locator("#student-run").click();
    await expect(page.locator("#student-state")).toHaveAttribute(
      "data-state",
      "error",
      {
        timeout: 60_000,
      },
    );
    await expect(page.locator("#student-state")).toContainText(
      "Python could not be loaded",
    );
    await expect(page.locator("#student-python-fallback a")).toHaveAttribute(
      "href",
      "dc-net-python-kit.zip",
    );
    await page.unroute("**/pyodide/**");
    await runBatch(page, 10);
  });

  test("Share my solution puts only code in the fragment and never auto-runs it", async ({
    page,
    context,
  }) => {
    await enter(page);
    await select(page, "dc-path");
    const source = "def adversary(oracle) -> int:\n    return 1  # shared\n";
    await page.locator("#student-code").fill(source);
    await page.locator("#student-share").click();
    const link = await page.locator("#student-share-link").inputValue();
    const url = new URL(link);
    expect(url.search).toBe("");
    expect(url.hash.startsWith("#share=")).toBe(true);

    const second = await context.newPage();
    const requests: string[] = [];
    second.on("request", (request) => requests.push(request.url()));
    await second.goto(link);
    await expect(second.locator("#student-code")).toHaveValue(source);
    await expect(second.locator("#student-exercise")).toHaveValue("dc-path");
    await expect(second.locator("#student-share-status")).toContainText(
      "It has not been run",
    );
    await expect(second.locator("#student-attempted")).toHaveText("0");
    expect(requests.some((request) => request.includes("share="))).toBe(false);
    expect(requests.some((request) => request.includes("/pyodide/"))).toBe(
      false,
    );
  });

  for (const viewport of [{ width: 1280, height: 900 }, NARROW]) {
    test(`Challenge result and error pass accessibility at ${viewport.width}px`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await enter(page);
      await select(page, "dc-isolating");
      await page.locator("#student-code").fill(SOLUTION);
      await runBatch(page, 10);
      await page.evaluate(() => window.scrollTo(0, 0));
      await scan(page, "Challenge complete");
      await page
        .locator("#student-code")
        .fill("def adversary(oracle) -> int:\n    return 2\n");
      await page.locator("#student-run").click();
      await expect(page.locator("#student-state")).toHaveAttribute(
        "data-state",
        "error",
        {
          timeout: 180_000,
        },
      );
      await page.evaluate(() => window.scrollTo(0, 0));
      await scan(page, "Challenge error");
    });
  }
});
