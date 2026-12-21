// A checked key indexes a cell of its own kind, even when the host only
// learns the column names at runtime.
declare const column: unique symbol;
export type Column<K extends string> = string & { readonly [column]: K };

/** The names of a row's fields whose values fit `Value`. Rows that are arrays,
 * such as tuples, have no field names: read them with a function. */
export type FieldOf<Row, Value> = Row extends readonly unknown[]
  ? never
  : {
      [Key in Extract<keyof Row, string>]-?: Row[Key] extends Value
        ? Key
        : never;
    }[Extract<keyof Row, string>];

/** Reads a value from each row: the name of a field that holds it, such as
 * `'revenue'`, or a function for anything computed. */
// Rows alone decide `Row`; an accessor only has to fit it.
export type RowField<Row, Value> =
  | FieldOf<NoInfer<Row>, Value>
  | ((row: NoInfer<Row>) => Value);

export function fieldReader<Row, Value>(
  field: RowField<Row, Value>
): (row: Row) => Value {
  return typeof field === 'function' ? field : row => row[field] as Value;
}
