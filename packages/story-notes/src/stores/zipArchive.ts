export interface ZipEntry {
  readonly name: string;
  readonly data: Uint8Array;
}

export type ZipArchiveErrorCode = 'not-a-zip' | 'unsupported-compression';

export class ZipArchiveError extends Error {
  public constructor(
    public readonly code: ZipArchiveErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ZipArchiveError';
  }
}

const endOfCentralDirectorySignature: number = 0x06054b50;
const centralDirectoryEntrySignature: number = 0x02014b50;
const endRecordLength: number = 22;
const maximumCommentLength: number = 0xffff;
const storedMethod: number = 0;
const deflatedMethod: number = 8;

function findEndOfCentralDirectory(view: DataView): number {
  const lowest: number = Math.max(0, view.byteLength - endRecordLength - maximumCommentLength);

  for (let offset: number = view.byteLength - endRecordLength; offset >= lowest; offset -= 1) {
    if (view.getUint32(offset, true) === endOfCentralDirectorySignature) {
      return offset;
    }
  }

  throw new ZipArchiveError('not-a-zip', 'zip 파일이 아닙니다 (중앙 디렉터리를 찾지 못했습니다).');
}

function createRawInflater(): DecompressionStream {
  try {
    return new DecompressionStream('deflate-raw');
  } catch (error: unknown) {
    throw new ZipArchiveError(
      'unsupported-compression',
      `이 실행 환경은 zip 의 압축을 풀 수 없습니다. Node 20.12 이상에서 다시 실행하세요. (${String(error)})`,
    );
  }
}

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  const inflated: ReadableStream<Uint8Array> = new Blob([new Uint8Array(compressed)])
    .stream()
    .pipeThrough(createRawInflater());
  return new Uint8Array(await new Response(inflated).arrayBuffer());
}

export async function readZipEntries(bytes: Uint8Array): Promise<ZipEntry[]> {
  const view: DataView = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (view.byteLength < endRecordLength) {
    throw new ZipArchiveError('not-a-zip', 'zip 파일이 아닙니다 (너무 짧습니다).');
  }

  const endRecord: number = findEndOfCentralDirectory(view);
  const entryCount: number = view.getUint16(endRecord + 10, true);
  let cursor: number = view.getUint32(endRecord + 16, true);
  const entries: ZipEntry[] = [];

  for (let index: number = 0; index < entryCount; index += 1) {
    const hasEntryHeader: boolean =
      cursor + 46 <= view.byteLength && view.getUint32(cursor, true) === centralDirectoryEntrySignature;
    if (!hasEntryHeader) {
      break;
    }

    const method: number = view.getUint16(cursor + 10, true);
    const compressedSize: number = view.getUint32(cursor + 20, true);
    const nameLength: number = view.getUint16(cursor + 28, true);
    const extraLength: number = view.getUint16(cursor + 30, true);
    const commentLength: number = view.getUint16(cursor + 32, true);
    const localHeader: number = view.getUint32(cursor + 42, true);
    const name: string = new TextDecoder().decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    cursor += 46 + nameLength + extraLength + commentLength;

    if (name.endsWith('/')) {
      continue;
    }

    const dataStart: number =
      localHeader + 30 + view.getUint16(localHeader + 26, true) + view.getUint16(localHeader + 28, true);
    const raw: Uint8Array = bytes.subarray(dataStart, dataStart + compressedSize);

    if (method === storedMethod) {
      entries.push({ name, data: new Uint8Array(raw) });
    } else if (method === deflatedMethod) {
      entries.push({ name, data: await inflateRaw(raw) });
    } else {
      throw new ZipArchiveError(
        'unsupported-compression',
        `zip 항목 «${name}»의 압축 방식(${method})을 읽을 수 없습니다.`,
      );
    }
  }

  return entries;
}
