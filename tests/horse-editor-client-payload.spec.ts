import { expect, test, type Page } from "@playwright/test";

const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CLIENT = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Owner User",
  role: "member",
  profile: { firstName: "Owner", lastName: "User" },
};

async function mock(page: Page, posted: Record<string, unknown>[]) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "North Barn", role: "owner" }] });
    if (path === "/api/workspaces/members") {
      return json({ members: [{ id: "22222222-2222-4222-8222-222222222222", displayName: "Ada Owner", role: "manager" }] });
    }
    if (path === "/api/workspace/billing/clients") return json({ clients: [{ id: CLIENT, name: "Riley Client" }] });
    if (path === "/api/inventory" && route.request().method() === "GET") return json({ items: [] });
    if (path === "/api/inventory" && route.request().method() === "POST") {
      posted.push(route.request().postDataJSON() as Record<string, unknown>);
      return json({ item: { id: "new-horse", horseName: "Daisy", age: 0, saddlecloth: 0 } });
    }
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    return json({});
  });
}

test("client horse saves send numeric age and saddlecloth for Barn Office and team clients", async ({ page }) => {
  const posted: Record<string, unknown>[] = [];
  await mock(page, posted);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/inventory");
  await page.getByRole("button", { name: "Add horse", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Horse name", { exact: true }).fill("Daisy");
  await dialog.getByLabel("Whose horse").selectOption("client");
  await expect(dialog.getByText("No public records found yet")).toBeVisible();
  await expect(dialog.getByRole("radio", { name: "Barn Office client" })).toBeVisible();
  await dialog.getByRole("group", { name: "Client" }).getByText("Barn Office client").click();
  await expect(dialog.getByRole("radio", { name: "Barn Office client" })).toBeChecked();
  await dialog.getByRole("combobox", { name: "Barn Office client" }).selectOption(CLIENT);
  await expect(dialog.getByLabel("Age", { exact: true })).toHaveValue("");
  await expect(dialog.getByLabel("Saddlecloth", { exact: true })).toHaveValue("");
  await dialog.getByRole("button", { name: "Save horse" }).click();
  await expect.poll(() => posted.at(-1)).toMatchObject({
    horseName: "Daisy",
    ownership: "client",
    billingClientId: CLIENT,
    age: 0,
    saddlecloth: 0,
  });
  expect(typeof posted.at(-1)?.age).toBe("number");
  expect(typeof posted.at(-1)?.saddlecloth).toBe("number");

  await page.getByRole("button", { name: "Add horse", exact: true }).click();
  const again = page.getByRole("dialog", { name: "Add a horse" });
  await again.getByLabel("Horse name", { exact: true }).fill("Molly");
  await again.getByLabel("Whose horse").selectOption("client");
  await expect(again.getByText("No public records found yet")).toBeVisible();
  await again.getByRole("group", { name: "Client" }).getByText("Someone on this team").click();
  await expect(again.getByRole("radio", { name: "Someone on this team" })).toBeChecked();
  await expect(again.getByLabel("Team member")).toBeVisible();
  await again.getByLabel("Team member").selectOption("22222222-2222-4222-8222-222222222222");
  await again.getByRole("button", { name: "Save horse" }).click();
  await expect.poll(() => posted.at(-1)).toMatchObject({
    horseName: "Molly",
    ownership: "client",
    clientName: "Ada Owner",
    age: 0,
    saddlecloth: 0,
  });
  expect(typeof posted.at(-1)?.age).toBe("number");
  expect(typeof posted.at(-1)?.saddlecloth).toBe("number");
});
