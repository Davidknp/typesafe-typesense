import { describe, it, expect, vi, beforeEach } from 'vitest'
import { TypesenseMigrator } from '../core/migrate'
import { Collection, createCollection } from '../core/collection'

function createMockClient() {
  return {
    collections: vi.fn((name?: string) => {
      if (name) {
        return {
          delete: vi.fn().mockResolvedValue({ name, ok: true }),
        }
      }
      return {
        create: vi.fn().mockResolvedValue({ ok: true }),
      }
    }),
  } as unknown as import('typesense').Client
}

describe('TypesenseMigrator', () => {
  let client: import('typesense').Client
  let migrator: TypesenseMigrator

  beforeEach(() => {
    client = createMockClient()
    migrator = new TypesenseMigrator(client)
  })

  it('creates a collection with the correct schema', async () => {
    const fields = [
      // minimal stub field definition adhering to our FieldDefinition API
      {
        name: 'title',
        type: 'string',
        options: { facet: false, optional: false, index: true, sort: false },
        getZodSchema: () => ({ parse: (v: unknown) => v } as any),
      },
    ] as unknown as Collection<string, any>['fields']

    const collection = new Collection('books', fields)

    const result = await migrator.createCollection(collection)

    // ensure Typesense client was called with the transformed schema
    const collectionsNoArg = (client.collections as any).mock.results[0].value
    expect(collectionsNoArg.create).toHaveBeenCalledTimes(1)
    const [schemaArg, optionsArg] = collectionsNoArg.create.mock.calls[0]

    expect(schemaArg).toMatchObject({
      name: 'books',
      fields: expect.arrayContaining([
        expect.objectContaining({ name: '_collection', type: 'string' }),
        expect.objectContaining({ name: 'title', type: 'string' }),
      ]),
    })
    expect(optionsArg).toEqual({})
    expect(result).toEqual({ ok: true })
  })

  it('deletes a collection by name', async () => {
    const fields = [] as unknown as Collection<string, any>['fields']
    const collection = new Collection('authors', fields)

    const result = await migrator.deleteCollection(collection)

    // ensure Typesense client was called with the collection name
    expect(client.collections).toHaveBeenCalledWith('authors')
    const collectionsWithName = (client.collections as any).mock.results[0]
      .value
    expect(collectionsWithName.delete).toHaveBeenCalled()
    expect(result).toEqual({ name: 'authors', ok: true })
  })
})
