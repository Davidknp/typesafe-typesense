// Response types used by multiSearch - defined at module scope to avoid class syntax issues

import { Client } from 'typesense'
import {
  Collection,
  InferDocumentType,
  InferInputDocumentType,
} from './collection'
import { SearchParams } from 'node_modules/typesense/lib/Typesense/Types'

// ---------- Multi-search response typing helpers ----------
type SearchHit<TDoc extends { _collection: string }> = {
  document: TDoc
  text_match?: number
  highlights?: Array<{
    field: string
    snippet?: string
    snippets?: string[]
    matched_tokens: string[] | string[][]
    indices?: number[]
  }>
}

type UnionSearchResponse<TDoc extends { _collection: string }> = {
  found: number
  hits: Array<SearchHit<TDoc>>
  search_time_ms: number
  out_of: number
  page: number
}

type FederatedSearchResponse<TDoc extends { _collection: string }> = {
  results: Array<{
    found: number
    hits: Array<SearchHit<TDoc>>
    search_time_ms: number
    out_of: number
    page: number
  }>
}

type ExtractDocFromQuery<Q> = Q extends QueryBuilder<infer TMain, any, any>
  ? InferDocumentType<TMain['fields']>
  : never
type ExtractDocsFromQueries<
  TQueries extends readonly QueryBuilder<any, any, any>[],
> = ExtractDocFromQuery<TQueries[number]>

// Internal interfaces for JOIN builder pattern
interface JoinInclude<
  TCollection extends string = string,
  TFields extends string[] | ['*'] = string[] | ['*'],
> {
  collection: TCollection
  fields: TFields
  strategy?: 'nest' | 'merge' | 'nest_array'
  alias?: string
}

interface JoinFilter {
  collection: string
  condition: string
}

interface JoinSearchParams<TJoins extends JoinInclude[] = JoinInclude[]>
  extends Omit<
    SearchParams<Record<string, any>>,
    'collection' | 'include_fields' | 'filter_by'
  > {
  filter_by?: string
  join_filters?: JoinFilter[]
  join_includes?: TJoins
  include_fields?: string
  join_sort_by?: string
}

// Helper type to find a collection schema by name
type FindCollectionByName<
  TCollections extends readonly Collection[],
  TName extends string,
> = Extract<TCollections[number], { name: TName }>

// Helper type to select specific fields from a schema
type SelectFields<
  TSchema extends Collection,
  TFieldNames extends string[] | ['*'],
> = TFieldNames extends ['*']
  ? Omit<InferDocumentType<TSchema['fields']>, '_collection'> // Don't include _collection in joined docs
  : Pick<
      InferDocumentType<TSchema['fields']>,
      TFieldNames[number] & keyof InferDocumentType<TSchema['fields']>
    >

// Type to construct joined document structure with proper field inference
// For simplicity, all joins return arrays (consistent with nest_array strategy)
type JoinedDocument<
  TMainSchema extends Collection,
  TJoins extends JoinInclude[],
  TCollections extends readonly Collection[],
> = InferDocumentType<TMainSchema['fields']> & {
  [K in TJoins[number] as K['alias'] extends string
    ? K['alias']
    : K['collection']]: K['collection'] extends TCollections[number]['name']
    ? K['strategy'] extends 'merge'
      ? SelectFields<
          FindCollectionByName<TCollections, K['collection']>,
          K['fields']
        > // Merge strategy flattens fields into main document
      : SelectFields<
          FindCollectionByName<TCollections, K['collection']>,
          K['fields']
        >[] // All other strategies return arrays for consistency
    : Record<string, unknown>[] // Fallback for collections not in registry
}

/**
 * Type guard to check if a document belongs to a specific collection schema.
 * Uses the _collection property to narrow union types safely.
 *
 * @param schema - The collection schema to check against
 * @param document - The document to type-check
 * @returns Type predicate for narrowing the document type
 */
export function isDocumentOfCollection<TSchema extends Collection>(
  schema: TSchema,
  document: { _collection: string },
): document is InferDocumentType<TSchema['fields']> {
  return document?._collection === schema.name
}

/**
 * Type-safe search service with JOIN support for Typesense.
 *
 * Provides a fluent API for building complex search queries with:
 * - Single collection queries with JOINs
 * - Multi-collection federated/union searches
 * - Type-safe field access and validation
 * - Full Typesense search parameter support
 *
 * @template TCollections - Array of collection schemas for type safety
 */
export class Index<
  TCollections extends readonly Collection[] = readonly Collection[],
> {
  private collections = new Map<string, Collection>()

  /**
   * Create a new TypesafeSearchService instance.
   *
   * @param client - Typesense client instance
   * @param collections - Array of collection schemas for type validation
   */
  constructor(private client: Client, collections?: TCollections) {
    if (collections) {
      collections.forEach((schema) => {
        this.collections.set(schema.name, schema)
      })
    }
  }

  /**
   * Create a multi-search builder that returns an object with execute() method for consistency.
   * Union search returns merged results, federated search returns separate results per collection.
   */
  multiSearch<
    TQueries extends readonly QueryBuilder<any, any, TCollections>[],
    O extends { union?: boolean } | undefined = undefined,
  >(
    queries: readonly [...TQueries],
    options?: O,
  ): {
    execute(): Promise<
      O extends { union: true }
        ? UnionSearchResponse<ExtractDocsFromQueries<TQueries>>
        : FederatedSearchResponse<ExtractDocsFromQueries<TQueries>>
    >
  } {
    const executeMultiSearch = async (): Promise<any> => {
      const searches = queries.map((queryBuilder) => {
        const params = queryBuilder.getSearchParams()
        return {
          collection: queryBuilder.collectionName,
          ...params,
        }
      })

      const response: any = await this.client.multiSearch.perform({
        searches,
        ...(options?.union && { union: true }),
      })

      if (options?.union) {
        // Union response: merged results
        return {
          found: response.found,
          hits: response.hits,
          search_time_ms: response.search_time_ms,
          out_of: response.out_of,
          page: response.page,
        }
      } else {
        // Federated response: separate results per collection
        return {
          results: response.results,
        }
      }
    }

    return {
      execute: executeMultiSearch,
    }
  }

  /**
   * Helper to create a schema map for advanced operations.
   * @internal
   */
  createSchemaMap(schemas: Collection[]): Map<string, Collection> {
    return new Map(schemas.map((schema) => [schema.name, schema]))
  }

  /**
   * Start a query on a specific collection with full JOIN support.
   *
   * Returns a QueryBuilder that supports:
   * - Text search with configurable fields
   * - JOINs with other collections
   * - Filtering, sorting, pagination
   * - Type-safe result inference
   *
   * @param collectionName - Name of the collection to query (must be registered)
   * @returns QueryBuilder for building the search query
   *
   * @example
   * ```typescript
   * const results = await searchService
   *   .collection('books')
   *   .query('science fiction')           // Search text
   *   .queryFields(['title', 'description'])  // Fields to search
   *   .join('authors', ['name', 'bio'])   // JOIN with authors
   *   .filter('published_year:>2020')     // Filter results
   *   .sortBy('rating:desc')              // Sort by rating
   *   .limit(20)                          // Limit results
   *   .execute()
   * ```
   */
  collection<TCollectionName extends TCollections[number]['name']>(
    collectionName: TCollectionName,
  ) {
    const schema = this.collections.get(collectionName)
    if (!schema) {
      throw new Error(
        `Collection '${collectionName}' not found. Make sure it's registered.`,
      )
    }
    type TSchema = Extract<TCollections[number], { name: TCollectionName }>
    return new QueryBuilder<TSchema, [], TCollections>(schema as TSchema, this)
  }

  // Helper to build Typesense search parameters from JOIN params
  private buildJoinSearchParams(
    params: JoinSearchParams,
  ): Omit<SearchParams<Record<string, any>>, 'collection'> {
    const {
      filter_by,
      join_filters = [],
      join_includes = [],
      include_fields,
      join_sort_by,
      ...otherParams
    } = params

    // Build filter_by string with JOIN filters
    const filterParts: string[] = []

    if (filter_by) {
      filterParts.push(filter_by)
    }

    // Add JOIN filters
    for (const joinFilter of join_filters) {
      filterParts.push(`$${joinFilter.collection}(${joinFilter.condition})`)
    }

    // Build include_fields string with JOIN includes
    const includeFieldsParts: string[] = []

    if (include_fields) {
      includeFieldsParts.push(include_fields)
    }

    // Add JOIN includes
    for (const joinInclude of join_includes) {
      const fields =
        joinInclude.fields[0] === '*' ? '*' : joinInclude.fields.join(',')
      const strategy = joinInclude.strategy
        ? `, strategy: ${joinInclude.strategy}`
        : ''
      const alias = joinInclude.alias ? ` as ${joinInclude.alias}` : ''

      includeFieldsParts.push(
        `$${joinInclude.collection}(${fields}${strategy})${alias}`,
      )
    }

    return {
      ...otherParams,
      filter_by: filterParts.length > 0 ? filterParts.join(' && ') : undefined,
      include_fields:
        includeFieldsParts.length > 0
          ? includeFieldsParts.join(',')
          : undefined,
      sort_by: join_sort_by || otherParams.sort_by,
    }
  }

  // Internal method for builder pattern execution
  async executeQuery<
    TMainSchema extends Collection,
    TJoins extends JoinInclude[],
  >(
    schema: Collection,
    params: JoinSearchParams,
  ): Promise<{
    found: number
    hits: Array<{
      document: JoinedDocument<TMainSchema, TJoins, TCollections>
      highlight?: unknown
      highlights?: unknown[]
      text_match?: number
    }>
    facet_counts?: unknown[]
    search_time_ms: number
    page: number
  }> {
    // Build Typesense search parameters
    const searchParams = this.buildJoinSearchParams(params)

    // Execute search directly on client
    return this.client
      .collections(schema.name)
      .documents()
      .search(searchParams) as any
  }

  /**
   * Index documents in a collection with type safety and validation
   */
  async indexDocuments<TSchema extends Collection>(
    collection: TSchema,
    documents: InferInputDocumentType<TSchema['fields']>[],
  ) {
    const validatedDocuments = collection.prepareDocumentsForIndex(documents)
    return this.client
      .collections(collection.name)
      .documents()
      .import(validatedDocuments, { action: 'create' })
  }

  /**
   * Update documents in a collection with type safety and validation
   */
  async updateDocuments<TSchema extends Collection>(
    collection: TSchema,
    documents: Partial<InferInputDocumentType<TSchema['fields']>>[],
  ) {
    const validatedDocuments = collection.prepareDocumentsForIndex(
      documents as any,
    )
    return this.client
      .collections(collection.name)
      .documents()
      .import(validatedDocuments, { action: 'upsert' })
  }

  /**
   * Get a single document from a collection with type safety
   */
  async getDocument<TSchema extends Collection>(
    collection: TSchema,
    id: string,
  ): Promise<InferDocumentType<TSchema['fields']>> {
    const result = await this.client
      .collections(collection.name)
      .documents(id)
      .retrieve()

    return collection.validateDocument(result)
  }

  /**
   * Delete documents from a collection
   */
  async deleteDocuments<TSchema extends Collection>(
    collection: TSchema,
    ids: string[],
  ) {
    return Promise.all(
      ids.map((id) =>
        this.client.collections(collection.name).documents(id).delete(),
      ),
    )
  }
}

/**
 * Query builder for constructing type-safe search queries with JOIN support.
 *
 * Provides a fluent API for building complex Typesense queries including:
 * - Text search configuration (q, query_by)
 * - JOIN operations with other collections
 * - Filtering, sorting, and pagination
 * - Type-safe result inference based on schema and JOINs
 *
 * @template TMainSchema - The main collection schema being queried
 * @template TJoins - Array of JOIN configurations for type inference
 * @template TCollections - All available collection schemas for JOIN validation
 */
export class QueryBuilder<
  TMainSchema extends Collection,
  TJoins extends JoinInclude[],
  TCollections extends readonly Collection[],
> {
  private joinIncludes: TJoins = [] as any
  private joinFilters: JoinFilter[] = []
  private searchParams: Partial<JoinSearchParams<TJoins>> = {}

  constructor(
    private schema: TMainSchema,
    private searchService: Index<TCollections>,
  ) {}

  /**
   * Get the collection name for this query builder.
   * @internal Used by multi-search operations
   */
  get collectionName(): string {
    return this.schema.name
  }

  /**
   * JOIN with another collection to include related data.
   *
   * Maps to Typesense's `include_fields` parameter with `$collection_name(fields)` syntax.
   * Results are always returned as arrays for consistency (except merge strategy).
   *
   * @param collection - Name of collection to JOIN with (must have reference field)
   * @param fields - Fields to include from joined collection, or ['*'] for all
   * @param options - JOIN configuration options
   * @param options.strategy - How to structure joined data:
   *   - 'nest' (default): Nested object/array `{ books: [{ title, author }] }`
   *   - 'merge': Flatten into main document `{ title, author, book_title }`
   *   - 'nest_array': Force array even for single results `{ books: [{ title }] }`
   * @param options.alias - Custom name for joined field in results
   * @returns New QueryBuilder with JOIN type information
   *
   * @example
   * ```typescript
   * // Basic JOIN with specific fields
   * .join('authors', ['first_name', 'last_name'])
   *
   * // JOIN all fields with custom alias
   * .join('authors', ['*'], { alias: 'writer' })
   *
   * // Merge strategy (flattens fields)
   * .join('authors', ['name'], { strategy: 'merge' })
   * ```
   */
  join<
    TJoinCollection extends TCollections[number]['name'],
    TFields extends string[] | ['*'],
    TNewJoin extends JoinInclude<TJoinCollection, TFields> = JoinInclude<
      TJoinCollection,
      TFields
    >,
  >(
    collection: TJoinCollection,
    fields: TFields,
    options?: {
      strategy?: 'nest' | 'merge' | 'nest_array'
      alias?: string
    },
  ): QueryBuilder<TMainSchema, [...TJoins, TNewJoin], TCollections> {
    ;(this.joinIncludes as any).push({
      collection,
      fields,
      strategy: options?.strategy,
      alias: options?.alias,
    })
    return this as any
  }

  // Filter by joined collection fields
  filterByJoin(collection: string, condition: string) {
    this.joinFilters.push({
      collection,
      condition,
    })
    return this
  }

  // Query configuration - matches Typesense's 'q' parameter
  query(queryText: string) {
    this.searchParams.q = queryText
    return this
  }

  // Query fields configuration - matches Typesense's 'query_by' parameter
  queryFields(fields: string | string[]) {
    this.searchParams.query_by = Array.isArray(fields)
      ? fields.join(',')
      : fields
    return this
  }

  filter(condition: string) {
    this.searchParams.filter_by = condition
    return this
  }

  sortBy(field: string) {
    this.searchParams.sort_by = field
    return this
  }

  sortByJoin(joinSort: string) {
    this.searchParams.join_sort_by = joinSort
    return this
  }

  limit(count: number) {
    this.searchParams.per_page = count
    return this
  }

  page(pageNum: number) {
    this.searchParams.page = pageNum
    return this
  }

  /**
   * Execute the search query and return results.
   *
   * @returns Promise with search results including type-safe document structure
   */
  async execute(): Promise<{
    found: number
    hits: Array<{
      document: JoinedDocument<TMainSchema, TJoins, TCollections>
      highlight?: unknown
      highlights?: unknown[]
      text_match?: number
    }>
    facet_counts?: unknown[]
    search_time_ms: number
    page: number
  }> {
    const params = this.getSearchParams()
    return this.searchService.executeQuery<TMainSchema, TJoins>(
      this.schema,
      params,
    )
  }

  /**
   * Get the built search parameters without executing the query.
   * Used internally for multi-search operations.
   *
   * @internal
   */
  getSearchParams(): JoinSearchParams<TJoins> {
    return {
      ...this.searchParams,
      join_includes: this.joinIncludes,
      join_filters: this.joinFilters,
    }
  }
}
