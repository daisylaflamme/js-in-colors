import type { Context } from 'hono';

/**
 * The caller's address, only ever used (hashed) for rate limits.
 *
 * Behind a host's proxy (Fly.io, ADR 0019), the connection comes from the proxy, so every child
 * would share one set of limits. The host puts the real address in a header (`Fly-Client-IP`).
 * That header is trusted only when `trustedHeader` names it: anyone can send any header, so it is
 * safe only where the host's proxy sets it on every request. Without the setting (running locally),
 * the connection's own address is used.
 */
export function clientAddressFrom(
  trustedHeader: string | undefined,
  connectionAddress: (c: Context) => string | undefined,
): (c: Context) => string {
  return (c) => {
    const fromHost = trustedHeader ? c.req.header(trustedHeader)?.trim() : undefined;
    const address = fromHost || connectionAddress(c);
    return address ? limitKey(address) : 'unknown';
  };
}

/**
 * What one client is counted under. An IPv6 user (or a server) usually holds a whole /64 and can
 * pick any address in it, and privacy extensions rotate a child's own address, so IPv6 counts by
 * its /64 prefix. IPv4, and IPv4 written as IPv6 (`::ffff:1.2.3.4`), counts by the full address.
 */
export function limitKey(address: string): string {
  const bare = address.split('%')[0].toLowerCase(); // drop a zone id (fe80::1%eth0)
  if (!bare.includes(':')) return bare;
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(bare);
  if (mapped) return mapped[1];
  const [head, tail] = bare.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const missing = tail === undefined ? 0 : 8 - left.length - right.length;
  const groups = [...left, ...Array<string>(Math.max(missing, 0)).fill('0'), ...right];
  return `${groups
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, '') || '0')
    .join(':')}::/64`;
}
