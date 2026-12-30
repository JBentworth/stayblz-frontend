import Foundation
import Capacitor
import StoreKit

@objc(StayblzPurchasesPlugin)
public class StayblzPurchasesPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StayblzPurchasesPlugin"
    public let jsName = "StayblzPurchases"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise)
    ]

    @objc func purchase(_ call: CAPPluginCall) {
        guard let productId = call.getString("productId"), !productId.isEmpty else {
            call.reject("Choose a product.")
            return
        }
        Task {
            do {
                let products = try await Product.products(for: [productId])
                guard let product = products.first else {
                    call.reject("That App Store product is not available yet.")
                    return
                }
                let result = try await product.purchase()
                switch result {
                case .success(let verification):
                    let transaction = try checkVerified(verification)
                    let signed = verification.jwsRepresentation
                    await transaction.finish()
                    call.resolve(["signedTransaction": signed])
                case .userCancelled:
                    call.resolve(["cancelled": true])
                case .pending:
                    call.reject("Apple is still confirming this purchase.")
                @unknown default:
                    call.reject("The purchase did not finish.")
                }
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    @objc func restore(_ call: CAPPluginCall) {
        Task {
            var receipts: [String] = []
            for await result in Transaction.currentEntitlements {
                if case .verified = result {
                    receipts.append(result.jwsRepresentation)
                }
            }
            call.resolve(["signedTransactions": receipts])
        }
    }

    private func checkVerified<T>(_ result: VerificationResult<T>) throws -> T {
        switch result {
        case .unverified:
            throw NSError(domain: "StayblzPurchases", code: 1, userInfo: [NSLocalizedDescriptionKey: "Apple could not confirm this purchase."])
        case .verified(let safe):
            return safe
        }
    }
}
