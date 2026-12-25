/** Optional exact-horse photo on a Claim Game pick. */
export type ClaimPickPhoto = {
  url: string;
  credit?: string | null;
  sourceUrl?: string | null;
  sourceType?: string | null;
  verifiedMatch?: boolean;
};
