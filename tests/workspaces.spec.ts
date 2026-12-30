import { test, expect } from "@playwright/test";
import { stableId } from "./workspace-fixture";
const otherStable = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  displayName: "Owner User",
  role: "member",
};
test.beforeEach(async ({ page }) => {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me")
      return route.fulfill({ json: { user: member } });
    if (path === "/api/workspaces")
      return route.fulfill({
        json: {
          stables: [
            { id: stableId, name: "My stable", role: "owner" },
            { id: otherStable, name: "Second stable", role: "member" },
          ],
        },
      });
    if (path === "/api/workspaces/members")
      return route.fulfill({
        json: {
          members: [
            { id: member.id, displayName: "Owner User", role: "owner" },
            {
              id: "22222222-2222-4222-8222-222222222222",
              displayName: "Teammate",
              role: "member",
            },
          ],
        },
      });
    if (path === "/api/workspaces/invitations")
      return route.fulfill({ json: { invitations: [] } });
    if (path === "/api/inventory")
      return route.fulfill({ json: { items: [] } });
    if (path === "/api/horses") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/messages")
      return route.fulfill({ json: { conversations: [] } });
    if (path === "/api/feed") return route.fulfill({ json: { posts: [] } });
    return route.fulfill({
      status: 503,
      json: { error: "Service unavailable" },
    });
  });
});

test("regular users create a stable, manage horses, and lose write controls in member workspaces", async ({
  page,
}) => {
  let created = false;
  let horses: any[] = [];
  await page.route("**/api/workspaces", async (route) => {
    if (route.request().method() === "POST") {
      expect(route.request().postDataJSON()).toEqual({ name: "New operation" });
      created = true;
      return route.fulfill({
        json: {
          stable: { id: stableId, name: "New operation", role: "owner" },
        },
      });
    }
    return route.fulfill({
      json: {
        stables: created
          ? [
              { id: stableId, name: "New operation", role: "owner" },
              { id: otherStable, name: "Other stable", role: "member" },
            ]
          : [],
      },
    });
  });
  await page.route("**/api/inventory", async (route) => {
    expect(route.request().headers()["x-stayblz-stable"]).toBe(stableId);
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      horses = [
        {
          ...body,
          id: "aaaaaaaa-1111-4111-8111-111111111111",
          silksColor: "#365b43",
          coatColor: "#704a32",
          maneColor: "#2f261e",
          blaze: false,
        },
      ];
      return route.fulfill({ json: { item: horses[0] } });
    }
    return route.fulfill({ json: { items: horses } });
  });
  await page.goto("/inventory");
  await expect(
    page.getByRole("heading", { name: "Start your stable" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Set up your stable" }).click();
  await page.getByLabel("New stable name").fill("New operation");
  await page
    .getByRole("button", { name: "Create stable", exact: true })
    .click();
  await expect(page.getByLabel("Active stable")).toHaveValue(stableId);
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Barn horses", exact: true })
    .click();
  await page.getByRole("button", { name: "Add horse", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Horse name", { exact: true }).fill("Homebred");
  await dialog.getByLabel("Age", { exact: true }).fill("3");
  await dialog.getByRole("button", { name: "Save horse" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("row", { name: "View details for Homebred" }),
  ).toBeVisible();
  await page.route("**/api/inventory", (route) => {
    expect(route.request().headers()["x-stayblz-stable"]).toBe(otherStable);
    return route.fulfill({ json: { items: [] } });
  });
  const menu = page.getByRole("navigation", { name: "Main" });
  await menu.getByRole("button", { name: /Current context/ }).click();
  await page.getByRole("option", { name: "Other stable", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Add horse", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText("Homebred", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Administration", exact: true }),
  ).toHaveCount(0);
});

test("invitation codes survive initial stable loading and are removed from the URL", async ({
  page,
}) => {
  const code = "a".repeat(64);
  await page.route("**/api/workspaces", async (route) => {
    await new Promise((r) => setTimeout(r, 250));
    return route.fulfill({
      json: { stables: [{ id: stableId, name: "My stable", role: "owner" }] },
    });
  });
  let accepted = "";
  await page.route("**/api/workspaces/accept-invitation", (route) => {
    accepted = route.request().postDataJSON().token;
    return route.fulfill({ json: { stableId } });
  });
  await page.goto("/stables#invite=" + code);
  await expect(page.getByLabel("Invitation code")).toHaveValue(code);
  await expect(page.getByLabel("Active stable")).toHaveValue(stableId);
  await expect(page.getByLabel("Invitation code")).toHaveValue(code);
  expect(new URL(page.url()).hash).toBe("");
  await page.getByRole("button", { name: "Accept invitation" }).click();
  await expect(page.getByText(/Invitation accepted/)).toBeVisible();
  expect(accepted).toBe(code);
});

test("owners can create shareable invitations and members cannot see team administration", async ({
  page,
}) => {
  await page.route("**/api/workspaces/invitations", (route) =>
    route.fulfill({
      json:
        route.request().method() === "POST"
          ? { token: "b".repeat(64) }
          : { invitations: [] },
    }),
  );
  await page.goto("/stables");
  await page.getByLabel("Teammate email").fill("teammate@example.test");
  await page
    .getByRole("button", { name: "Create invitation", exact: true })
    .click();
  await expect(
    page.getByLabel("Invitation link · copy and share privately"),
  ).toHaveValue(new RegExp("#invite=b{64}$"));
  await expect(page.getByText(/no email was sent/)).toBeVisible();
  await page.getByLabel("Active stable").selectOption(otherStable);
  await expect(
    page.getByRole("button", { name: "Create invitation", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Remove Teammate/ }),
  ).toHaveCount(0);
  await expect(
    page.getByLabel("Invitation link · copy and share privately"),
  ).toHaveCount(0);
});

test("messages save only after the server confirms; failed sends keep the text and reuse the retry ID", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(crypto, "randomUUID", {
      value: undefined,
      configurable: true,
    }),
  );
  const conversation = {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    kind: "direct",
    title: "Teammate",
    participants: ["Teammate"],
    lastMessage: "",
    lastMessageAt: "2026-11-03T00:00:00Z",
    unread: false,
    members: [],
    reads: [],
    messages: [],
  };
  await page.route("**/api/team-messages", (route) =>
    route.fulfill({ json: { conversations: [] } }),
  );
  let started: any;
  await page.route("**/api/team-messages/direct", (route) => {
    started = route.request().postDataJSON();
    expect(route.request().headers()["x-stayblz-stable"]).toBe(stableId);
    return route.fulfill({ json: { conversation, before: null } });
  });
  await page.route(`**/api/team-messages/${conversation.id}`, (route) =>
    route.fulfill({ json: { conversation, before: null } }),
  );
  let calls = 0;
  const ids: string[] = [];
  await page.route("**/api/team-messages/*/messages", async (route) => {
    calls++;
    const body = route.request().postDataJSON();
    ids.push(body.clientId);
    expect(route.request().headers()["x-stayblz-stable"]).toBe(stableId);
    // Long enough for the transient "Sending…" state to be observed reliably.
    await new Promise((r) => setTimeout(r, 800));
    return calls === 1
      ? route.fulfill({
          status: 503,
          json: { error: "Could not save message" },
        })
      : route.fulfill({
          json: {
            message: {
              id: "saved",
              senderId: member.id,
              from: "Owner User",
              body: body.body,
              sentAt: "2026-11-03T01:00:00Z",
              mine: true,
              removed: false,
              reactions: [],
              replyTo: null,
            },
          },
        });
  });
  await page.goto("/team-messages");
  await page.getByRole("button", { name: "New chat", exact: true }).first().click();
  await page.getByRole("checkbox", { name: "Teammate", exact: true }).check();
  await page.getByRole("button", { name: "Start chat", exact: true }).click();
  expect(started).toEqual({ memberId: "22222222-2222-4222-8222-222222222222" });
  const draft = page.getByLabel("Write a message");
  await draft.fill("Keep this message");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Sending…")).toBeVisible();
  await expect(page.locator(".mx-notice")).toContainText("Could not save message");
  // The text lives on in the failed bubble (and on this device) until it's sent.
  await expect(page.locator(".mx-bubble.is-failed")).toHaveText("Keep this message");
  await page.reload();
  await expect(page.locator(".mx-bubble.is-failed")).toHaveText("Keep this message");
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.locator(".mx-bubble", { hasText: "Keep this message" })).not.toHaveClass(/is-failed/);
  await expect(page.getByText("Not sent.")).toHaveCount(0);
  expect(ids[0]).toBe(ids[1]);
});

test("team, inventory and message flows fit small and wide screens in both themes", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const width of [320, 375, 768, 1440, 2560]) {
    await page.setViewportSize({ width, height: 950 });
    await page.goto("/stables");
    await expect(
      page.getByRole("heading", { name: "My stables & team" }),
    ).toBeVisible();
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (theme) => (document.documentElement.dataset.theme = theme),
        theme,
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  }
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/inventory");
  await page.getByRole("button", { name: "Add horse", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await page.goto("/stables");
  await expect(page.getByText("Teammate", { exact: true })).toBeVisible();
  await page.screenshot({
    path: "test-results/team-mobile.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});


test("late invitation creation cannot display a link inside another stable", async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/workspaces/invitations", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    await held;
    return route.fulfill({ json: { token: "c".repeat(64) } });
  });
  await page.goto("/stables");
  await page.getByLabel("Teammate email").fill("teammate@example.test");
  await page.getByRole("button", { name: "Create invitation", exact: true }).click();
  await page.getByLabel("Active stable").selectOption(otherStable);
  release();
  await expect(page.getByRole("button", { name: "Refresh stables & team" })).toBeEnabled();
  await expect(page.getByLabel("Invitation link ? copy and share privately")).toHaveCount(0);
  await page.getByLabel("Active stable").selectOption(stableId);
  await expect(page.getByLabel("Teammate email")).toBeVisible();
  await expect(page.getByLabel("Invitation link ? copy and share privately")).toHaveCount(0);
});

test("invitations addressed to the account show on the workspace overview and can be accepted or declined", async ({
  page,
}) => {
  const joinedStable = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  let joined = false;
  let invitations = [
    { id: "99999999-9999-4999-8999-999999999991", stableId: joinedStable, stableName: "Oak Ridge Farm", role: "member", invitedBy: "Jamie Cole", expiresAt: new Date(Date.now() + 5 * 864e5).toISOString() },
    { id: "99999999-9999-4999-8999-999999999992", stableId: otherStable, stableName: "Hill Barn", role: "manager", invitedBy: null, expiresAt: new Date(Date.now() + 5 * 864e5).toISOString() },
  ];
  const calls: string[] = [];
  await page.route("**/api/workspaces**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/workspaces")
      return route.fulfill({ json: { stables: joined ? [{ id: joinedStable, name: "Oak Ridge Farm", role: "member" }] : [] } });
    if (path === "/api/workspaces/my-invitations")
      return route.fulfill({ json: { invitations } });
    const match = path.match(/my-invitations\/([^/]+)\/(accept|decline)$/);
    if (match && route.request().method() === "POST") {
      calls.push(match[2] + ":" + match[1]);
      invitations = invitations.filter((i) => i.id !== match[1]);
      if (match[2] === "accept") joined = true;
      return route.fulfill({ json: match[2] === "accept" ? { stableId: joinedStable } : { ok: true } });
    }
    return route.fallback();
  });
  await page.goto("/workspace");
  const card = page.getByRole("region", { name: "Stable invitations for you" });
  await expect(card.getByText("Oak Ridge Farm")).toBeVisible();
  await expect(card.getByText("Jamie Cole invited you as a member")).toBeVisible();
  await expect(card.getByText("Invited as a manager")).toBeVisible();
  // No stable yet: the start prompt still shows under the invitations.
  await expect(page.getByRole("heading", { name: "Start your stable" })).toBeVisible();

  await card.getByRole("listitem").filter({ hasText: "Hill Barn" }).getByRole("button", { name: "Decline" }).click();
  await page.getByRole("button", { name: "Decline invitation" }).click();
  await expect(card.getByText("Hill Barn")).toHaveCount(0);

  await card.getByRole("button", { name: "Accept & join" }).click();
  await expect(page.getByText("It’s now your active stable.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Oak Ridge Farm." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Accept & join" })).toHaveCount(0);
  expect(calls).toEqual([
    "decline:99999999-9999-4999-8999-999999999992",
    "accept:99999999-9999-4999-8999-999999999991",
  ]);
});

// Boss, 2026-11-29: "label a horse in the stable as a client's horse" and "we also need to be able to add pictures".
test("owners mark client horses, filter by whose horse, and add, change and remove a horse photo", async ({ page }) => {
  const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const base = { silksColor: "#365b43", coatColor: "#704a32", maneColor: "#2f261e", blaze: false, breed: "Thoroughbred", age: 3, sex: "Colt", status: "Active", stable: "My stable", valueUsd: 0, acquiredAt: "2026-01-02", saddlecloth: 1 };
  const own = { ...base, id: "aaaaaaaa-1111-4111-8111-111111111111", horseName: "Homebred", ownership: "stable", clientName: "", photoVersion: null };
  let horses: any[] = [own];
  const posted: any[] = [];
  const uploads: { type: string; stable: string }[] = [];
  let removed = 0;
  const BOARDER = "aaaaaaaa-2222-4222-8222-222222222222";
  const photoAddress = (n: number) => new RegExp(`/api/inventory-photos/${BOARDER}/00000000-0000-4000-8000-00000000000${n}$`);
  await page.route("**/api/inventory**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    expect(request.headers()["x-stayblz-stable"]).toBe(stableId);
    if (path === "/api/inventory" && request.method() === "POST") {
      const body = request.postDataJSON();
      posted.push(body);
      const item = { ...base, ...body, id: BOARDER, photoVersion: null };
      horses = [...horses, item];
      return route.fulfill({ status: 201, json: { item } });
    }
    if (path === `/api/inventory/${BOARDER}/photo`) {
      uploads.push({ type: request.headers()["content-type"], stable: request.headers()["x-stayblz-stable"] });
      const item = { ...horses[1], photoVersion: `00000000-0000-4000-8000-00000000000${uploads.length}` };
      horses[1] = item;
      return route.fulfill({ status: 201, json: { item } });
    }
    if (path === `/api/inventory/${BOARDER}/photo/remove`) {
      removed++;
      horses[1] = { ...horses[1], photoVersion: null };
      return route.fulfill({ json: { item: horses[1] } });
    }
    return route.fulfill({ json: { items: horses } });
  });
  await page.route("**/api/inventory-photos/**", (route) => route.fulfill({ contentType: "image/png", body: PNG }));
  await page.route("**/api/horses/**", (route) => route.fulfill({ status: 404, json: { error: "Horse not found." } }));

  await page.goto("/inventory");
  await expect(page.getByRole("row", { name: "View details for Homebred" })).toBeVisible();

  // Add a client's horse: the client name field only shows for client horses.
  await page.getByRole("button", { name: "Add horse", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await expect(dialog.getByLabel("Client (owner) name")).toHaveCount(0);
  await dialog.getByLabel("Horse name", { exact: true }).fill("Boarder");
  await dialog.getByLabel("Whose horse").selectOption("client");
  await dialog.getByLabel("Client (owner) name").fill("Dana Smith");
  await dialog.getByRole("button", { name: "Save horse" }).click();
  await expect(dialog).toHaveCount(0);
  expect(posted[0]).toMatchObject({ horseName: "Boarder", ownership: "client", clientName: "Dana Smith" });

  const boarderRow = page.getByRole("row", { name: "View details for Boarder" });
  await expect(boarderRow).toContainText("Client");
  await expect(boarderRow).toContainText("Dana Smith");
  // Filter: client horses only, then the stable's own only; search finds the client's name.
  const whose = page.getByLabel("Show which horses");
  await whose.selectOption("client");
  await expect(page.getByRole("row", { name: /View details for/ })).toHaveCount(1);
  await expect(boarderRow).toBeVisible();
  await whose.selectOption("stable");
  await expect(page.getByRole("row", { name: /View details for/ })).toHaveCount(1);
  await expect(page.getByRole("row", { name: "View details for Homebred" })).toBeVisible();
  await whose.selectOption("all");
  await page.getByLabel("Search inventory").fill("dana");
  await expect(page.getByRole("row", { name: /View details for/ })).toHaveCount(1);
  await page.getByLabel("Search inventory").fill("");

  // Details: owner, then add a photo (prepared in the browser as a JPEG and sent with the stable).
  await boarderRow.click();
  const details = page.getByRole("dialog", { name: "Details for Boarder" });
  await expect(details.getByText("Dana Smith")).toBeVisible();
  await expect(details.getByText("Client's horse")).toBeVisible();
  await details.getByLabel("Photo of Boarder").setInputFiles({ name: "boarder.png", mimeType: "image/png", buffer: PNG });
  await expect(details.getByRole("button", { name: "Change photo" })).toBeVisible();
  expect(uploads).toEqual([{ type: "image/jpeg", stable: stableId }]);
  await expect(details.locator(".modal-hero img")).toHaveAttribute("src", photoAddress(1));
  await expect(boarderRow.locator("img.horse-photo")).toHaveAttribute("src", photoAddress(1));

  // Change it, then remove it (after a confirmation).
  await details.getByLabel("Photo of Boarder").setInputFiles({ name: "again.png", mimeType: "image/png", buffer: PNG });
  await expect(details.locator(".modal-hero img")).toHaveAttribute("src", photoAddress(2));
  await details.getByRole("button", { name: "Remove photo" }).click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("Remove Boarder's photo?");
  await ask.getByRole("button", { name: "Remove photo" }).click();
  await expect(details.getByRole("button", { name: "Add photo" })).toBeVisible();
  expect(removed).toBe(1);
  await expect(details.locator(".modal-hero img")).toHaveCount(0);
});

// User, 2026-12-01: the client can be just a name, or someone on the team (a Stayblz account in this stable).
test("a client horse can be linked to someone on the team; Inventory shows whose horse it is", async ({ page }) => {
  const TEAMMATE = "22222222-2222-4222-8222-222222222222";
  const HORSE = "aaaaaaaa-4444-4444-8444-444444444444";
  const base = { silksColor: "#365b43", coatColor: "#704a32", maneColor: "#2f261e", blaze: false, breed: "Thoroughbred", age: 3, sex: "Colt", status: "Active", stable: "My stable", valueUsd: 0, acquiredAt: "2026-01-02", saddlecloth: 1, photoVersion: null };
  const own = { ...base, id: "aaaaaaaa-5555-4555-8555-555555555555", horseName: "Homebred", ownership: "stable", clientName: "", clientUserId: null };
  let horses: any[] = [own];
  const saves: { method: string; body: any }[] = [];
  let membersUp = false;
  await page.route("**/api/workspaces/members", (route) =>
    membersUp
      ? route.fulfill({ json: { members: [{ id: "11111111-1111-4111-8111-111111111111", displayName: "Owner User", role: "owner" }, { id: TEAMMATE, displayName: "Teammate", role: "member" }] } })
      : route.fulfill({ status: 503, json: { error: "Service unavailable" } }),
  );
  await page.route("**/api/inventory**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === "POST" || request.method() === "PATCH") {
      const body = request.postDataJSON();
      saves.push({ method: request.method(), body });
      // As the server does: a linked client gets the team member's name.
      const item = { ...base, ...body, id: HORSE, clientName: body.clientUserId === TEAMMATE ? "Teammate" : body.clientName };
      horses = [own, item];
      return route.fulfill({ status: request.method() === "POST" ? 201 : 200, json: { item } });
    }
    if (path === "/api/inventory") return route.fulfill({ json: { items: horses } });
    return route.fulfill({ status: 404, json: { error: "Record not found." } });
  });
  await page.route("**/api/horses/**", (route) => route.fulfill({ status: 404, json: { error: "Horse not found." } }));

  await page.goto("/inventory");
  const ownRow = page.getByRole("row", { name: "View details for Homebred" });
  await expect(ownRow).toContainText("This stable");
  await expect(page.getByRole("columnheader", { name: "Owner" })).toBeVisible();

  await page.getByRole("button", { name: "Add horse", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Horse name", { exact: true }).fill("Team Colt");
  await dialog.getByLabel("Whose horse").selectOption("client");
  const client = dialog.getByRole("group", { name: "Client" });
  await expect(client.getByRole("radio", { name: "Type a name" })).toBeChecked();
  await expect(client.getByLabel("Client (owner) name")).toBeVisible();

  // The team list failing doesn't block anything: Retry, or type a name instead.
  await client.getByRole("radio", { name: "Someone on this team" }).check();
  await expect(client.getByRole("button", { name: "Retry" })).toBeVisible();
  membersUp = true;
  await client.getByRole("button", { name: "Retry" }).click();
  const pick = client.getByLabel("Team member");
  await expect(pick.locator("option")).toHaveText(["Choose someone", "Owner User (owner)", "Teammate"]);

  // Nobody picked: nothing is sent.
  await dialog.getByRole("button", { name: "Save horse" }).click();
  await expect(client.getByRole("alert")).toHaveText("Choose someone on the team, or type the client's name.");
  expect(saves).toHaveLength(0);

  await pick.selectOption({ label: "Teammate" });
  await dialog.getByRole("button", { name: "Save horse" }).click();
  await expect(dialog).toHaveCount(0);
  expect(saves[0]).toMatchObject({ method: "POST", body: { horseName: "Team Colt", ownership: "client", clientUserId: TEAMMATE, clientName: "Teammate" } });

  // The list says it's a client's horse, who the client is, and that they're on the team.
  const row = page.getByRole("row", { name: "View details for Team Colt" });
  await expect(row).toContainText("Client");
  await expect(row).toContainText("Teammate");
  await expect(row).toContainText("Team member");
  await page.getByLabel("Show which horses").selectOption("client");
  await expect(page.getByRole("row", { name: /View details for/ })).toHaveCount(1);
  await page.getByLabel("Show which horses").selectOption("all");

  await row.click();
  const details = page.getByRole("dialog", { name: "Details for Team Colt" });
  await expect(details.getByText("On this team")).toBeVisible();
  await expect(details.getByRole("link", { name: "View profile" })).toHaveAttribute("href", `/community/people/${TEAMMATE}`);

  // Editing opens on the linked member; typing a name instead drops the link.
  await details.getByRole("button", { name: "Edit horse" }).click();
  const editor = page.getByRole("dialog", { name: "Edit horse" });
  const editClient = editor.getByRole("group", { name: "Client" });
  await expect(editClient.getByRole("radio", { name: "Someone on this team" })).toBeChecked();
  await expect(editClient.getByLabel("Team member")).toHaveValue(TEAMMATE);
  await editClient.getByRole("radio", { name: "Type a name" }).check();
  await editClient.getByLabel("Client (owner) name").fill("Dana Smith");
  await editor.getByRole("button", { name: "Save horse" }).click();
  await expect(editor).toHaveCount(0);
  expect(saves[1]).toMatchObject({ method: "PATCH", body: { ownership: "client", clientUserId: null, clientName: "Dana Smith" } });
  await expect(row).toContainText("Dana Smith");
  await expect(row).not.toContainText("Team member");
});

test("a stable horse photo that can't be loaded shows the horse's drawing instead of a broken image", async ({ page }) => {
  const horse = {
    id: "aaaaaaaa-3333-4333-8333-333333333333", horseName: "Lost Photo", breed: "Thoroughbred", age: 4, sex: "Mare", status: "Active", stable: "My stable",
    valueUsd: 0, acquiredAt: "2026-01-02", saddlecloth: 2, silksColor: "#365b43", coatColor: "#704a32", maneColor: "#2f261e", blaze: false,
    ownership: "stable", clientName: "", photoVersion: "00000000-0000-4000-8000-000000000009",
  };
  await page.route("**/api/inventory", (route) => route.fulfill({ json: { items: [horse] } }));
  await page.route("**/api/inventory-photos/**", (route) => route.fulfill({ status: 404, json: { error: "That photo isn't available." } }));
  await page.route("**/api/horses/**", (route) => route.fulfill({ status: 404, json: { error: "Horse not found." } }));
  await page.goto("/inventory");
  const row = page.getByRole("row", { name: "View details for Lost Photo" });
  await expect(row.locator(".horse-portrait")).toBeVisible();
  await expect(row.locator("img.horse-photo")).toHaveCount(0);
  await row.click();
  const details = page.getByRole("dialog", { name: "Details for Lost Photo" });
  await expect(details.locator(".modal-hero .horse-portrait")).toBeVisible();
  await expect(details.locator(".modal-hero img")).toHaveCount(0);
});

const deletion = { name: "My stable", members: 2, horses: 3, virtualHorses: 1, posts: 4, chats: 2, unpaidInvoices: 1, balanceCents: 0, blocked: null, blockedReason: null };
/** The stable list without "My stable" once `gone()` says so (the owner deleted it or handed it over). */
async function stablesUntil(page: import("@playwright/test").Page, gone: () => boolean, rest = [{ id: otherStable, name: "Second stable", role: "member" }]) {
  await page.route("**/api/workspaces", (route) =>
    route.fulfill({ json: { stables: [...(gone() ? [] : [{ id: stableId, name: "My stable", role: "owner" }]), ...rest] } }),
  );
}

test("an owner hands a stable over to a teammate and leaves it", async ({ page }) => {
  let sent: { stable?: string; body: unknown } | null = null;
  await stablesUntil(page, () => sent !== null);
  await page.route("**/api/workspaces/transfer", (route) => {
    sent = { stable: route.request().headers()["x-stayblz-stable"], body: route.request().postDataJSON() };
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/stables");
  await page.getByRole("button", { name: "Leave or delete", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Leave or delete this stable" });
  await expect(dialog.getByRole("button", { name: /Hand over and leave|Delete stable/ })).toHaveCount(0);
  await dialog.getByRole("radio", { name: /Hand over and leave/ }).check();
  const confirm = dialog.getByRole("button", { name: "Hand over and leave" });
  await expect(confirm).toBeDisabled();
  await expect(dialog.getByLabel("New owner").getByRole("option")).toHaveText(["Choose a teammate", "Teammate · member"]);
  await dialog.getByLabel("New owner").selectOption({ label: "Teammate · member" });
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  expect(sent).toEqual({ stable: stableId, body: { memberId: "22222222-2222-4222-8222-222222222222" } });
  await expect(page.getByText("Teammate now owns My stable. You have left the stable.")).toBeVisible();
  await expect(page.getByLabel("Active stable")).toHaveValue(otherStable);
  await expect(page.getByRole("button", { name: "Leave or delete", exact: true })).toHaveCount(0); // a member there
});

test("deleting a stable needs its name typed; a server error keeps the dialog; the last stable leaves an empty list", async ({ page }) => {
  let tries = 0;
  await stablesUntil(page, () => tries > 1, []);
  await page.route("**/api/workspaces/deletion", (route) => route.fulfill({ json: deletion }));
  await page.route("**/api/workspaces/delete", (route) => {
    expect(route.request().headers()["x-stayblz-stable"]).toBe(stableId);
    expect(route.request().postDataJSON()).toEqual({ name: "My stable" });
    return ++tries === 1
      ? route.fulfill({ status: 409, json: { error: "A client's payment is still going through. Try again once it has finished.", code: "payment_in_progress" } })
      : route.fulfill({ json: { ok: true } });
  });
  await page.goto("/stables");
  await page.getByRole("button", { name: "Leave or delete", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Leave or delete this stable" });
  await dialog.getByRole("radio", { name: /Delete permanently/ }).check();
  await expect(dialog.getByText(/3 horses, with photos/)).toBeVisible();
  await expect(dialog.getByText(/1 unpaid invoice will be cancelled/)).toBeVisible();
  const confirm = dialog.getByRole("button", { name: "Delete stable" });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(/to confirm/).fill("my stable");
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(/to confirm/).fill("My stable");
  await confirm.click();
  await expect(dialog.getByRole("alert")).toContainText("payment is still going through");
  await expect(dialog.getByLabel(/to confirm/)).toHaveValue("My stable");
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("My stable was deleted.")).toBeVisible();
  await expect(page.getByText("No stables yet. Create one or accept an invitation.")).toBeVisible();
});

test("a stable with money to settle can't be deleted, and one with no teammates can't be handed over", async ({ page }) => {
  let failing = true;
  await page.route("**/api/workspaces/members", (route) =>
    route.fulfill({ json: { members: [{ id: member.id, displayName: "Owner User", role: "owner" }] } }),
  );
  await page.route("**/api/workspaces/deletion", (route) =>
    failing
      ? route.fulfill({ status: 503, json: { error: "Service unavailable" } })
      : route.fulfill({ json: { ...deletion, blocked: "balance_not_zero", blockedReason: "The Barn office balance isn't zero. Settle it before deleting the stable." } }),
  );
  await page.goto("/stables");
  await page.getByRole("button", { name: "Leave or delete", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Leave or delete this stable" });
  await expect(dialog.getByRole("radio", { name: /Hand over and leave/ })).toBeDisabled();
  await expect(dialog.getByText(/Invite someone first/)).toBeVisible();
  await dialog.getByRole("radio", { name: /Delete permanently/ }).check();
  await expect(dialog.getByRole("alert")).toBeVisible();
  failing = false;
  await dialog.getByRole("button", { name: "Try again" }).click();
  await expect(dialog.getByText("This stable can't be deleted yet")).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Open Barn office" })).toHaveAttribute("href", "/workspace/billing");
  await expect(dialog.getByRole("button", { name: "Delete stable" })).toBeDisabled();
  await expect(dialog.getByLabel(/to confirm/)).toHaveCount(0);
});

test("managers and members can leave a stable; a cancel or a server error keeps them in it", async ({ page }) => {
  const sent: (string | undefined)[] = [];
  let role = "manager";
  let left = false;
  let failing = true;
  await page.route("**/api/workspaces", (route) =>
    route.fulfill({
      json: { stables: [...(left ? [] : [{ id: stableId, name: "My stable", role }]), { id: otherStable, name: "Second stable", role: "owner" }] },
    }),
  );
  await page.route("**/api/workspaces/leave", (route) => {
    sent.push(route.request().headers()["x-stayblz-stable"]);
    if (failing) return route.fulfill({ status: 409, json: { error: "Your place on this team just changed. Refresh and try again.", code: "membership_changed" } });
    left = true;
    return route.fulfill({ json: { ok: true } });
  });
  for (role of ["manager", "member"]) {
    left = false;
    failing = true;
    sent.length = 0;
    await page.goto("/stables");
    await page.getByLabel("Active stable").selectOption(stableId);
    await expect(page.getByRole("button", { name: "Leave or delete", exact: true })).toHaveCount(0);
    const open = page.getByRole("button", { name: "Leave stable", exact: true });
    const dialog = page.getByRole("alertdialog", { name: "Leave My stable?" });
    await open.click();
    await expect(dialog.getByText(/Barn office/)).toHaveCount(role === "manager" ? 1 : 0);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    expect(sent).toEqual([]);
    await open.click();
    await dialog.getByRole("button", { name: "Leave stable" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Your place on this team just changed" })).toBeVisible();
    await expect(page.getByLabel("Active stable")).toHaveValue(stableId);
    failing = false;
    await open.click();
    await dialog.getByRole("button", { name: "Leave stable" }).click();
    await expect(page.getByText("You have left My stable.")).toBeVisible();
    await expect(page.getByLabel("Active stable")).toHaveValue(otherStable);
    expect(sent).toEqual([stableId, stableId]);
    // They own the next one: the owner's button, not this one.
    await expect(page.getByRole("button", { name: "Leave or delete", exact: true })).toBeVisible();
    await expect(open).toHaveCount(0);
  }
});

test("Leave stable and its question fit phones in both themes", async ({ page }) => {
  await page.route("**/api/workspaces", (route) => route.fulfill({ json: { stables: [{ id: stableId, name: "My stable", role: "manager" }] } }));
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/stables");
    const open = page.getByRole("button", { name: "Leave stable", exact: true });
    await open.scrollIntoViewIfNeeded();
    for (const theme of ["light", "dark"]) {
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (width === 375) await page.screenshot({ path: `test-results/stable-leave-${theme}.png`, animations: "disabled" });
      await open.click();
      const dialog = page.getByRole("alertdialog", { name: "Leave My stable?" });
      await expect(dialog).toBeVisible();
      expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      if (width === 375) await page.screenshot({ path: `test-results/stable-leave-ask-${theme}.png`, animations: "disabled" });
      await dialog.getByRole("button", { name: "Cancel" }).click();
    }
  }
});

test("the Leave or delete dialog fits small and wide screens in both themes", async ({ page }) => {
  await page.route("**/api/workspaces/deletion", (route) => route.fulfill({ json: deletion }));
  for (const width of [320, 375, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/stables");
    await page.getByRole("button", { name: "Leave or delete", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Leave or delete this stable" });
    for (const way of ["transfer", "delete"]) {
      await dialog.getByRole("radio", { name: way === "delete" ? /Delete permanently/ : /Hand over and leave/ }).check();
      await expect(way === "delete" ? dialog.getByLabel(/to confirm/) : dialog.getByLabel("New owner")).toBeVisible();
      for (const theme of ["light", "dark"]) {
        await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
        if (width !== 320) await page.screenshot({ path: `test-results/stable-exit-${way}-${width}-${theme}.png`, animations: "disabled" });
      }
    }
  }
});
