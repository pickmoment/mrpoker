// Session-only ECDH keys protect private projections from other passive listeners.
// MyRelay has no authenticated identities. This does not establish trust in the dealer.
const utf8 = new TextEncoder()
const decoder = new TextDecoder()
function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
}
function decode(text: string) {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
}

export async function privateChannel(code: string) {
  const subtle = globalThis.crypto?.subtle
  if (!subtle) throw new Error('친구 대전은 HTTPS 또는 localhost에서 열어 주세요.')
  const algorithm = { name: 'ECDH', namedCurve: 'P-256' }
  const key = await subtle.generateKey(algorithm, false, ['deriveKey'])
  const pub = encode(new Uint8Array(await subtle.exportKey('raw', key.publicKey)))
  const cache = new Map<string, CryptoKey>()
  async function pair(peer: string) {
    const known = cache.get(peer)
    if (known) return known
    const publicKey = await subtle.importKey('raw', decode(peer), algorithm, false, [])
    const derived = await subtle.deriveKey(
      { name: 'ECDH', public: publicKey },
      key.privateKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    )
    if (cache.size > 40) cache.clear()
    cache.set(peer, derived)
    return derived
  }
  return {
    pub,
    async seal(peer: string, value: unknown) {
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const data = await subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: utf8.encode(code + pub) },
        await pair(peer),
        utf8.encode(JSON.stringify(value)),
      )
      return encode(iv) + encode(new Uint8Array(data))
    },
    async open(peer: string, value: string): Promise<unknown> {
      const data = await subtle.decrypt(
        { name: 'AES-GCM', iv: decode(value.slice(0, 16)), additionalData: utf8.encode(code + peer) },
        await pair(peer),
        decode(value.slice(16)),
      )
      return JSON.parse(decoder.decode(data))
    },
  }
}
export type Channel = Awaited<ReturnType<typeof privateChannel>>
