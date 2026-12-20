import { Navigate, Route, Routes } from "react-router-dom";
import { AuctionsBrowse, SaleHips } from "../components/auction/AuctionsPages";

/** /auctions and /auctions/:saleId. Old workbook links return to the sale list. */
export default function Auctions() {
  return (
    <Routes>
      <Route index element={<AuctionsBrowse />} />
      <Route path="workbooks/:workbookId" element={<Navigate to="/auctions" replace />} />
      <Route path=":saleId" element={<SaleHips />} />
    </Routes>
  );
}
