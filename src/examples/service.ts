import { Client } from 'typesense'
import { isDocumentOfCollection, Index } from '../core/search-service'
import {
  authorsSchema,
  booksSchema,
  bookEditionsSchema,
  reviewsSchema,
  publishersSchema,
  categoriesSchema,
  bookCategoriesSchema,
} from './collections'

// =============================================================================
// USAGE EXAMPLES
// =============================================================================

// initialize the typesense client
const client = new Client({
  nodes: [
    {
      host: 'localhost',
      port: 8108,
      protocol: 'http',
    },
  ],
  apiKey: 'your-api-key',
  numRetries: 3,
  connectionTimeoutSeconds: 10,
  logLevel: 'debug',
})

const registeredCollections = [
  authorsSchema,
  booksSchema,
  bookEditionsSchema,
  reviewsSchema,
  publishersSchema,
  categoriesSchema,
  bookCategoriesSchema,
] as const

const searchService = new Index(client, registeredCollections)

// ==========================================================================
// EXAMPLE 1: One-to-One JOIN - Books with Authors
// ==========================================================================

console.log('=== Example 1: One-to-One JOIN ===')

// Basic JOIN: Query books and join with authors
const booksWithAuthors = await searchService
  .collection('books') // Select collection to query
  .query('famous') // 'q' parameter - the search text
  .queryFields('title') // 'query_by' parameter - fields to search
  .join('authors', ['first_name', 'last_name'])
  .execute()

console.log('Books with authors:', booksWithAuthors.hits?.[0]?.document)
// Result structure: { id, title, author_id, authors: [{ first_name, last_name }] }

// ==========================================================================
// EXAMPLE 2: Fluent API with JOIN Builder
// ==========================================================================

console.log('=== Example 2: Fluent API ===')

const fluentResult = await searchService
  .collection('books')
  .query('science fiction') // Search text
  .queryFields(['title', 'isbn']) // Search multiple fields
  .join('authors', ['*']) // Join with all author fields
  .filterByJoin('authors', 'birth_year:>1950') // Filter by author birth year
  .sortBy('publication_year:desc')
  .limit(10)
  .execute()

console.log(
  'Fluent query result:',
  fluentResult.hits.map((hit) =>
    hit.document.authors.map((author) => author.first_name),
  ),
)

console.log(
  'Fluent query result:',
  fluentResult.hits.map((hit) =>
    hit.document.authors.map((author) => author.birth_year),
  ),
)

// ==========================================================================
// EXAMPLE 3: One-to-Many JOIN - Books with Editions
// ==========================================================================

console.log('=== Example 3: One-to-Many JOIN ===')

const booksWithEditions = await searchService
  .collection('books')
  .query('*')
  .filterByJoin('book_editions', 'id: *') // Include all related editions
  .join('book_editions', ['edition_name', 'price', 'pages'], {
    strategy: 'nest_array',
  })
  .sortBy('title:asc')
  .execute()

console.log('Books with editions:', booksWithEditions.hits[0]?.document)
// Result: { title, book_editions: [{ edition_name, price, pages }, ...] }

// ==========================================================================
// EXAMPLE 4: Complex Filtering with JOINs
// ==========================================================================

console.log('=== Example 4: Complex Filtering ===')

// Find books by authors born after 1970 with ratings > 4.0
const highRatedModernBooks = await searchService
  .collection('books')
  .query('*')
  .filterByJoin('authors', 'birth_year:>1970')
  .filter('rating:>4.0')
  .join('authors', ['first_name', 'last_name', 'birth_year'])
  .join('book_editions', ['price'], { strategy: 'nest_array' })
  .sortByJoin('$authors(birth_year:desc)')
  .execute()

console.log('High-rated modern books:', highRatedModernBooks.hits.length)

// ==========================================================================
// EXAMPLE 5: Many-to-Many JOIN - Books with Categories
// ==========================================================================

console.log('=== Example 5: Many-to-Many JOIN ===')

// Search books in specific categories through junction table
const booksByCategory = await searchService
  .collection('books')
  .query('*')
  .filterByJoin('book_categories', '$categories(name:=Science Fiction)')
  .join('book_categories', ['$categories(name)'], { alias: 'categories' })
  .execute()

console.log('Books in Science Fiction:', booksByCategory.hits.length)

// ==========================================================================
// EXAMPLE 6: Nested JOINs - Books with Editions and Publishers
// ==========================================================================

console.log('=== Example 6: Nested JOINs ===')

// Multiple JOINs in a single query
const booksWithEditionsAndAuthors = await searchService
  .collection('books')
  .query('bestseller')
  .queryFields('title')
  .join('authors', ['first_name', 'last_name'])
  .join('book_editions', ['edition_name', 'price'], {
    strategy: 'nest_array',
  })
  .execute()

console.log('Complex JOIN result:', booksWithEditionsAndAuthors.hits.length)

// ==========================================================================
// EXAMPLE 7: Left JOIN - Authors with or without Books
// ==========================================================================

console.log('=== Example 7: Left JOIN ===')

// Find all authors, including those without books
const allAuthorsWithBooks = await searchService
  .collection('authors')
  .query('*')
  .filter('id:* || $books(id: *)') // Left join syntax
  .join('books', ['title', 'rating'], { strategy: 'nest_array' })
  .execute()

console.log(
  'All authors (with/without books):',
  allAuthorsWithBooks.hits.length,
)

// ==========================================================================
// EXAMPLE 8: Aggregation-style Queries
// ==========================================================================

console.log('=== Example 8: Aggregation-style Queries ===')

// Find books with reviews
const booksWithReviews = await searchService
  .collection('books')
  .query('*')
  .filterByJoin('reviews', 'id: *')
  .join('reviews', ['rating', 'reviewer_name'], { strategy: 'nest_array' })
  .sortBy('rating:desc')
  .execute()

console.log('Books with reviews:', booksWithReviews.hits.length)

// ==========================================================================
// EXAMPLE 9: Multi-Collection Search (Federated & Union)
// ==========================================================================

console.log('=== Example 9: Multi-Collection Search ===')

// Federated search - results grouped by collection (type-safe!)
const federatedResults = await searchService
  .multiSearch(
    [
      searchService
        .collection('books')
        .query('fantasy')
        .queryFields(['title', 'isbn']),
      searchService
        .collection('authors')
        .query('fantasy')
        .queryFields(['first_name', 'last_name']),
    ],
    { union: false },
  )
  .execute()

federatedResults.results.forEach((result, index) => {
  console.log(
    `Collection ${index}: ${result.found} found, ${result.hits.length} hits`,
  )
  console.log(`  Search time: ${result.search_time_ms}ms`)
  // Type-safe access to document fields
  result.hits.forEach((hit) => {
    if (isDocumentOfCollection(booksSchema, hit.document)) {
      // TypeScript now knows this is a book document
      console.log(`  Book: ${hit.document.title}`)
    } else if (isDocumentOfCollection(authorsSchema, hit.document)) {
      // TypeScript now knows this is an author document
      console.log(
        `  Author: ${hit.document.first_name} ${hit.document.last_name}`,
      )
    } else {
      console.log(`  Unknown collection: ${(hit.document as any)._collection}`)
    }
  })
})

// Union search - combined results into single ranked list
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
    ],
    { union: true },
  )
  .execute()

console.log(
  'Union search results:',
  unionResults.found,
  'total found,',
  unionResults.hits.length,
  'hits returned',
)
console.log(`Union search time: ${unionResults.search_time_ms}ms`)
// Type-safe access to union document types
unionResults.hits.forEach((hit, index) => {
  if (isDocumentOfCollection(booksSchema, hit.document)) {
    console.log(
      `  Hit ${index}: Book "${hit.document.title}" (${hit.document.id})`,
    )
  } else if (isDocumentOfCollection(authorsSchema, hit.document)) {
    console.log(
      `  Hit ${index}: Author "${hit.document.first_name} ${hit.document.last_name}" (${hit.document.id})`,
    )
  } else {
    console.log(
      `  Hit ${index}: Unknown collection (${
        (hit.document as any)._collection
      })`,
    )
  }
  console.log(`    Text match: ${hit.text_match}`)
})
