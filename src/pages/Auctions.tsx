import { Route, Routes } from "react-router-dom";
import { AuctionsBrowse, SaleHips } from "../components/auction/AuctionsPages";

/** /auctions and /auctions/:saleId */
export default function Auctions() {
  return (
    <Routes>
      <Route index element={<AuctionsBrowse />} />
      <Route path=":saleId" element={<SaleHips />} />
    </Routes>
  );
}
