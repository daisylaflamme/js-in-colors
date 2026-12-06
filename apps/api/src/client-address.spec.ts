import { Hono } from 'hono';
import { clientAddressFrom, limitKey } from './client-address';
import { readConfig } from './config';

/** The address a request is counted under, with the given trusted header and request headers. */
async function addressFor(trustedHeader: string | undefined, headers: Record<string, string>) {
  const app = new Hono();
  const address = clientAddressFrom(trustedHeader, () => '10.0.0.1'); // the proxy's connection
  app.get('/', (c) => c.text(address(c)));
  return (await app.request('/', { headers })).text();
}

describe('clientAddressFrom', () => {
  it('uses the connection address unless a header is trusted (anyone can send any header)', async () => {
    expect(await addressFor(undefined, { 'Fly-Client-IP': '198.51.100.4' })).toBe('10.0.0.1');
  });

  it('behind the host proxy, counts each child under the address the proxy reports', async () => {
    expect(await addressFor('Fly-Client-IP', { 'Fly-Client-IP': ' 198.51.100.4 ' })).toBe('198.51.100.4');
    expect(await addressFor('Fly-Client-IP', { 'Fly-Client-IP': '203.0.113.9' })).toBe('203.0.113.9');
  });

  it('falls back to the connection, then to one shared bucket, when there is nothing to go on', async () => {
    expect(await addressFor('Fly-Client-IP', {})).toBe('10.0.0.1');
    const app = new Hono();
    const address = clientAddressFrom(undefined, () => undefined);
    app.get('/', (c) => c.text(address(c)));
    expect(await (await app.request('/')).text()).toBe('unknown');
  });

  it('reads the header name from CLIENT_IP_HEADER, off by default', () => {
    expect(readConfig({}).clientIpHeader).toBeUndefined();
    expect(readConfig({ CLIENT_IP_HEADER: ' ' }).clientIpHeader).toBeUndefined();
    expect(readConfig({ CLIENT_IP_HEADER: 'Fly-Client-IP' }).clientIpHeader).toBe('Fly-Client-IP');
  });
});

describe('limitKey', () => {
  it('counts IPv4 by its full address, also when written as IPv6', () => {
    expect(limitKey('198.51.100.4')).toBe('198.51.100.4');
    expect(limitKey('::ffff:198.51.100.4')).toBe('198.51.100.4');
  });

  it('counts IPv6 by its /64, so picking other addresses in it gives no fresh limits', () => {
    const one = limitKey('2001:db8:85a3:12::1');
    expect(one).toBe('2001:db8:85a3:12::/64');
    expect(limitKey('2001:0db8:85a3:0012:ffff:aaaa:1:2')).toBe(one);
    expect(limitKey('2001:DB8:85A3:12:0:0:0:9%eth0')).toBe(one);
    expect(limitKey('2001:db8:85a3:13::1')).not.toBe(one); // the neighbouring /64 is someone else
    expect(limitKey('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(limitKey('::1')).toBe('0:0:0:0::/64');
  });

  it('is what the limiter sees for a header address', async () => {
    expect(await addressFor('Fly-Client-IP', { 'Fly-Client-IP': '2001:db8:85a3:12::77' })).toBe(
      '2001:db8:85a3:12::/64',
    );
  });
});
