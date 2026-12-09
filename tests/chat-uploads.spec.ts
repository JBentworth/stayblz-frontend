import { expect, test, type Page } from "@playwright/test";
import { ANN, fakeServer } from "./messenger-fixture";

// Bigger chat files (2026-12-09): on R2 a file can be 100 MB, PowerPoint decks and Markdown are allowed, and a big file
// shows how far its upload has got. QA's report: AI-made reports and PowerPoint decks wouldn't send.

const box = (page: Page) => page.getByLabel("Write a message");
const uploads = (server: Awaited<ReturnType<typeof fakeServer>>) => server.posts.filter((p) => p.path.includes("/attachments?"));

async function dropFiles(page: Page, files: { name: string; type: string; size: number }[]) {
  await page.evaluate((list) => {
    const data = new DataTransfer();
    for (const f of list) data.items.add(new File([new Uint8Array(f.size)], f.name, { type: f.type }));
    const target = document.querySelector(".mx-thread")!;
    target.dispatchEvent(new DragEvent("dragover", { dataTransfer: data, bubbles: true, cancelable: true }));
    target.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
  }, files);
}

const PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

test("a 6 MB PowerPoint deck and a Markdown report send, with upload progress; over 100 MB is refused at once", async ({ page }) => {
  const server = await fakeServer(page);
  (server as unknown as { limits: unknown }).limits = { storage: "r2", fileBytes: 100 * 1024 * 1024, quotaBytes: 2 * 1024 * 1024 * 1024 };
  // Hold each upload for a moment so the progress bar can be seen.
  await page.route("**/api/messages/*/attachments*", async (route) => {
    await new Promise((done) => setTimeout(done, 1200));
    await route.fallback();
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/messages/${ANN}`);
  await expect(box(page)).toBeVisible();

  await dropFiles(page, [
    { name: "QA report.pptx", type: PPTX, size: 6 * 1024 * 1024 },
    { name: "summary.md", type: "", size: 2048 },
  ]);
  await expect(page.getByRole("group", { name: "2 files ready to send" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);

  // Over the limit: said at once, never waits in the box.
  await dropFiles(page, [{ name: "huge.pptx", type: PPTX, size: 100 * 1024 * 1024 + 1 }]);
  await expect(page.getByRole("alert")).toContainText("“huge.pptx” is over 100 MB");
  await expect(page.getByRole("group", { name: "2 files ready to send" })).toBeVisible();

  await page.getByRole("button", { name: "Send", exact: true }).click();
  // While the deck is on its way, its row shows how far it has got.
  await expect(page.getByRole("progressbar", { name: "Uploading QA report.pptx" })).toBeVisible();
  await expect.poll(() => uploads(server).length, { timeout: 15_000 }).toBe(2);
  const sent = uploads(server).map((u) => new URL("http://x" + u.path).searchParams.get("name"));
  expect(sent.sort()).toEqual(["QA report.pptx", "summary.md"]);
  await expect(page.getByRole("progressbar")).toHaveCount(0, { timeout: 15_000 });
  const files = server.threads[ANN].messages.filter((m) => m.attachment).map((m) => [m.attachment!.name, m.attachment!.type]);
  expect(files).toContainEqual(["QA report.pptx", PPTX]);
  expect(files).toContainEqual(["summary.md", "text/markdown"]);
});
