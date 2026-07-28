// Shared SSRF-safety guard for outbound fetches triggered by user-supplied
// URLs (e.g. a TrackedApi.changelog_url). Used by both the add/validate path
// and the fetch path in check-apis, so a malicious or careless URL can never
// reach internal/private network space.

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "metadata.google.internal",
]);

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p))) return false;
  const [a, b] = parts;
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 0) return true; // 0.0.0.0/8
  return false;
}

function isPrivateIPv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  return (
    lower === "::1" ||
    lower.startsWith("fe80:") || // link-local
    lower.startsWith("fc") || // unique local fc00::/7
    lower.startsWith("fd")
  );
}

/**
 * Validates that a URL is safe to fetch server-side: http(s) only, and not
 * pointing at loopback/private/link-local/cloud-metadata address space.
 * Throws with a clear message if the URL is unsafe.
 */
export async function assertSafeUrl(rawUrl: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("Invalid URL");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only http/https URLs are allowed");
  }

  const hostname = url.hostname.toLowerCase();
  if (BLOCKED_HOSTNAMES.has(hostname)) {
    throw new Error("This host is not allowed");
  }

  // If the hostname is already a literal IP, check it directly.
  if (isPrivateIPv4(hostname) || isPrivateIPv6(hostname)) {
    throw new Error("Requests to private/internal addresses are not allowed");
  }

  // Otherwise resolve DNS and check every returned address - this stops
  // "DNS rebinding" tricks where a public hostname resolves to a private IP.
  try {
    const records = await Deno.resolveDns(hostname, "A").catch(() => []);
    const recordsV6 = await Deno.resolveDns(hostname, "AAAA").catch(() => []);
    for (const ip of [...records, ...recordsV6]) {
      if (isPrivateIPv4(ip) || isPrivateIPv6(ip)) {
        throw new Error(
          "This hostname resolves to a private/internal address and is not allowed",
        );
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("not allowed")) throw err;
    // DNS resolution itself failing isn't a safety issue - let the actual
    // fetch() call surface that error naturally.
  }

  return url;
}
