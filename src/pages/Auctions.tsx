import { Route, Routes } from "react-router-dom";
import { AuctionsBrowse, SaleHips } from "../components/auction/AuctionsPages";
import WorkbookPage from "../components/auction/WorkbookPage";

/** /auctions, /auctions/:saleId, and /auctions/workbooks/:workbookId */
export default function Auctions() {
  return (
    <Routes>
      <Route index element={<AuctionsBrowse />} />
      <Route path="workbooks/:workbookId" element={<WorkbookPage />} />
      <Route path=":saleId" element={<SaleHips />} />
    </Routes>
  );
}
