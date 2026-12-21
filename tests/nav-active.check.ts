import assert from "node:assert/strict";
import { test } from "node:test";
import { isNavActive } from "../src/components/navActive.ts";

const MENU = [
  "/dashboard", "/stayblz-data", "/claim-game", "/nominations", "/ai", "/account/horses", "/my-racing", "/marketplace", "/stallions",
  "/auctions", "/auction/catalog/built", "/tv", "/community", "/messages", "/paddock", "/account", "/billing", "/updates", "/faq",
  "/tasks", "/admin/racing", "/administration", "/workspace", "/inventory", "/tracker", "/workspace/virtual", "/team-messages", "/stables",
  "/workspace/billing",
];
const lit = (path: string) => MENU.filter((to) => isNavActive(to, path));

test("every menu item lights itself and nothing else", () => {
  for (const to of MENU) assert.deepEqual(lit(to), [to]);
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
    ["/p/abc", "/community"],
    ["/auctions/some-sale", "/auctions"],
    ["/auction/hips/1", "/auctions"],
    ["/auction/catalog/hip/1", "/auction/catalog/built"],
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
