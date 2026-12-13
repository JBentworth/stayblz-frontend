import { Route, Routes } from "react-router-dom";
import { AuctionsBrowse, SaleHips } from "../components/auction/AuctionsPages";
import AuctionsHub from "../components/auction/AuctionsHub";
import SaleHub from "../components/auction/SaleHub";
import { auctionsHubEnabled } from "../components/auction/hubFlag";

/** /auctions and /auctions/:saleId. The upcoming hub stays behind the auctionsHub flag. */
export default function Auctions() {
  const hub = auctionsHubEnabled();
  return (
    <Routes>
      <Route index element={hub ? <AuctionsHub /> : <AuctionsBrowse />} />
      <Route path=":saleId" element={hub ? <SaleHub /> : <SaleHips />} />
    </Routes>
  );
}
