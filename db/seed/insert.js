/**
 * Multi-row parameterised INSERT for seed data. Table and column names come from
 * this codebase, never from user input.
 */

const MAX_PARAMS = 60_000; // PostgreSQL allows 65,535 bind parameters per statement.

const quoteIdent = (name) => `"${name.replaceAll('"', '""')}"`;

/**
 * @param {import('pg').ClientBase} client
 * @param {string} table
 * @param {Record<string, unknown>[]} rows all rows share the first row's columns
 */
export async function insertRows(client, table, rows) {
  if (rows.length === 0) return;
  const columns = Object.keys(rows[0]);
  const chunkSize = Math.max(1, Math.floor(MAX_PARAMS / columns.length));
  const columnList = columns.map(quoteIdent).join(', ');

  for (let offset = 0; offset < rows.length; offset += chunkSize) {
    const chunk = rows.slice(offset, offset + chunkSize);
    const params = [];
    const tuples = chunk.map((row) => {
      const placeholders = columns.map((column) => {
        params.push(row[column]);
        return `$${params.length}`;
      });
      return `(${placeholders.join(', ')})`;
    });
    await client.query(
      `INSERT INTO ${quoteIdent(table)} (${columnList}) VALUES ${tuples.join(', ')}`,
      params,
    );
  }
}
