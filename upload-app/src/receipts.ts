import { randomUUID } from 'node:crypto'
import { accessSync, constants, renameSync, writeFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import type { Admitted } from './receive'
import type { ForwardResult } from './forward'

export interface Receipt {
  asset: string
  share: string
  uploader: string
  filename: string
  status: 'created' | 'duplicate'
  time: string
}

export function queuePath () {
  const path = process.env.IPP_TAG_QUEUE
  if (path === undefined) return
  if (!isAbsolute(path)) throw new Error('IPP_TAG_QUEUE must be an absolute directory')
  accessSync(path, constants.W_OK | constants.X_OK)
  return path
}

/** Publish once per completed stream, before even a repeated last chunk can report success. */
export function recordUpload (file: Admitted, result: ForwardResult): ForwardResult {
  if (!result.ok || result.recorded || process.env.IPP_TAG_QUEUE === undefined) return result
  try {
    if (!result.id || !file.link.id || !file.uploader) throw new Error('Missing attribution data')
    const receipt: Receipt = {
      asset: result.id,
      share: file.link.id,
      uploader: file.uploader,
      filename: file.filename,
      status: result.status,
      time: new Date().toISOString()
    }
    const dest = join(process.env.IPP_TAG_QUEUE, randomUUID())
    writeFileSync(dest + '.tmp', JSON.stringify(receipt), { flag: 'wx', mode: 0o600, flush: true })
    renameSync(dest + '.tmp', dest + '.json')
    return result
  } catch (error) {
    console.error('Attribution failed for asset', result.id, error)
    return { ok: false, status: 503, reason: 'File stored but attribution failed. Retry to record your name.' }
  }
}
