export type GeolocationErrorCode =
  | "unsupported"
  | "insecure_context"
  | "permission_denied"
  | "unavailable"
  | "timeout";

export interface BrowserLocationResult {
  lat: number | null;
  lng: number | null;
  accuracyMeters: number | null;
  errorCode: GeolocationErrorCode | null;
}

function getCurrentPositionOnce(
  options: PositionOptions,
): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

function mapGeolocationError(err: unknown): GeolocationErrorCode {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = Number((err as { code: unknown }).code);
    if (code === 1) return "permission_denied";
    if (code === 2) return "unavailable";
    if (code === 3) return "timeout";
  }
  return "unavailable";
}

/**
 * Membaca koordinat GPS browser secara andal dengan mekanisme 2 tahap:
 * 1. Akurasi tinggi (`enableHighAccuracy: true`, timeout 10 dtk)
 * 2. Fallback jaringan/cache (`enableHighAccuracy: false`, timeout 8 dtk) bila tahap 1 timeout/unavailable
 */
export async function readBrowserLocation(): Promise<BrowserLocationResult> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return { lat: null, lng: null, accuracyMeters: null, errorCode: "unsupported" };
  }

  if (typeof window !== "undefined" && !window.isSecureContext) {
    return { lat: null, lng: null, accuracyMeters: null, errorCode: "insecure_context" };
  }

  try {
    const pos = await getCurrentPositionOnce({
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 30000,
    });
    return {
      lat: Number(pos.coords.latitude.toFixed(7)),
      lng: Number(pos.coords.longitude.toFixed(7)),
      accuracyMeters: Number.isFinite(pos.coords.accuracy)
        ? Math.round(pos.coords.accuracy)
        : null,
      errorCode: null,
    };
  } catch (firstErr) {
    const firstCode = mapGeolocationError(firstErr);
    if (firstCode === "permission_denied") {
      return { lat: null, lng: null, accuracyMeters: null, errorCode: "permission_denied" };
    }

    // Fallback ke lokasi berbasis jaringan/cache untuk perangkat indoor atau laptop
    try {
      const fallbackPos = await getCurrentPositionOnce({
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 300000,
      });
      return {
        lat: Number(fallbackPos.coords.latitude.toFixed(7)),
        lng: Number(fallbackPos.coords.longitude.toFixed(7)),
        accuracyMeters: Number.isFinite(fallbackPos.coords.accuracy)
          ? Math.round(fallbackPos.coords.accuracy)
          : null,
        errorCode: null,
      };
    } catch (secondErr) {
      return {
        lat: null,
        lng: null,
        accuracyMeters: null,
        errorCode: mapGeolocationError(secondErr),
      };
    }
  }
}

export function formatDistanceLabel(meters: number): string {
  if (meters >= 1000) {
    const km = (meters / 1000).toLocaleString("id-ID", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2,
    });
    return `${km} km`;
  }
  return `${meters.toLocaleString("id-ID")} m`;
}

export function describeGeolocationError(code: GeolocationErrorCode | null): string | undefined {
  switch (code) {
    case "insecure_context":
      return "Browser memblokir GPS pada alamat non-HTTPS. Akses melalui HTTPS atau localhost agar lokasi terbaca.";
    case "permission_denied":
      return "Izin lokasi ditolak oleh browser. Aktifkan izin lokasi pada pengaturan situs.";
    case "timeout":
      return "Waktu pembacaan sinyal GPS habis. Pastikan layanan lokasi perangkat aktif.";
    case "unavailable":
      return "Layanan lokasi perangkat tidak tersedia saat absen.";
    case "unsupported":
      return "Peramban tidak mendukung fitur GPS/Geolocation.";
    default:
      return undefined;
  }
}
