import { test, expect, type Page } from "@playwright/test";

// Team tasks (v1 2026-12-10, v2 2026-12-11): the team's project board for admins and the people an admin adds (QA,
// bosses). Groups with lists, several people per task, steps Later → Done incl. QA check, checklist, @mentions, files, views.
// Customers never see it. Fictional fixture data, APIs mocked.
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
const CAT = "c3333333-3333-4333-8333-333333333333";
const admin = { ...base, id: ANN, displayName: "Ann Archer", role: "admin", platformRole: "admin", email: "ann@example.test", teamTasks: true };
const member = { ...base, id: CAT, displayName: "Cat Carter", role: "member", platformRole: "customer", email: "cat@example.test", teamTasks: true };
const customer = { ...member, teamTasks: false };
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4b60000000049454e44ae426082", "hex");

async function mock(page: Page, user: typeof admin) {
  const now = () => new Date().toISOString();
  const state = {
    tasks: [] as any[],
    comments: [] as any[],
    files: [] as any[],
    projects: [
      { id: "p1111111-1111-4111-8111-111111111111", name: "Stayblz Chat", description: "", color: "violet", position: 0, onlyKind: null, lists: [], createdBy: ANN, createdAt: now() },
    ] as any[],
    people: [
      { id: ANN, name: "Ann Archer", role: "admin" },
      { id: BEN, name: "Ben Bishop", role: "admin" },
    ] as any[],
    posts: [] as { method: string; path: string; body: unknown }[],
  };
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method();
    const json = (data: unknown, status = 200) => route.fulfill({ status, json: data });
    if (path === "/api/auth/session") return json({ user, passSeconds: 3600 });
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return json({ user });
    if (path === "/api/health") return json({ ok: true });
    if (!path.startsWith("/api/team-tasks")) return json({});
    const body = method !== "GET" && method !== "DELETE" && !path.endsWith("/files") ? req.postDataJSON() : undefined;
    if (method !== "GET") state.posts.push({ method, path, body });
    if (path === "/api/team-tasks" && method === "GET")
      return json({ tasks: state.tasks, people: state.people, projects: state.projects, canManage: user.role === "admin" });
    if (path === "/api/team-tasks/mentions") return json({ mentions: [] });
    if (path === "/api/team-tasks/members" && method === "POST") {
      state.people.push({ id: CAT, name: "Cat Carter", role: "member" });
      return json({ people: state.people }, 201);
    }
    if (path === "/api/team-tasks/projects" && method === "POST") {
      const project = { id: crypto.randomUUID(), description: "", position: state.projects.length, onlyKind: null, lists: [], createdBy: user.id, createdAt: now(), ...(body as object) };
      state.projects.push(project);
      return json({ project }, 201);
    }
    if (path === "/api/team-tasks/projects/order") {
      const ids = (body as { ids: string[] }).ids;
      state.projects.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      return json({ projects: state.projects });
    }
    const group = path.match(/^\/api\/team-tasks\/projects\/([^/]+)(\/lists)?$/);
    if (group) {
      const project = state.projects.find((p) => p.id === group[1]);
      if (group[2]) {
        const list = { id: crypto.randomUUID(), projectId: project.id, name: (body as any).name, position: project.lists.length, createdBy: user.id };
        project.lists.push(list);
        return json({ list }, 201);
      }
      Object.assign(project, body);
      if (project.onlyKind) for (const t of state.tasks) if (t.projectId === project.id) t.kind = project.onlyKind;
      return json({ project });
    }
    const dup = path.match(/^\/api\/team-tasks\/([^/]+)\/duplicate$/);
    if (dup) {
      const source = state.tasks.find((t) => t.id === dup[1]);
      const task = { ...source, id: crypto.randomUUID(), number: state.tasks.length + 1, title: `${source.title} (copy)`, status: "todo", createdAt: now(), updatedAt: now() };
      state.tasks.unshift(task);
      return json({ task }, 201);
    }
    if (path === "/api/team-tasks" && method === "POST") {
      const input = body as any;
      const task = {
        id: crypto.randomUUID(), number: state.tasks.length + 1, details: "", area: "", status: "todo", priority: "normal", kind: "bug",
        projectId: null, listId: null, assigneeIds: [], startOn: null, dueOn: null, checklist: [], ...input,
        checks: { done: 0, total: 0 }, createdBy: user.id, createdAt: now(), updatedAt: now(), doneAt: null, comments: 0, files: 0, unseen: false,
      };
      state.tasks.unshift(task);
      return json({ task }, 201);
    }
    const file = path.match(/^\/api\/team-tasks\/files\/(.+)$/);
    if (file) return route.fulfill({ status: 200, body: PNG, headers: { "Content-Type": "image/png" } });
    const m = path.match(/^\/api\/team-tasks\/([^/]+)(?:\/(comments|files))?$/);
    const task = m && state.tasks.find((t) => t.id === m[1]);
    if (!task) return json({ error: "That task no longer exists." }, 404);
    if (m![2] === "comments") {
      const input = body as { body: string; mentions: string[] };
      const comment = { id: crypto.randomUUID(), authorId: user.id, body: input.body, mentions: input.mentions, editedAt: null, createdAt: now() };
      state.comments.push(comment);
      return json({ comment }, 201);
    }
    if (m![2] === "files") {
      const saved = { id: crypto.randomUUID(), uploadedBy: user.id, commentId: url.searchParams.get("comment"), name: url.searchParams.get("name"), type: "image/png", size: 10, createdAt: now() };
      state.files.push(saved);
      return json({ file: saved }, 201);
    }
    if (method === "PATCH") {
      Object.assign(task, body, { updatedAt: now() });
      if ((body as any).status) task.doneAt = (body as any).status === "done" ? now() : null;
      const only = state.projects.find((p) => p.id === task.projectId)?.onlyKind;
      if (only) task.kind = only;
      task.checks = { done: task.checklist.filter((c: any) => c.done).length, total: task.checklist.length };
      return json({ task });
    }
    if (method === "DELETE") {
      state.tasks = state.tasks.filter((t) => t !== task);
      return json({ ok: true });
    }
    return json({ task, comments: state.comments, files: state.files, events: [{ id: "1", actorId: user.id, kind: "created", from: "", to: "", createdAt: task.createdAt }] });
  });
  return state;
}

test("an admin reports a bug for two people with a screenshot, then comments with an @mention and works the checklist", async ({ page }) => {
  const server = await mock(page, admin);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/tasks");
  await expect(page.getByRole("heading", { name: "Team tasks", level: 1 })).toBeVisible();
  await expect(page.getByText("No tasks yet.")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Team tasks" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Groups" }).getByRole("button", { name: /Stayblz Chat/ })).toBeVisible();

  await page.getByRole("button", { name: "New task", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New task" });
  // 2026-12-11 bug: the form shared a class with the "new activity" pill and became a giant green circle.
  const form = dialog.locator("form");
  await expect(form).toHaveCSS("border-top-left-radius", "0px");
  await expect(form).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await dialog.getByLabel("Title").fill("Group chat: PowerPoint won't upload");
  // Bugs start from QA's usual sections.
  await expect(dialog.getByLabel(/Description/)).toHaveValue(/What happens:[\s\S]*Steps to see it:/);
  const forBox = dialog.getByLabel("For", { exact: true });
  await forBox.fill("Ben Bishop");
  await forBox.fill("Ann Archer");
  await expect(dialog.getByRole("list", { name: "For: chosen" })).toContainText("Ben Bishop");
  await dialog.getByRole("combobox", { name: /^Group/ }).selectOption({ label: "Stayblz Chat" });
  await dialog.getByLabel("Priority").selectOption("urgent");
  await dialog.locator('input[type="file"]').setInputFiles([{ name: "error.png", mimeType: "image/png", buffer: PNG }]);
  await expect(dialog.getByRole("list", { name: "Files to add" })).toContainText("error.png");
  await dialog.getByRole("button", { name: "Create task" }).click();
  await expect(dialog).toHaveCount(0);
  const created = server.posts.find((p) => p.path === "/api/team-tasks")!.body as any;
  expect(created).toMatchObject({ title: "Group chat: PowerPoint won't upload", priority: "urgent", assigneeIds: [BEN, ANN], projectId: "p1111111-1111-4111-8111-111111111111" });
  expect(created.details).toBe("");
  expect(server.posts.some((p) => p.path.endsWith("/files"))).toBe(true);

  const todo = page.getByRole("region", { name: /^To do/ });
  const card = todo.getByRole("button", { name: /PowerPoint won't upload/ });
  await expect(card).toContainText("Urgent");
  await expect(card.getByLabel("For Ben Bishop, Ann Archer")).toBeVisible();

  // Open it: fields save at once, @mention, checklist.
  await card.click();
  await expect(page).toHaveURL(/\?task=/);
  const detail = page.getByRole("dialog", { name: "Task #1" });
  await expect(detail.getByText("made this task")).toBeVisible();
  await detail.getByLabel("Step").selectOption("doing");
  await expect(detail.getByRole("status").filter({ hasText: "Moved" })).toBeVisible();
  const box = detail.getByLabel("Write a comment");
  await box.fill("Found it: the server's upload limit. @Be");
  await detail.getByRole("listbox", { name: "Mention someone" }).getByRole("button", { name: /Ben Bishop/ }).click();
  await expect(box).toHaveValue("Found it: the server's upload limit. @Ben Bishop ");
  await detail.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(detail.locator(".tk-mention").filter({ hasText: "@Ben Bishop" })).toBeVisible();
  const sent = server.posts.find((p) => p.path.endsWith("/comments"))!.body as any;
  expect(sent.mentions).toEqual([BEN]);
  await detail.getByLabel("Add a checklist line").fill("Works with a 12 MB deck");
  await detail.getByRole("button", { name: "Add", exact: true }).click();
  await detail.getByRole("checkbox", { name: "Works with a 12 MB deck" }).check();
  await expect(detail.getByRole("heading", { name: /Checklist 1\/1/ })).toBeVisible();
  await detail.getByRole("button", { name: "Close" }).first().click();
  await expect(page.getByRole("region", { name: /^Doing/ }).getByRole("button", { name: /PowerPoint/ })).toContainText("1/1");

  // Quick move from the card to QA check; List and My work views.
  await page.getByLabel("Move #1 to").selectOption("check");
  await expect(page.getByRole("region", { name: /^QA check/ }).getByRole("button", { name: /PowerPoint/ })).toBeVisible();
  await page.getByRole("tab", { name: "List" }).click();
  await expect(page.getByRole("table").getByRole("row", { name: /PowerPoint/ })).toContainText("QA check");
  await page.getByRole("tab", { name: /My work/ }).click();
  await expect(page.getByRole("region", { name: /Waiting for your QA check/ })).toContainText("PowerPoint");

  // Phones: the page itself never scrolls sideways (the board scrolls inside its own strip).
  await page.getByRole("tab", { name: "Board" }).click();
  await page.setViewportSize({ width: 360, height: 760 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("an admin adds QA to the board by email; a member sees the board but can't manage people", async ({ page }) => {
  const server = await mock(page, admin);
  await page.goto("/tasks");
  await page.getByRole("button", { name: /^People/ }).click();
  const dialog = page.getByRole("dialog", { name: "People on the board" });
  await dialog.getByLabel("Add someone by email").fill("cat@example.test");
  await dialog.getByRole("button", { name: "Add", exact: true }).click();
  await expect(dialog.getByRole("status")).toContainText("is on the board now");
  await expect(dialog.getByRole("list").first()).toContainText("Cat Carter");
  expect(server.posts.find((p) => p.path === "/api/team-tasks/members")?.body).toEqual({ email: "cat@example.test" });
});

test("a board member who isn't an admin opens Team tasks without the people controls", async ({ page }) => {
  await mock(page, member);
  await page.goto("/tasks");
  await expect(page.getByRole("heading", { name: "Team tasks", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Team tasks" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Administration" })).toHaveCount(0);
  await page.getByRole("button", { name: /^People/ }).click();
  await expect(page.getByLabel("Add someone by email")).toHaveCount(0);
});

test("customers can't open Team tasks and don't see it in the menu", async ({ page }) => {
  await mock(page, customer);
  await page.goto("/tasks");
  await expect(page.getByRole("heading", { name: "Team tasks", level: 1 })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Team tasks" })).toHaveCount(0);
});

test("groups: a bugs-only group with lists, tasks filed in a list, grouped and changed together in the List view, Done tab, duplicate", async ({ page }) => {
  const server = await mock(page, admin);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/tasks");
  const rail = page.getByRole("navigation", { name: "Groups" });

  // A group that only takes bugs, with two lists.
  await rail.getByRole("button", { name: "+ New group" }).click();
  let dialog = page.getByRole("dialog", { name: "New group" });
  await dialog.getByLabel("Name").fill("Stayblz bugs");
  await dialog.getByLabel("Takes").selectOption({ label: "Only bugs" });
  await dialog.getByRole("button", { name: "Create group" }).click();
  await expect(dialog).toHaveCount(0);
  expect(server.posts.find((p) => p.path === "/api/team-tasks/projects")?.body).toMatchObject({ name: "Stayblz bugs", onlyKind: "bug" });
  await rail.getByRole("button", { name: /Stayblz bugs/ }).click();
  await expect(page).toHaveURL(/project=/);
  await expect(page.getByText("Takes only bugs.")).toBeVisible();
  await page.getByRole("button", { name: "Edit group and lists" }).click();
  dialog = page.getByRole("dialog", { name: "Edit group" });
  for (const name of ["Log in", "Chat"]) {
    await dialog.getByLabel("New list name").fill(name);
    await dialog.getByRole("button", { name: "Add list" }).click();
    await expect(dialog.getByLabel(`Name of the list ${name}`)).toBeVisible();
  }
  await dialog.getByRole("button", { name: "Close", exact: true }).last().click();
  await expect(rail.getByRole("list", { name: "Lists in Stayblz bugs" })).toContainText("Log in");

  // In a list: N opens a new task already filed there, as a bug only.
  await rail.getByRole("button", { name: /^Log in/ }).click();
  await expect(page.getByRole("heading", { name: /Stayblz bugs · Log in/ })).toBeVisible();
  await page.keyboard.press("n");
  dialog = page.getByRole("dialog", { name: "New task" });
  await expect(dialog.getByText("Stayblz bugs only takes bugs.")).toBeVisible();
  await expect(dialog.getByRole("radio", { name: "Feature" })).toBeDisabled();
  await expect(dialog.getByLabel(/^List/)).toHaveValue(/.+/);
  await dialog.getByLabel("Title").fill("Password box turns green");
  await dialog.getByRole("button", { name: "Create task" }).click();
  await expect(dialog).toHaveCount(0);
  const made = server.posts.filter((p) => p.path === "/api/team-tasks").at(-1)!.body as any;
  const bugs = server.posts.find((p) => p.path === "/api/team-tasks/projects")!;
  expect(made.kind).toBe("bug");
  expect(made.listId).toBeTruthy();
  await page.keyboard.press("n");
  dialog = page.getByRole("dialog", { name: "New task" });
  await dialog.getByLabel("Title").fill("Show password hides itself");
  await dialog.getByRole("button", { name: "Create task" }).click();
  await expect(dialog).toHaveCount(0);
  expect(bugs).toBeTruthy();

  // The card names its list; the task dialog has Group + List and a locked Type.
  await rail.getByRole("button", { name: /^All tasks/ }).click();
  await page.getByRole("region", { name: /^To do/ }).getByRole("button", { name: /Password box turns green/ }).click();
  const detail = page.getByRole("dialog", { name: /Task #/ });
  await expect(detail.getByRole("combobox", { name: /^Type/ })).toBeDisabled();
  await expect(detail.getByRole("combobox", { name: /^List/ })).toHaveValue(made.listId);
  await detail.getByRole("button", { name: "Duplicate" }).click();
  await expect(page.getByRole("dialog", { name: "Task #3" })).toBeVisible();
  expect(server.posts.some((p) => p.path.endsWith("/duplicate"))).toBe(true);
  await page.getByRole("dialog", { name: "Task #3" }).getByRole("button", { name: "Close" }).first().click();

  // List view: group by List, tick two, move them to Done together.
  await page.getByRole("tab", { name: "List" }).click();
  await page.getByLabel("Group by").selectOption({ label: "List" });
  await expect(page.getByRole("rowheader", { name: /Stayblz bugs · Log in/ })).toBeVisible();
  await page.getByLabel("Tick #1").check();
  await page.getByLabel("Tick #2").check();
  await page.getByLabel("Move ticked tasks to").selectOption("done");
  await expect(page.getByRole("status").filter({ hasText: "2 tasks changed." })).toBeVisible();

  // Done tab: finished work, newest first.
  await page.getByRole("tab", { name: "Done" }).click();
  await expect(page.getByRole("columnheader", { name: /Finished/ })).toBeVisible();
  const rows = page.getByRole("table").getByRole("row");
  await expect(rows.filter({ hasText: "Password box turns green" })).toBeVisible();
  await expect(rows.filter({ hasText: "(copy)" })).toHaveCount(0);

  // Phones: the groups strip and lists never push the page sideways.
  await page.setViewportSize({ width: 360, height: 760 });
  await page.getByRole("tab", { name: "Board" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("typing a name that's the start of a longer one waits for Enter; an older server's groups still load", async ({ page }) => {
  const server = await mock(page, admin);
  // Two people where one name starts the other ("Bo" / "Bo Diddley").
  server.people.push({ id: "b0000000-0000-4000-8000-000000000001", name: "Bo", role: "member" });
  server.people.push({ id: "b0000000-0000-4000-8000-000000000002", name: "Bo Diddley", role: "member" });
  // A server one release behind sends groups without lists, order or a one-type setting.
  for (const p of server.projects) {
    delete p.lists;
    delete p.position;
    delete p.onlyKind;
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/tasks");
  await expect(page.getByRole("navigation", { name: "Groups" }).getByRole("button", { name: /Stayblz Chat/ })).toBeVisible();
  await page.getByRole("button", { name: "New task", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New task" });
  const who = dialog.getByLabel("For", { exact: true });
  await who.pressSequentially("Bo");
  // Not picked yet: "Bo Diddley" is still possible.
  await expect(dialog.getByRole("button", { name: "Remove Bo" })).toHaveCount(0);
  await expect(who).toHaveValue("Bo");
  // Enter takes the exact name, not the first suggestion.
  await who.press("Enter");
  await expect(dialog.getByRole("button", { name: "Remove Bo", exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Remove Bo Diddley" })).toHaveCount(0);
});
