import { Collection, InferDocumentType } from './collection'
import { FieldDefinition } from './field-types'

// Simple type guard helper functions
export function isFromCollection<
  TName extends string,
  TFields extends readonly FieldDefinition[],
>(
  hit: { _collection: string; document: unknown },
  schema: Collection<TName, TFields>,
): hit is {
  _collection: Collection['name']
  document: InferDocumentType<Collection['fields']>
} {
  return hit._collection === schema.name
}

// Filter hits by collection type
export function filterByCollection<
  TName extends string,
  TFields extends readonly FieldDefinition[],
>(
  hits: Array<{ _collection: string; document: unknown }>,
  schema: Collection<TName, TFields>,
): Array<{
  _collection: TName
  document: InferDocumentType<TFields>
}> {
  return hits.filter(
    (
      hit,
    ): hit is {
      _collection: TName
      document: InferDocumentType<TFields>
    } => isFromCollection(hit, schema),
  )
}

// Group hits by collection name
export function groupByCollection(
  hits: Array<{ _collection: string; document: unknown }>,
): Record<string, Array<{ _collection: string; document: unknown }>> {
  const groups: Record<
    string,
    Array<{ _collection: string; document: unknown }>
  > = {}

  for (const hit of hits) {
    if (!groups[hit._collection]) {
      groups[hit._collection] = []
    }
    groups[hit._collection].push(hit)
  }

  return groups
}

// Get collection name from hit
export function getCollectionName(hit: { _collection: string }): string {
  return hit._collection
}

// Validate and cast hit to specific type with error handling
export function validateHit<
  TName extends string,
  TFields extends readonly FieldDefinition[],
>(
  hit: { _collection: string; document: unknown },
  schema: Collection<TName, TFields>,
): {
  _collection: TName
  document: InferDocumentType<TFields>
} | null {
  if (!isFromCollection(hit, schema)) {
    return null
  }

  try {
    // Validate the document against the schema
    const validatedDocument = schema.validateDocument(hit.document)
    return {
      ...hit,
      _collection: hit._collection as TName,
      document: validatedDocument as InferDocumentType<TFields>,
    }
  } catch {
    return null
  }
}

// Get schema for a hit (requires schema map)
export function getSchemaForHit(
  hit: { _collection: string },
  schemaMap: Map<string, Collection<string, FieldDefinition[]>>,
): Collection<string, FieldDefinition[]> | undefined {
  return schemaMap.get(hit._collection)
}
