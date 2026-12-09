import { test, expect, type Page } from "@playwright/test";

// Team tasks (2026-12-10): admins + QA report tasks with a priority, a person and screenshots, comment, and move them
// To do → Doing → To push → Done. Customers never see it. Fictional fixture data, APIs mocked.
const base = {
  username: "ann@example.test",
  actingRole: null,
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Ann", lastName: "Archer", country: "PH", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};
const ANN = "a1111111-1111-4111-8111-111111111111";
const BEN = "b2222222-2222-4222-8222-222222222222";
const admin = { ...base, id: ANN, displayName: "Ann Archer", role: "admin", platformRole: "admin", email: "ann@example.test" };
const customer = { ...admin, role: "member", platformRole: "customer" };
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4b60000000049454e44ae426082", "hex");

async function mock(page: Page, user: typeof admin) {
  const now = () => new Date().toISOString();
  const state = { tasks: [] as any[], comments: [] as any[], files: [] as any[], posts: [] as { path: string; body: unknown }[] };
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const json = (data: unknown, status = 200) => route.fulfill({ status, json: data });
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return json({ user });
    if (path === "/api/health") return json({ ok: true });
    if (!path.startsWith("/api/team-tasks")) return json({});
    const body = req.method() !== "GET" && !path.endsWith("/files") ? req.postDataJSON() : undefined;
    if (req.method() !== "GET") state.posts.push({ path, body });
    if (path === "/api/team-tasks" && req.method() === "GET")
      return json({ tasks: state.tasks, people: [{ id: ANN, name: "Ann Archer" }, { id: BEN, name: "Ben Bishop" }] });
    if (path === "/api/team-tasks" && req.method() === "POST") {
      const task = { id: crypto.randomUUID(), number: state.tasks.length + 1, details: "", area: "", status: "todo", priority: "normal", kind: "bug", assigneeId: null, dueOn: null, ...body, createdBy: ANN, createdAt: now(), updatedAt: now(), doneAt: null, comments: 0, files: 0 };
      state.tasks.unshift(task);
      return json({ task }, 201);
    }
    const file = path.match(/^\/api\/team-tasks\/files\/(.+)$/);
    if (file) return route.fulfill({ status: 200, body: PNG, headers: { "Content-Type": "image/png" } });
    const m = path.match(/^\/api\/team-tasks\/([^/]+)(?:\/(comments|files))?$/);
    const task = m && state.tasks.find((t) => t.id === m[1]);
    if (!task) return json({ error: "That task no longer exists." }, 404);
    if (m![2] === "comments") {
      const comment = { id: crypto.randomUUID(), authorId: ANN, body: (body as { body: string }).body, createdAt: now() };
      state.comments.push(comment);
      return json({ comment }, 201);
    }
    if (m![2] === "files") {
      const saved = { id: crypto.randomUUID(), uploadedBy: ANN, name: url.searchParams.get("name"), type: "image/png", size: 10, createdAt: now() };
      state.files.push(saved);
      return json({ file: saved }, 201);
    }
    if (req.method() === "PATCH") {
      Object.assign(task, body, { updatedAt: now() });
      return json({ task });
    }
    if (req.method() === "DELETE") {
      state.tasks = state.tasks.filter((t) => t !== task);
      return json({ ok: true });
    }
    return json({ task, comments: state.comments, files: state.files });
  });
  return state;
}

test("admins report a task with a screenshot, comment, and move it across the board", async ({ page }) => {
  const server = await mock(page, admin);
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/tasks");
  await expect(page.getByRole("heading", { name: "Team tasks", level: 1 })).toBeVisible();
  await expect(page.getByText("No tasks yet.")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Team tasks" })).toBeVisible();

  await page.getByRole("button", { name: "+ New task" }).click();
  const dialog = page.getByRole("dialog", { name: "New task" });
  await dialog.getByLabel("Title").fill("Group chat: PowerPoint won't upload");
  await dialog.getByLabel(/Details/).fill("Open a group, attach a 12 MB deck.");
  await dialog.getByLabel("Priority").selectOption("urgent");
  await dialog.getByLabel("For").selectOption(BEN);
  await dialog.getByLabel(/Area/).fill("Chat");
  await dialog.locator('input[type="file"]').setInputFiles([{ name: "error.png", mimeType: "image/png", buffer: PNG }]);
  await expect(dialog.getByRole("list", { name: "Screenshots to add" })).toContainText("error.png");
  await dialog.getByRole("button", { name: "Create task" }).click();
  await expect(dialog).toHaveCount(0);
  expect(server.posts[0].body).toMatchObject({ title: "Group chat: PowerPoint won't upload", priority: "urgent", assigneeId: BEN, area: "Chat" });
  expect(server.posts.some((p) => p.path.endsWith("/files"))).toBe(true);

  const todo = page.getByRole("region", { name: /^To do/ });
  const card = todo.getByRole("button", { name: /PowerPoint won't upload/ });
  await expect(card).toContainText("Urgent");
  await expect(card).toContainText("Ben Bishop");

  // Open it: comment, see the screenshot, move to Doing.
  await card.click();
  await expect(page).toHaveURL(/\?task=/);
  const detail = page.getByRole("dialog", { name: "Task #1" });
  await expect(detail.getByRole("button", { name: "Open error.png" })).toBeVisible();
  await detail.getByLabel("Write a comment").fill("Found it: the server's upload limit.");
  await detail.getByRole("button", { name: "Comment" }).click();
  await expect(detail.getByRole("list").filter({ hasText: "Found it" })).toBeVisible();
  await detail.getByLabel("Status").selectOption("doing");
  await detail.getByRole("button", { name: "Save changes" }).click();
  await expect(detail.getByRole("button", { name: "Save changes" })).toBeDisabled();
  await detail.getByRole("button", { name: "Close", exact: true }).last().click();
  await expect(page.getByRole("region", { name: /^Doing/ }).getByRole("button", { name: /PowerPoint/ })).toBeVisible();

  // Quick move from the card.
  await page.getByLabel("Move #1 to").selectOption("to_push");
  await expect(page.getByRole("region", { name: /^To push/ }).getByRole("button", { name: /PowerPoint/ })).toBeVisible();
  expect(server.posts.filter((p) => p.path.match(/team-tasks\/[^/]+$/)).map((p) => (p.body as { status?: string }).status)).toEqual(["doing", "to_push"]);

  // Phones: one column, nothing scrolls sideways.
  await page.setViewportSize({ width: 360, height: 760 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("customers can't open Team tasks and don't see it in the menu", async ({ page }) => {
  await mock(page, customer);
  await page.goto("/tasks");
  await expect(page.getByRole("heading", { name: "Team tasks", level: 1 })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Team tasks" })).toHaveCount(0);
});
