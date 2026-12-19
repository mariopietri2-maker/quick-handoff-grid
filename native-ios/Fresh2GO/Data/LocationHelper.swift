import Foundation
import CoreLocation

/// One-shot "use my location": coordinates + a street address from Apple's geocoder.
@MainActor
final class LocationHelper: NSObject, ObservableObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var continuation: CheckedContinuation<CLLocation?, Never>?

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
    }

    func currentAddress() async -> (String, Double, Double)? {
        guard let loc = await requestLocation() else { return nil }
        let placemarks = try? await CLGeocoder().reverseGeocodeLocation(loc, preferredLocale: Locale(identifier: "el_GR"))
        let p = placemarks?.first
        let street = [p?.thoroughfare, p?.subThoroughfare].compactMap { $0 }.joined(separator: " ")
        let text = [street.isEmpty ? nil : street, p?.locality].compactMap { $0 }.joined(separator: ", ")
        return (text.isEmpty ? "Η τοποθεσία μου" : text, loc.coordinate.latitude, loc.coordinate.longitude)
    }

    private func requestLocation() async -> CLLocation? {
        await withCheckedContinuation { cont in
            continuation = cont
            switch manager.authorizationStatus {
            case .notDetermined: manager.requestWhenInUseAuthorization()
            case .denied, .restricted: finish(nil)
            default: manager.requestLocation()
            }
        }
    }

    private func finish(_ loc: CLLocation?) {
        continuation?.resume(returning: loc)
        continuation = nil
    }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        Task { @MainActor in
            guard self.continuation != nil else { return }
            switch manager.authorizationStatus {
            case .authorizedWhenInUse, .authorizedAlways: manager.requestLocation()
            case .denied, .restricted: self.finish(nil)
            default: break
            }
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        Task { @MainActor in self.finish(locations.last) }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        Task { @MainActor in self.finish(nil) }
    }
}
