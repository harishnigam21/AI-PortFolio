import { Resolver } from "node:dns/promises";
import { request as requestHttp } from "node:http";
import { request as requestHttps } from "node:https";
import { BlockList, isIP } from "node:net";

const nonPublicAddresses = new BlockList();
const reservedIpv4: [string, number][] = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 3],
];
for (const [address, bits] of reservedIpv4) nonPublicAddresses.addSubnet(address, bits);
nonPublicAddresses.addAddress("168.63.129.16");
nonPublicAddresses.addSubnet("2001::", 23, "ipv6");
nonPublicAddresses.addSubnet("2001:db8::", 32, "ipv6");
nonPublicAddresses.addSubnet("2002::", 16, "ipv6");
nonPublicAddresses.addSubnet("3fff::", 20, "ipv6");

const globallyRoutedIpv6 = new BlockList();
globallyRoutedIpv6.addSubnet("2000::", 3, "ipv6");

export function parseProjectUrl(value: string): URL | null {
  if (value.length > 2_048) return null;
  try {
    const url = new URL(value);
    if ((url.protocol === "https:" || url.protocol === "http:")
      && !url.username && !url.password && !url.port
      && url.hostname.includes(".") && !isIP(url.hostname)) {
      return url;
    }
  } catch {
    // Relative links and malformed URLs cannot be checked as project destinations.
  }
  return null;
}

async function resolvePublicAddresses(hostname: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const resolver = new Resolver({ timeout: 1_500, tries: 1 });
  const cancel = () => resolver.cancel();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const answers = await Promise.allSettled([resolver.resolve4(hostname), resolver.resolve6(hostname)]);
    signal.throwIfAborted();
    return answers.flatMap((answer) => answer.status === "fulfilled" ? answer.value : [])
      .filter((address) => {
        if (isIP(address) === 4) return !nonPublicAddresses.check(address);
        return globallyRoutedIpv6.check(address, "ipv6") && !nonPublicAddresses.check(address, "ipv6");
      });
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

function requestStatus(url: URL, address: string, signal: AbortSignal) {
  const request = url.protocol === "https:" ? requestHttps : requestHttp;
  return new Promise<{ status: number; location?: string }>((resolve, reject) => {
    // Connect to the checked address directly, while preserving the public Host and TLS name.
    const probe = request({
      hostname: address,
      servername: url.hostname,
      path: url.pathname + url.search,
      method: "GET",
      headers: {
        Host: url.host,
        "User-Agent": "PortfolioLinkCheck/1.0",
        "Accept-Encoding": "gzip, deflate, br",
      },
      agent: false,
      signal,
    }, (response) => {
      resolve({ status: response.statusCode ?? 0, location: response.headers.location });
      response.destroy();
    });
    probe.once("error", reject);
    probe.end();
  });
}

async function checkStatus(url: URL, signal: AbortSignal) {
  const addresses = await resolvePublicAddresses(url.hostname, signal);
  for (const address of addresses.slice(0, 2)) {
    signal.throwIfAborted();
    try {
      return await requestStatus(url, address, AbortSignal.any([signal, AbortSignal.timeout(2_500)]));
    } catch {
      // Try a second DNS answer if the first connection fails.
    }
  }
  return null;
}

export async function checkProjectDestination(initial: URL, signal: AbortSignal): Promise<URL | null> {
  let url: URL | null = initial;
  for (let hop = 0; url && hop < 5; hop++) {
    const result = await checkStatus(url, signal);
    if (!result) return null;
    if (result.status >= 200 && result.status < 300) return url;
    if (![301, 302, 303, 307, 308].includes(result.status) || !result.location) return null;

    url = parseProjectUrl(new URL(result.location, url).href);
  }
  return null;
}
