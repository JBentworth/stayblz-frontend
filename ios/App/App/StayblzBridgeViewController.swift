import UIKit
import Capacitor

class StayblzBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(StayblzPurchasesPlugin())
        bridge?.registerPluginInstance(StayblzAppleSignInPlugin())
    }
}
