import { expect, test } from "@playwright/test";
import { boot } from "./gate";

const expected = [
  ["doi:10.1007/bf00206326", "https://doi.org/10.1007/bf00206326"],
  ["doi:10.1007/3-540-46885-4_33", "https://doi.org/10.1007/3-540-46885-4_33"],
  [
    "doi:10.1007/978-3-540-24676-3_27",
    "https://doi.org/10.1007/978-3-540-24676-3_27",
  ],
  ["doi:10.1145/1866307.1866346", "https://doi.org/10.1145/1866307.1866346"],
  [
    "Official source (no DOI)",
    "https://www.usenix.org/conference/usenixsecurity13/technical-sessions/presentation/corrigan-gibbs",
  ],
  ["doi:10.1145/2629621", "https://doi.org/10.1145/2629621"],
  [
    "doi:10.1007/978-3-662-54970-4_23",
    "https://doi.org/10.1007/978-3-662-54970-4_23",
  ],
] as const;

test("Further reading is visible on initial load outside main in pinned order", async ({
  page,
}) => {
  await boot(page, "dark");
  const section = page.locator("#further-reading");
  await expect(section).toBeVisible();
  await expect(
    section.getByRole("heading", { name: "Further reading" }),
  ).toBeVisible();
  await expect(page.locator("main #further-reading")).toHaveCount(0);
  const links = section.locator("a");
  await expect(links).toHaveCount(expected.length);
  for (let index = 0; index < expected.length; index += 1) {
    await expect(links.nth(index)).toHaveText(expected[index]![0]);
    await expect(links.nth(index)).toHaveAttribute("href", expected[index]![1]);
  }

  await page.getByRole("tab", { name: "Challenge", exact: true }).click();
  await expect(section).toBeVisible();
  await page.getByRole("tab", { name: /Fresh round/ }).click();
  await expect(section).toBeVisible();
});
