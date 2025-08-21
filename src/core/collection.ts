import { z, type ZodSchema, type ZodType } from 'zod'
import {
  FieldDefinition,
  ObjectField,
  ObjectArrayField,
  TypesenseToTSType,
} from './field-types'
import type {
  CollectionFieldSchema,
  FieldType,
} from 'typesense/lib/Typesense/Collection'

// Collection class with type-safe schema and document validation
export class Collection<
  TName extends string = string,
  TFields extends readonly FieldDefinition[] = readonly FieldDefinition[],
> {
  constructor(
    public readonly name: TName,
    public readonly fields: TFields,
    public readonly options: {
      default_sorting_field?: TFields[number]['name']
      symbols_to_index?: string[]
      token_separators?: string[]
      enable_nested_fields?: boolean
    } = {},
  ) {}

  // Get Zod schema for document validation
  private getDocumentSchema(): ZodSchema {
    const shape: Record<string, ZodType> = {
      _collection: z.string(),
    }

    for (const field of this.fields) {
      shape[field.name] = field.getZodSchema()
    }

    return z.object(shape)
  }

  // Validate a document
  validateDocument(document: unknown): InferDocumentType<TFields> {
    const validated = this.getDocumentSchema().parse(document)
    return {
      ...validated,
      _collection: this.name,
    } as InferDocumentType<TFields>
  }

  // Validate multiple documents
  validateDocuments(documents: unknown[]): InferDocumentType<TFields>[] {
    return documents.map((doc) => this.validateDocument(doc))
  }

  // Prepare documents for indexing
  prepareDocumentsForIndex(
    documents: InferInputDocumentType<TFields>[],
  ): Record<string, unknown>[] {
    return documents.map((doc) => {
      const validated = this.validateDocument(doc)
      return {
        ...validated,
        _collection: this.name,
      }
    })
  }

  // Check if document is valid
  isValidDocument(document: unknown): boolean {
    return this.getDocumentSchema().safeParse(document).success
  }

  // Get field information
  getField(name: string): FieldDefinition | undefined {
    return this.fields.find((field) => field.name === name)
  }

  getFieldNames(): string[] {
    return this.fields.map((field) => field.name)
  }

  getFacetedFields(): FieldDefinition[] {
    return this.fields.filter((field) => field.options.facet)
  }

  getSortableFields(): FieldDefinition[] {
    return this.fields.filter((field) => field.options.sort)
  }
}

// Helper function to create collection
export function createCollection<
  TName extends string,
  TFields extends readonly FieldDefinition[],
>(
  name: TName,
  fields: TFields,
  options?: {
    default_sorting_field?: TFields[number]['name']
    symbols_to_index?: string[]
    token_separators?: string[]
    enable_nested_fields?: boolean
  },
): Collection<TName, TFields> {
  return new Collection(name, fields, options)
}

// Infer input document type from field definitions (without _collection)
export type InferInputDocumentType<T extends readonly FieldDefinition[]> = {
  [K in T[number] as K['name']]: K extends ObjectField<infer S>
    ? K['options']['optional'] extends true
      ? z.infer<S> | undefined
      : z.infer<S>
    : K extends ObjectArrayField<infer S>
    ? K['options']['optional'] extends true
      ? z.infer<S>[] | undefined
      : z.infer<S>[]
    : K['options']['optional'] extends true
    ? TypesenseToTSType[K['type']] | undefined
    : TypesenseToTSType[K['type']]
}

// Infer document type from field definitions (includes automatic _collection field)
export type InferDocumentType<T extends readonly FieldDefinition[]> = {
  _collection: string
} & InferInputDocumentType<T>

function toTypesenseField(field: FieldDefinition): CollectionFieldSchema {
  return {
    name: field.name,
    type: field.type as FieldType,
    facet: field.options?.facet ?? false,
    optional: field.options?.optional ?? false,
    index: field.options?.index ?? true,
    sort: field.options?.sort ?? false,
    infix: field.options?.infix ?? false,
    num_dim: field.options?.num_dim ?? 1536,
    vec_dist: field.options?.vec_dist ?? 'cosine',
    reference: field.options?.reference ?? undefined,
    range_index: field.options?.range_index ?? false,
  }
}

/**
 * Convert a collection to Typesense schema format
 */
export function toTypesenseSchema<
  TName extends string,
  TFields extends readonly FieldDefinition[],
>(collection: Collection<TName, TFields>) {
  return {
    name: collection.name,
    fields: [
      {
        name: '_collection',
        type: 'string',
        facet: false,
        index: false,
      },
      ...collection.fields.map(toTypesenseField),
    ],
    // token_separators: collection.options.token_separators,
    // symbols_to_index: collection.options.symbols_to_index,
    // default_sorting_field: collection.options.default_sorting_field,
  }
}
