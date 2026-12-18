export class Sha256 {
  public static readonly DIGEST_BYTES: number = 32;

  private static readonly BLOCK_BYTES: number = 64;
  private static readonly LENGTH_FIELD_OFFSET: number = 56;
  private static readonly PADDING_MARKER: number = 0x80;
  private static readonly BITS_PER_BYTE: number = 8;
  private static readonly BYTES_PER_UINT32_HIGH_PART: number = 0x20000000;
  private static readonly ROUND_CONSTANTS: Uint32Array = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  private static readonly INITIAL_STATE: readonly number[] = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];

  private readonly state: Uint32Array = new Uint32Array(Sha256.INITIAL_STATE);
  private readonly block: Uint8Array = new Uint8Array(Sha256.BLOCK_BYTES);
  private readonly schedule: Uint32Array = new Uint32Array(Sha256.BLOCK_BYTES);
  private blockLength: number = 0;
  private totalBytes: number = 0;

  public update(input: string | Uint8Array): Sha256 {
    const bytes: Uint8Array = typeof input === 'string' ? new TextEncoder().encode(input) : input;
    this.totalBytes += bytes.length;

    let offset: number = this.fillPendingBlock(bytes);
    while (bytes.length - offset >= Sha256.BLOCK_BYTES) {
      this.compress(bytes, offset);
      offset += Sha256.BLOCK_BYTES;
    }

    if (offset < bytes.length) {
      this.block.set(bytes.subarray(offset), 0);
      this.blockLength = bytes.length - offset;
    }
    return this;
  }

  public digest(): Uint8Array {
    this.appendPadding();

    const output: Uint8Array = new Uint8Array(Sha256.DIGEST_BYTES);
    const view: DataView = new DataView(output.buffer);
    this.state.forEach((word: number, index: number): void => view.setUint32(index * 4, word));
    return output;
  }

  public digestHex(): string {
    return Array.from(this.digest(), (byte: number): string => byte.toString(16).padStart(2, '0')).join('');
  }

  private fillPendingBlock(bytes: Uint8Array): number {
    if (this.blockLength === 0) {
      return 0;
    }

    const copied: number = Math.min(Sha256.BLOCK_BYTES - this.blockLength, bytes.length);
    this.block.set(bytes.subarray(0, copied), this.blockLength);
    this.blockLength += copied;

    if (this.blockLength === Sha256.BLOCK_BYTES) {
      this.compress(this.block, 0);
      this.blockLength = 0;
    }
    return copied;
  }

  private appendPadding(): void {
    const bitLengthHigh: number = Math.floor(this.totalBytes / Sha256.BYTES_PER_UINT32_HIGH_PART);
    const bitLengthLow: number = (this.totalBytes * Sha256.BITS_PER_BYTE) >>> 0;

    this.block[this.blockLength] = Sha256.PADDING_MARKER;
    this.block.fill(0, this.blockLength + 1);
    if (this.blockLength >= Sha256.LENGTH_FIELD_OFFSET) {
      this.compress(this.block, 0);
      this.block.fill(0);
    }

    const view: DataView = new DataView(this.block.buffer);
    view.setUint32(Sha256.LENGTH_FIELD_OFFSET, bitLengthHigh);
    view.setUint32(Sha256.LENGTH_FIELD_OFFSET + 4, bitLengthLow);
    this.compress(this.block, 0);
    this.blockLength = 0;
  }

  private compress(source: Uint8Array, offset: number): void {
    this.expandSchedule(source, offset);

    let a: number = Sha256.wordAt(this.state, 0);
    let b: number = Sha256.wordAt(this.state, 1);
    let c: number = Sha256.wordAt(this.state, 2);
    let d: number = Sha256.wordAt(this.state, 3);
    let e: number = Sha256.wordAt(this.state, 4);
    let f: number = Sha256.wordAt(this.state, 5);
    let g: number = Sha256.wordAt(this.state, 6);
    let h: number = Sha256.wordAt(this.state, 7);
    for (let round: number = 0; round < Sha256.BLOCK_BYTES; round += 1) {
      const sigmaE: number = Sha256.rotate(e, 6) ^ Sha256.rotate(e, 11) ^ Sha256.rotate(e, 25);
      const choice: number = (e & f) ^ (~e & g);
      const roundConstant: number = Sha256.wordAt(Sha256.ROUND_CONSTANTS, round);
      const first: number = (h + sigmaE + choice + roundConstant + Sha256.wordAt(this.schedule, round)) >>> 0;
      const sigmaA: number = Sha256.rotate(a, 2) ^ Sha256.rotate(a, 13) ^ Sha256.rotate(a, 22);
      const majority: number = (a & b) ^ (a & c) ^ (b & c);
      const second: number = (sigmaA + majority) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + first) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (first + second) >>> 0;
    }

    [a, b, c, d, e, f, g, h].forEach((word: number, index: number): void => {
      this.state[index] = (Sha256.wordAt(this.state, index) + word) >>> 0;
    });
  }

  private expandSchedule(source: Uint8Array, offset: number): void {
    const view: DataView = new DataView(source.buffer, source.byteOffset + offset, Sha256.BLOCK_BYTES);
    for (let index: number = 0; index < 16; index += 1) {
      this.schedule[index] = view.getUint32(index * 4);
    }

    for (let index: number = 16; index < Sha256.BLOCK_BYTES; index += 1) {
      const older: number = Sha256.wordAt(this.schedule, index - 15);
      const recent: number = Sha256.wordAt(this.schedule, index - 2);
      const sigmaOlder: number = Sha256.rotate(older, 7) ^ Sha256.rotate(older, 18) ^ (older >>> 3);
      const sigmaRecent: number = Sha256.rotate(recent, 17) ^ Sha256.rotate(recent, 19) ^ (recent >>> 10);
      const sum: number =
        Sha256.wordAt(this.schedule, index - 16) + sigmaOlder + Sha256.wordAt(this.schedule, index - 7) + sigmaRecent;
      this.schedule[index] = sum >>> 0;
    }
  }

  private static wordAt(words: Uint32Array, index: number): number {
    return words[index] ?? 0;
  }

  private static rotate(word: number, bits: number): number {
    return (word >>> bits) | (word << (32 - bits));
  }
}

export function sha256Hex(input: string | Uint8Array): string {
  return new Sha256().update(input).digestHex();
}
