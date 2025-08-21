# Typesafe Typesense Client (WIP)

A fully typesafe Typesense client with Zod validation, JOIN support, and database-style schema management.

## Features

- **Type-Safe Collections**: Full TypeScript inference from schemas to documents
- **JOIN Support**: Type-safe JOINs between collections with field inference
- **Multi-Search**: Union and federated search across collections
- **Runtime Validation**: Zod validation for all operations
- **Migration Support**: Built-in tools for schema evolution

## Usage

```typescript
import { Client } from 'typesense'
import { Index, Collection, createCollection } from '@yourorg/typesense'
import { stringField, int32Field } from '@yourorg/typesense/field-types'

// Define collection schemas
const booksSchema = createCollection('books', [
  stringField('id'),
  stringField('title'),
  stringField('isbn'),
  int32Field('publication_year'),
  stringField('author_id'),
] as const)

const authorsSchema = createCollection('authors', [
  stringField('id'),
  stringField('first_name'),
  stringField('last_name'),
  int32Field('birth_year'),
] as const)

// Initialize client and search service
const client = new Client({
  nodes: [{ host: 'localhost', port: 8108, protocol: 'http' }],
  apiKey: 'your-api-key',
})

const searchService = new Index(client, [booksSchema, authorsSchema] as const)

// Basic search with JOINs
const results = await searchService
  .collection('books')
  .query('science fiction')
  .queryFields(['title', 'isbn'])
  .join('authors', ['first_name', 'last_name'])
  .filterByJoin('authors', 'birth_year:>1950')
  .sortBy('publication_year:desc')
  .limit(10)
  .execute()

// Results are fully typed
console.log(results.hits[0].document.title) // Book title
console.log(results.hits[0].document.authors[0].first_name) // Author name

// Multi-collection search
const unionResults = await searchService
  .multiSearch(
    [
      searchService
        .collection('books')
        .query('programming')
        .queryFields(['title', 'isbn']),
      searchService
        .collection('authors')
        .query('programming')
        .queryFields(['first_name', 'last_name']),
    ] as const,
    { union: true },
  )
  .execute()

// Type-safe document handling
unionResults.hits.forEach((hit) => {
  if (isDocumentOfCollection(booksSchema, hit.document)) {
    console.log(`Book: ${hit.document.title}`)
  } else if (isDocumentOfCollection(authorsSchema, hit.document)) {
    console.log(`Author: ${hit.document.first_name} ${hit.document.last_name}`)
  }
})

// Federated search (separate results per collection)
const federatedResults = await searchService
  .multiSearch(
    [
      searchService.collection('books').query('fantasy'),
      searchService.collection('authors').query('fantasy'),
    ] as const,
    { union: false },
  )
  .execute()

federatedResults.results.forEach((result) => {
  console.log(`Found ${result.found} documents`)
})
```

## Schema Management

Collections can be managed using the migration tool:

```typescript
import { TypesenseMigrator } from '@yourorg/typesense'
import { booksSchema, authorsSchema } from './collections'

const migrator = new TypesenseMigrator(client)

// Create collections
await migrator.createCollection(booksSchema)
await migrator.createCollection(authorsSchema)

// Delete collections
await migrator.deleteCollection(booksSchema)
```

## Core Concepts

### Collection (`collection.ts`)

- Type-safe collection configuration
- Document validation with Zod
- Schema to Typesense conversion

### Search Service (`search-service.ts`)

- Fluent query builder API
- JOIN support with type inference
- Multi-collection search (union/federated)
- Document operations (index/update/delete)

### Field Types (`field-types.ts`)

- Field definition with validation
- Type mappings (Typesense ↔ TypeScript)
- Field options (facet, sort, etc.)

### Migration (`migrate.ts`)

- Collection creation/deletion
- Schema management utilities
