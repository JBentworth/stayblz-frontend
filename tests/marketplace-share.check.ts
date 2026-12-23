import assert from "node:assert/strict";
import { test } from "node:test";
import {
  containsCommerceWords,
  groupSafeMarketplacePost,
  marketplaceFacebookHref,
  marketplaceLoginPath,
  marketplaceShareUrl,
  parsePedigreeFromText,
  stripCommerceWords,
} from "../src/share/marketplaceShare.ts";
import { askingPriceFrom, parsePublicMarketplaceListing } from "../src/share/marketplacePublicParse.ts";

const listing = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  name: "Gold Furlong",
  sire: "Into Mischief",
  dam: "Leslie's Lady",
  breed: "thoroughbred",
  gender: "colt",
  color: "chestnut",
  age: 2,
  location: "Lexington, Kentucky",
  description: "A balanced colt with a quiet mind. For sale at $45,000. Buy now.",
};

test("group-safe marketplace posts omit commerce ban words and keep the share link", () => {
  const post = groupSafeMarketplacePost(listing, new Date("2026-12-23T00:00:00Z"));
  assert.match(post, /Gold Furlong/);
  assert.match(post, /Into Mischief × Leslie's Lady/);
  assert.match(post, /Foaled 2024/);
  assert.match(post, /Thoroughbred/);
  assert.match(post, /Lexington, Kentucky/);
  assert.match(post, /View full pedigree, race record, photos & details on Stayblz: https:\/\/stayblz-app.com\/share\/marketplace\/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/);
  assert.equal(containsCommerceWords(post), false);
  assert.doesNotMatch(post, /for sale/i);
  assert.doesNotMatch(post, /buy now/i);
  assert.doesNotMatch(post, /\$/);
});

test("share helpers keep Facebook and login return paths on the listing", () => {
  assert.equal(
    marketplaceShareUrl(listing.id),
    "https://stayblz-app.com/share/marketplace/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  );
  assert.equal(
    marketplaceFacebookHref(listing.id),
    "https://www.facebook.com/sharer/sharer.php?u=" +
      encodeURIComponent("https://stayblz-app.com/share/marketplace/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"),
  );
  assert.equal(
    marketplaceLoginPath(listing.id),
    "/login?returnTo=" + encodeURIComponent("/marketplace/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"),
  );
});

test("pedigree can be read from a listing description", () => {
  assert.deepEqual(parsePedigreeFromText("By Into Mischief out of Leslie's Lady. Kind colt."), {
    sire: "Into Mischief",
    dam: "Leslie's Lady",
  });
});

test("public listing parser keeps photos, pedigree and description", () => {
  const parsed = parsePublicMarketplaceListing(listing.id, {
    listing: {
      id: listing.id,
      name: "Gold Furlong",
      breed: "thoroughbred",
      gender: "colt",
      color: "chestnut",
      age: 2,
      location: "Lexington, Kentucky",
      description: "By Into Mischief out of Leslie's Lady.",
      photoUrl: "/api/public/marketplace/photos/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    },
  });
  assert.equal(parsed?.name, "Gold Furlong");
  assert.equal(parsed?.sire, "Into Mischief");
  assert.equal(parsed?.dam, "Leslie's Lady");
  assert.equal(parsed?.photos[0]?.url, "/api/public/marketplace/photos/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
  assert.equal(stripCommerceWords("Buy now for $12,000"), "for");
  assert.equal(containsCommerceWords(stripCommerceWords("Buy now for $12,000")), false);
});

test("public listing parser reads every asking-price field name", () => {
  assert.equal(askingPriceFrom({ price: 100000 }), 100000);
  assert.equal(askingPriceFrom({ price: "100000" }), 100000);
  assert.equal(askingPriceFrom({ askingPrice: 6500 }), 6500);
  assert.equal(askingPriceFrom({ asking_price: "$25,000" }), 25000);
  assert.equal(askingPriceFrom({ priceCents: 12500000 }), 125000);
  assert.equal(askingPriceFrom({ price_cents: "4500000" }), 45000);
  assert.equal(askingPriceFrom({ price_display: "$100,000" }), 100000);
  const parsed = parsePublicMarketplaceListing(listing.id, {
    listing: { id: listing.id, name: "Gold Furlong", price_cents: 10000000 },
  });
  assert.equal(parsed?.price, 100000);
});
