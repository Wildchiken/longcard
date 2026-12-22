import type { FontTable } from '../src/engine/fonttable'
export interface PieceFile {
  path: string
  from: string
  text: string
}
export function plan(): { table: FontTable; files: PieceFile[] }
export function piece(dir: string, file: PieceFile): Promise<Uint8Array>
export function cutAll(p: { table: FontTable; files: PieceFile[] }): Promise<number>
