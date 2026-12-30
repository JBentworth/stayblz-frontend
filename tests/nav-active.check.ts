import assert from "node:assert/strict";
import { test } from "node:test";
import { isNavActive } from "../src/components/navActive.ts";

const MENU = [
  "/dashboard", "/stayblz-data", "/claim-game", "/nominations", "/account/horses", "/my-racing", "/marketplace", "/stallions",
  "/auctions", "/tv", "/community", "/community?tab=members", "/horsemen", "/messages", "/paddock", "/account", "/billing", "/updates", "/faq",
  "/tasks", "/admin/racing", "/administration", "/workspace", "/inventory", "/tracker", "/workspace/virtual", "/team-messages", "/stables",
  "/workspace/billing",
];
const dest = (to: string) => {
  const cut = to.indexOf("?");
  return cut === -1 ? { path: to, search: "" } : { path: to.slice(0, cut), search: to.slice(cut) };
};
const lit = (path: string, search = "") => MENU.filter((to) => isNavActive(to, path, search));

test("every menu item lights itself and nothing else", () => {
  for (const to of MENU) {
    const { path, search } = dest(to);
    assert.deepEqual(lit(path, search), [to]);
  }
});

test("a page inside a section lights that section only", () => {
  const pages: [string, string][] = [
    ["/racing/races/1", "/stayblz-data"],
    ["/entries", "/stayblz-data"],
    ["/nominations/races/abc", "/nominations"],
    ["/community/horses/1", "/account/horses"],
    ["/account/horses/1/care", "/account/horses"],
    ["/community/people/1", "/community"],
    ["/community/posts/1", "/community"],
    ["/horsemen/horses", "/horsemen"],
    ["/horsemen/groups", "/horsemen"],
    ["/horsemen/groups/1", "/horsemen"],
    ["/p/abc", "/community"],
    ["/auctions/some-sale", "/auctions"],
    ["/auction/hips/1", "/auctions"],
    ["/auction/catalog/built", "/auctions"],
    ["/auction/catalog/hip/1", "/auctions"],
    ["/sale-catalogs", "/auctions"],
    ["/tv/workouts/1", "/tv"],
    ["/messages/1", "/messages"],
    ["/account/security", "/account"],
    ["/billing/invoices/1", "/billing"],
    ["/admin/racing/days/1", "/admin/racing"],
    ["/admin/billing/fees", "/administration"],
    ["/admin/nominations/forms/1", "/administration"],
    ["/team-messages/1", "/team-messages"],
    ["/inventory/1", "/inventory"],
    ["/workspace/billing/clients/1", "/workspace/billing"],
  ];
  for (const [path, to] of pages) assert.deepEqual(lit(path), [to], path);
});

test("a page that only starts with the same letters does not light the item", () => {
  assert.deepEqual(lit("/aim"), []);
  assert.deepEqual(lit("/tvs"), []);
});

test("Members lights on the directory and Feeds stays on the feed", () => {
  assert.deepEqual(lit("/community"), ["/community"]);
  assert.deepEqual(lit("/community", "?tab=members"), ["/community?tab=members"]);
  assert.deepEqual(lit("/community", "?tab=members&sort=new"), ["/community?tab=members"]);
  assert.deepEqual(lit("/community", "tab=members"), ["/community?tab=members"]);
  assert.deepEqual(lit("/community/people/1"), ["/community"]);
});
