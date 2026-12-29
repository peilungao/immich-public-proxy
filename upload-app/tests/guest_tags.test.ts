import { afterEach, describe, expect, it, vi } from 'vitest'
import { KeyType } from '@ipp/core'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Request, Response } from 'express-serve-static-core'
import { share } from './helpers'
import { createUploadAdmission } from '../src/receive'
import { recordUpload } from '../src/receipts'
import { applyTag } from '../src/tag_worker'

const link = share()
const id = 'aaaaaaaa-0000-4000-8000-000000000004'
const dir = mkdtempSync(join(tmpdir(), 'guest_tags_'))
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function admit (uploader: unknown) {
  vi.stubEnv('IPP_TAG_QUEUE', dir)
  vi.stubEnv('IPP_OWNER_ID', id)
  const req = {
    params: { key: link.key },
    headers: { 'content-type': 'image/jpeg' },
    query: { filename: 'ipp_upload_张三,照片 1.JPG', uploader }
  } as unknown as Request
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn() }
  const file = createUploadAdmission()(req, res as unknown as Response, link, KeyType.key, 12)
  return { file, res }
}

describe('guest uploads', () => {
  it.each([undefined, ' ', '!!!', '../A', 'a'.repeat(33), 'a\u200b', ['a', 'b']])('rejects invalid name %j', value => {
    const { file, res } = admit(value)
    expect(file).toBeUndefined()
    expect(res.status).toHaveBeenCalledWith(400)
  })

  it('does not duplicate an attribution already recorded by Immich', () => {
    const { file } = admit('王五')
    const result = { ok: true, status: 'created', id, bytes: 12, recorded: true } as const
    expect(recordUpload(file!, result)).toBe(result)
    expect(readdirSync(dir)).toEqual([])
  })

  it('preserves the filename and tags a duplicate by the actual form name', async () => {
    const { file } = admit(' 李 四 ')
    expect(file?.filename).toBe('ipp_upload_张三,照片 1.JPG')
    expect(recordUpload(file!, { ok: true, status: 'duplicate', id, bytes: 12 }).ok).toBe(true)
    const [path] = readdirSync(dir)
    const data = readFileSync(join(dir, path), 'utf8')
    expect(data).not.toContain(link.key)
    const item = JSON.parse(data)
    const mock = vi.fn()
    vi.stubGlobal('fetch', mock)
    for (const body of [link, [], link, [link.album], [{ id, value: 'Uploads/Holiday 2025/李 四' }], { count: 0 }]) {
      mock.mockResolvedValueOnce(Response.json(body))
    }
    await expect(applyTag(item, 'test')).rejects.toThrow('outside album')
    expect(mock).toHaveBeenCalledTimes(2)
    await applyTag(item, 'test')
    expect(JSON.parse(mock.mock.calls[4][1].body)).toEqual({ tags: ['Uploads/Holiday 2025/李 四'] })
    expect(JSON.parse(mock.mock.calls[5][1].body)).toEqual({ assetIds: [id], tagIds: [id] })
    rmSync(dir, { recursive: true })
  })
})
