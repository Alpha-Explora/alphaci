import { instanceOrigin, isPublicAddress } from './instance-address.rules';

describe('instanceOrigin', () => {
  it.each([
    ['https://alphaci.example.com', 'https://alphaci.example.com'],
    [' alphaci.example.com/home?x=1 ', 'https://alphaci.example.com'],
    ['HTTPS://Alphaci.Example.com:8443/', 'https://alphaci.example.com:8443'],
    ['https://8.8.8.8', 'https://8.8.8.8'],
  ])('reads %j', (input, origin) => {
    expect(instanceOrigin(input)).toBe(origin);
  });

  it.each([
    'http://alphaci.example.com',
    'ftp://alphaci.example.com',
    'https://user:secret@alphaci.example.com',
    'https://localhost',
    'https://127.0.0.1',
    'https://2130706433',
    'https://0x7f000001',
    'https://10.1.2.3',
    'https://169.254.169.254',
    'https://[::1]',
    'https://[::ffff:127.0.0.1]',
    'https://[fd00::1]',
    'javascript:alert(1)',
    '',
  ])('refuses %j', (input) => {
    expect(instanceOrigin(input)).toBeNull();
  });
});

describe('isPublicAddress', () => {
  it.each(['1.1.1.1', '34.21.182.183', '2606:4700::1111'])(
    'accepts %s',
    (address) => {
      expect(isPublicAddress(address)).toBe(true);
    },
  );

  it.each([
    '0.0.0.0',
    '10.0.0.1',
    '100.64.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '224.0.0.1',
    '255.255.255.255',
    '::',
    'fe80::1',
    '2002:7f00:1::',
    '2001:db8::1',
    'not-an-address',
  ])('refuses %s', (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });
});
