import { toTypesenseSchema, Collection } from './collection'
import { Client } from 'typesense'
import { FieldDefinition } from './field-types'

// Migration runner for Typesense collections
export class TypesenseMigrator {
  constructor(private client: Client) {}

  /**
   * Create a collection in Typesense
   */
  async createCollection<
    TName extends string,
    TFields extends readonly FieldDefinition[],
  >(collection: Collection<TName, TFields>) {
    const schema = toTypesenseSchema(collection)
    return this.client.collections().create(schema as any, {})
  }

  /**
   * Delete a collection from Typesense
   */
  async deleteCollection<
    TName extends string,
    TFields extends readonly FieldDefinition[],
  >(collection: Collection<TName, TFields>) {
    return this.client.collections(collection.name).delete()
  }
}
