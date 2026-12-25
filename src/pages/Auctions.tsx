import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AuctionsBrowse } from "../components/auction/AuctionsPages";
import PageLoading from "../components/ui/PageLoading";

const SaleHips = lazy(() => import("../components/auction/SaleHipsPage"));

/** /auctions and /auctions/:saleId. Old workbook links return to the sale list. */
export default function Auctions() {
  return (
    <Routes>
      <Route index element={<AuctionsBrowse />} />
      <Route path="workbooks/:workbookId" element={<Navigate to="/auctions" replace />} />
      <Route
        path=":saleId"
        element={
          <Suspense fallback={<PageLoading />}>
            <SaleHips />
          </Suspense>
        }
      />
    </Routes>
  );
}
