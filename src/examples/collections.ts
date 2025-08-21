import {
  stringField,
  stringReferenceField,
  int32Field,
  floatField,
  int64Field,
} from '../core/field-types'

import { createCollection } from '../core/collection'

// =============================================================================
// SCHEMA DEFINITIONS
// =============================================================================

// Authors schema - main entity
export const authorsSchema = createCollection('authors', [
  stringField('id'),
  stringField('first_name'),
  stringField('last_name'),
  stringField('email', { optional: true }),
  int32Field('birth_year', { optional: true }),
] as const)

// Books schema with reference to authors
export const booksSchema = createCollection('books', [
  stringField('id'),
  stringField('title'),
  stringField('isbn', { optional: true }),
  int32Field('publication_year'),
  floatField('rating', { optional: true }),
  // Reference field - one book has one author
  stringReferenceField('author_id', 'authors', 'id'),
] as const)

// Publishers schema
export const publishersSchema = createCollection('publishers', [
  stringField('id'),
  stringField('name'),
  stringField('country'),
] as const)

// Book editions schema - one-to-many relationship with books
export const bookEditionsSchema = createCollection('book_editions', [
  stringField('id'),
  stringField('edition_name'),
  floatField('price'),
  int32Field('pages'),
  stringReferenceField('book_id', 'books', 'id'),
  stringReferenceField('publisher_id', 'publishers', 'id'),
] as const)

// Reviews schema - many-to-many through books
export const reviewsSchema = createCollection('reviews', [
  stringField('id'),
  stringField('reviewer_name'),
  int32Field('rating'),
  stringField('comment'),
  int64Field('review_date'),
  stringReferenceField('book_id', 'books', 'id'),
] as const)

// Categories schema
export const categoriesSchema = createCollection('categories', [
  stringField('id'),
  stringField('name'),
  stringField('description', { optional: true }),
] as const)

// Book categories junction table - many-to-many
export const bookCategoriesSchema = createCollection('book_categories', [
  stringField('id'),
  stringReferenceField('book_id', 'books', 'id'),
  stringReferenceField('category_id', 'categories', 'id'),
] as const)
