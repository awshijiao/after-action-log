import type { DecisionRecord } from './types';
import { parseJsonData } from './validate';

export interface RootHandle {
  name: string;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<{
    getFile(): Promise<File>;
    createWritable(): Promise<{
      write(data: string): Promise<void>;
      close(): Promise<void>;
    }>;
  }>;
  queryPermission?(options?: { mode?: 'read' | 'readwrite' }): Promise<string>;
  requestPermission?(options?: { mode?: 'read' | 'readwrite' }): Promise<string>;
}

const FILE_NAME = 'decisions.json';

export function supportsFileAccess(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as Record<string, unknown>).showDirectoryPicker === 'function';
}

export async function pickDirectory(): Promise<RootHandle> {
  const picker = (window as unknown as Record<string, (options?: object) => Promise<RootHandle>>).showDirectoryPicker;
  return picker({ mode: 'readwrite' });
}

export async function hasPermission(handle: RootHandle): Promise<boolean> {
  if (!handle.queryPermission) return true;
  const result = await handle.queryPermission({ mode: 'readwrite' });
  return result === 'granted';
}

export async function requestPermission(handle: RootHandle): Promise<boolean> {
  if (!handle.requestPermission) return true;
  const result = await handle.requestPermission({ mode: 'readwrite' });
  return result === 'granted';
}

export async function readRecords(handle: RootHandle): Promise<DecisionRecord[]> {
  let fileHandle;
  try {
    fileHandle = await handle.getFileHandle(FILE_NAME, { create: false });
  } catch (error) {
    if ((error as Error).name === 'NotFoundError') return [];
    throw error;
  }
  const text = await (await fileHandle.getFile()).text();
  if (text.trim() === '') return [];
  return parseJsonData(text).records;
}

export async function writeRecords(handle: RootHandle, records: DecisionRecord[]): Promise<void> {
  const fileHandle = await handle.getFileHandle(FILE_NAME, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(JSON.stringify({ schemaVersion: 1, records }, null, 2));
  await writable.close();
}
