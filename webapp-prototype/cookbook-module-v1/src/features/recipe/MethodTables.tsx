import type { MethodTable } from "../../domain/cookbook/types";

export function MethodTables({ tables = [] }: { tables?: readonly MethodTable[] }) {
  if (tables.length === 0) return null;
  return <div className="method-tables">
    {tables.map((table) => (
      <section className="method-table" aria-labelledby={`method-table-${table.tableId}`} key={table.tableId}>
        <h3 id={`method-table-${table.tableId}`}>{table.title}</h3>
        <table aria-labelledby={`method-table-${table.tableId}`}>
          <thead><tr>{table.columns.map((column) => <th scope="col" key={column}>{column}</th>)}</tr></thead>
          <tbody>{table.rows.map((row) => (
            <tr key={row.rowId}>{row.cells.map((cell, index) => (
              index === 0
                ? <th scope="row" key={`${row.rowId}:${String(index)}`}>{cell}</th>
                : <td key={`${row.rowId}:${String(index)}`}>{cell}</td>
            ))}</tr>
          ))}</tbody>
        </table>
        {table.notes.length > 0 && <ul>{table.notes.map((note) => <li key={note}>{note}</li>)}</ul>}
      </section>
    ))}
  </div>;
}
