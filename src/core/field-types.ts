import type { CollectionCreateSchema } from 'typesense/lib/Typesense/Collections'
import { z, type ZodSchema, type ZodType } from 'zod'

// Typesense field types mapping
const TYPESENSE_FIELD_TYPES = {
  string: 'string',
  'string[]': 'string[]',
  int32: 'int32',
  'int32[]': 'int32[]',
  int64: 'int64',
  'int64[]': 'int64[]',
  float: 'float',
  'float[]': 'float[]',
  bool: 'bool',
  'bool[]': 'bool[]',
  object: 'object',
  'object[]': 'object[]',
  auto: 'auto',
} as const

export type TypesenseFieldType = keyof typeof TYPESENSE_FIELD_TYPES

// Type mapping from Typesense types to TypeScript/Zod types
export type TypesenseToTSType = {
  string: string
  'string[]': string[]
  int32: number
  'int32[]': number[]
  int64: number
  'int64[]': number[]
  float: number
  'float[]': number[]
  bool: boolean
  'bool[]': boolean[]
  object: Record<string, unknown>
  'object[]': Record<string, unknown>[]
  auto: unknown
}

// Base field options
interface BaseFieldOptions {
  facet?: boolean
  optional?: boolean
  index?: boolean
  sort?: boolean
  infix?: boolean
  locale?: string
  num_dim?: number
  vec_dist?: 'cosine' | 'ip'
  reference?: string
  async_reference?: boolean
  range_index?: boolean
}

// Field definition class
export abstract class FieldDefinition<
  T extends TypesenseFieldType = TypesenseFieldType,
> {
  constructor(
    public readonly name: string,
    public readonly type: T,
    public readonly options: BaseFieldOptions = {},
  ) {}

  // Convert to Typesense field schema
  toTypesenseField(): CollectionCreateSchema['fields'][0] {
    return {
      name: this.name,
      type: TYPESENSE_FIELD_TYPES[this.type],
      facet: this.options.facet,
      optional: this.options.optional,
      index: this.options.index,
      sort: this.options.sort,
      infix: this.options.infix,
      locale: this.options.locale,
      num_dim: this.options.num_dim,
      vec_dist: this.options.vec_dist,
      reference: this.options.reference,
      async_reference: this.options.async_reference,
    }
  }

  // Get the Zod schema for validation
  abstract getZodSchema(): ZodType

  // Validate a value against this field
  validate(value: unknown): unknown {
    return this.getZodSchema().parse(value)
  }

  // Check if value is valid
  isValid(value: unknown): boolean {
    return this.getZodSchema().safeParse(value).success
  }
}

// String field
export class StringField extends FieldDefinition<'string'> {
  getZodSchema() {
    const schema = z.string()
    return this.options.optional ? schema.optional() : schema
  }
}

// String array field
export class StringArrayField extends FieldDefinition<'string[]'> {
  getZodSchema() {
    const schema = z.array(z.string())
    return this.options.optional ? schema.optional() : schema
  }
}

// Number fields
export class Int32Field extends FieldDefinition<'int32'> {
  getZodSchema() {
    const schema = z.number().int()
    return this.options.optional ? schema.optional() : schema
  }
}

export class Int32ArrayField extends FieldDefinition<'int32[]'> {
  getZodSchema() {
    const schema = z.array(z.number().int())
    return this.options.optional ? schema.optional() : schema
  }
}

export class Int64Field extends FieldDefinition<'int64'> {
  getZodSchema() {
    const schema = z.number().int()
    return this.options.optional ? schema.optional() : schema
  }
}

export class Int64ArrayField extends FieldDefinition<'int64[]'> {
  getZodSchema() {
    const schema = z.array(z.number().int())
    return this.options.optional ? schema.optional() : schema
  }
}

export class FloatField extends FieldDefinition<'float'> {
  getZodSchema() {
    const schema = z.number()
    return this.options.optional ? schema.optional() : schema
  }
}

export class FloatArrayField extends FieldDefinition<'float[]'> {
  getZodSchema() {
    const schema = z.array(z.number())
    return this.options.optional ? schema.optional() : schema
  }
}

// Boolean fields
export class BoolField extends FieldDefinition<'bool'> {
  getZodSchema() {
    const schema = z.boolean()
    return this.options.optional ? schema.optional() : schema
  }
}

export class BoolArrayField extends FieldDefinition<'bool[]'> {
  getZodSchema() {
    const schema = z.array(z.boolean())
    return this.options.optional ? schema.optional() : schema
  }
}

// Object fields with Zod schemas
export class ObjectField<
  TSchema extends ZodSchema = ZodSchema,
> extends FieldDefinition<'object'> {
  constructor(
    name: string,
    private schema: TSchema,
    options: BaseFieldOptions = {},
  ) {
    super(name, 'object', options)
  }

  getZodSchema() {
    return this.options.optional ? this.schema.optional() : this.schema
  }

  // Get the inner schema
  getInnerSchema(): TSchema {
    return this.schema
  }
}

export class ObjectArrayField<
  TSchema extends ZodSchema = ZodSchema,
> extends FieldDefinition<'object[]'> {
  constructor(
    name: string,
    private schema: TSchema,
    options: BaseFieldOptions = {},
  ) {
    super(name, 'object[]', options)
  }

  getZodSchema() {
    const arraySchema = z.array(this.schema)
    return this.options.optional ? arraySchema.optional() : arraySchema
  }

  // Get the inner schema
  getInnerSchema(): TSchema {
    return this.schema
  }
}

// Auto field
export class AutoField extends FieldDefinition<'auto'> {
  getZodSchema() {
    const schema = z.unknown()
    return this.options.optional ? schema.optional() : schema
  }
}

// Reference fields - extend existing field types but add reference metadata
export class StringReferenceField extends StringField {
  constructor(
    name: string,
    public readonly referencedCollection: string,
    public readonly referencedField: string,
    options: BaseFieldOptions = {},
  ) {
    super(name, 'string', {
      ...options,
      reference: `${referencedCollection}.${referencedField}`,
    })
  }
}

export class StringArrayReferenceField extends StringArrayField {
  constructor(
    name: string,
    public readonly referencedCollection: string,
    public readonly referencedField: string,
    options: BaseFieldOptions = {},
  ) {
    super(name, 'string[]', {
      ...options,
      reference: `${referencedCollection}.${referencedField}`,
    })
  }
}

export class Int32ReferenceField extends Int32Field {
  constructor(
    name: string,
    public readonly referencedCollection: string,
    public readonly referencedField: string,
    options: BaseFieldOptions = {},
  ) {
    super(name, 'int32', {
      ...options,
      reference: `${referencedCollection}.${referencedField}`,
    })
  }
}

export class Int32ArrayReferenceField extends Int32ArrayField {
  constructor(
    name: string,
    public readonly referencedCollection: string,
    public readonly referencedField: string,
    options: BaseFieldOptions = {},
  ) {
    super(name, 'int32[]', {
      ...options,
      reference: `${referencedCollection}.${referencedField}`,
    })
  }
}

export class Int64ReferenceField extends Int64Field {
  constructor(
    name: string,
    public readonly referencedCollection: string,
    public readonly referencedField: string,
    options: BaseFieldOptions = {},
  ) {
    super(name, 'int64', {
      ...options,
      reference: `${referencedCollection}.${referencedField}`,
    })
  }
}

export class Int64ArrayReferenceField extends Int64ArrayField {
  constructor(
    name: string,
    public readonly referencedCollection: string,
    public readonly referencedField: string,
    options: BaseFieldOptions = {},
  ) {
    super(name, 'int64[]', {
      ...options,
      reference: `${referencedCollection}.${referencedField}`,
    })
  }
}

// Helper functions to create fields
export function stringField<TName extends string>(
  name: TName,
  options?: BaseFieldOptions,
): StringField & { name: TName } {
  return new StringField(name, 'string', options) as StringField & {
    name: TName
  }
}

export function stringArrayField<TName extends string>(
  name: TName,
  options?: BaseFieldOptions,
): StringArrayField & { name: TName } {
  return new StringArrayField(name, 'string[]', options) as StringArrayField & {
    name: TName
  }
}

export function int32Field<TName extends string>(
  name: TName,
  options?: BaseFieldOptions,
): Int32Field & { name: TName } {
  return new Int32Field(name, 'int32', options) as Int32Field & { name: TName }
}

export function int32ArrayField<TName extends string>(
  name: TName,
  options?: BaseFieldOptions,
): Int32ArrayField & { name: TName } {
  return new Int32ArrayField(name, 'int32[]', options) as Int32ArrayField & {
    name: TName
  }
}

export function int64Field<TName extends string>(
  name: TName,
  options?: BaseFieldOptions,
): Int64Field & { name: TName } {
  return new Int64Field(name, 'int64', options) as Int64Field & { name: TName }
}

export function int64ArrayField<TName extends string>(
  name: TName,
  options?: BaseFieldOptions,
): Int64ArrayField & { name: TName } {
  return new Int64ArrayField(name, 'int64[]', options) as Int64ArrayField & {
    name: TName
  }
}

export function floatField<TName extends string>(
  name: TName,
  options?: BaseFieldOptions,
): FloatField & { name: TName } {
  return new FloatField(name, 'float', options) as FloatField & { name: TName }
}

export function floatArrayField<TName extends string>(
  name: TName,
  options?: BaseFieldOptions,
): FloatArrayField & { name: TName } {
  return new FloatArrayField(name, 'float[]', options) as FloatArrayField & {
    name: TName
  }
}

export function boolField<TName extends string>(
  name: TName,
  options?: BaseFieldOptions,
): BoolField & { name: TName } {
  return new BoolField(name, 'bool', options) as BoolField & { name: TName }
}

export function boolArrayField<TName extends string>(
  name: TName,
  options?: BaseFieldOptions,
): BoolArrayField & { name: TName } {
  return new BoolArrayField(name, 'bool[]', options) as BoolArrayField & {
    name: TName
  }
}

export function objectField<T extends ZodSchema>(
  name: string,
  schema: T,
  options?: BaseFieldOptions,
): ObjectField<T> {
  return new ObjectField(name, schema, options)
}

export function objectArrayField<T extends ZodSchema>(
  name: string,
  schema: T,
  options?: BaseFieldOptions,
): ObjectArrayField<T> {
  return new ObjectArrayField(name, schema, options)
}

export function autoField(name: string, options?: BaseFieldOptions): AutoField {
  return new AutoField(name, 'auto', options)
}

// Reference field helper functions
export function stringReferenceField<TName extends string>(
  name: TName,
  referencedCollection: string,
  referencedField: string,
  options?: BaseFieldOptions,
): StringReferenceField & { name: TName } {
  return new StringReferenceField(
    name,
    referencedCollection,
    referencedField,
    options,
  ) as StringReferenceField & { name: TName }
}

export function stringArrayReferenceField(
  name: string,
  referencedCollection: string,
  referencedField: string,
  options?: BaseFieldOptions,
): StringArrayReferenceField {
  return new StringArrayReferenceField(
    name,
    referencedCollection,
    referencedField,
    options,
  )
}

export function int32ReferenceField(
  name: string,
  referencedCollection: string,
  referencedField: string,
  options?: BaseFieldOptions,
): Int32ReferenceField {
  return new Int32ReferenceField(
    name,
    referencedCollection,
    referencedField,
    options,
  )
}

export function int32ArrayReferenceField(
  name: string,
  referencedCollection: string,
  referencedField: string,
  options?: BaseFieldOptions,
): Int32ArrayReferenceField {
  return new Int32ArrayReferenceField(
    name,
    referencedCollection,
    referencedField,
    options,
  )
}

export function int64ReferenceField(
  name: string,
  referencedCollection: string,
  referencedField: string,
  options?: BaseFieldOptions,
): Int64ReferenceField {
  return new Int64ReferenceField(
    name,
    referencedCollection,
    referencedField,
    options,
  )
}

export function int64ArrayReferenceField(
  name: string,
  referencedCollection: string,
  referencedField: string,
  options?: BaseFieldOptions,
): Int64ArrayReferenceField {
  return new Int64ArrayReferenceField(
    name,
    referencedCollection,
    referencedField,
    options,
  )
}
