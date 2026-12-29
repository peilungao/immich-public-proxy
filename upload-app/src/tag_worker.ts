import { constants, openSync, readFileSync, readdirSync, renameSync, closeSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { apiUrl } from '@ipp/core'
import { queuePath, Receipt } from './receipts'
import { guestName } from './shared/upload'

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i

interface Share {
  id: string
  allowUpload: boolean
  album?: { id: string, albumName: string }
  assets: Array<{ id: string }>
}

/** Derive tag paths only from verified Immich metadata and validated guest names. */
export async function applyTag (item: Receipt, key: string) {
  if (!uuid.test(item.asset) || !uuid.test(item.share) || !item.uploader || guestName(item.uploader) !== item.uploader) {
    throw new Error('Invalid attribution')
  }
  async function request<T> (path: string, body?: object): Promise<T> {
    const res = await fetch(apiUrl() + path, {
      method: body ? 'PUT' : 'GET',
      headers: { 'x-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(15000)
    })
    if (!res.ok) throw new Error('Immich ' + path.split('/')[1] + ' returned ' + res.status)
    return await res.json() as T
  }

  const link = await request<Share>('/shared-links/' + item.share)
  if (link.id !== item.share || link.allowUpload !== true) throw new Error('Share does not accept uploads')
  let group = item.share
  if (link.album) {
    const albums = await request<Array<{ id: string }>>('/albums?assetId=' + item.asset)
    if (!albums.some(album => album.id === link.album?.id)) throw new Error('Asset outside album')
    group = link.album.albumName.replace(/[/\\]/g, '／').trim()
    if (!group) throw new Error('Empty album name')
  } else if (!link.assets.some(asset => asset.id === item.asset)) {
    throw new Error('Asset outside share')
  }
  const value = 'Uploads/' + group + '/' + item.uploader
  const tags = await request<Array<{ value: string, id: string }>>('/tags', { tags: [value] })
  const tag = tags.find(t => t.value === value)
  if (!tag || !uuid.test(tag.id)) throw new Error('Missing tag')
  const reply = await request<{ count: number }>('/tags/assets', { tagIds: [tag.id], assetIds: [item.asset] })
  if (reply.count !== 0 && reply.count !== 1) throw new Error('Unexpected tag count')
}

/** Run one consumer. Failed receipts stay pending and are retried with bounded backoff. */
async function run () {
  const dir = queuePath()
  const key = process.env.IMMICH_API_KEY
  if (!dir || !key || !process.env.IMMICH_URL) throw new Error('Missing queue, Immich URL or worker API key')
  const failures = new Map<string, { next: number, wait: number }>()
  for (;;) {
    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.json') || !uuid.test(file.slice(0, -5))) continue
      const previous = failures.get(file)
      if (previous && previous.next > Date.now()) continue
      const path = join(dir, file)
      try {
        const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
        let receipt: Receipt
        try {
          receipt = JSON.parse(readFileSync(fd, 'utf8'))
        } finally {
          closeSync(fd)
        }
        await applyTag(receipt, key)
        renameSync(path, join(dir, 'done', file))
        failures.delete(file)
      } catch (error) {
        const wait = previous ? Math.min(previous.wait * 2, 300000) : 5000
        failures.set(file, { next: Date.now() + wait, wait })
        console.error('Pending receipt', file, error instanceof Error ? error.name : 'error',
          error instanceof Error && error.name === 'Error' ? error.message : '', 'retry in ms', wait)
      }
    }
    await delay(1500)
  }
}

if (require.main === module) {
  run().catch(error => {
    console.error(error)
    process.exitCode = 1
  })
}
