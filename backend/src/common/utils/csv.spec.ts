import { parseCsv } from './csv';

describe('parseCsv', () => {
  it('parses a simple header and rows', () => {
    const { headers, rows } = parseCsv('brandName,quantity,price\nPanadol,40,47.50\nAugmentin,12,96');
    expect(headers).toEqual(['brandname', 'quantity', 'price']);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({ brandname: 'Panadol', quantity: '40', price: '47.50' });
  });

  it('handles quoted fields with commas, newlines and escaped quotes', () => {
    const csv = 'name,note\n"دوا, باراسيتامول","line one\nline two"\n"quote ""inside""",plain';
    const { rows } = parseCsv(csv);
    expect(rows[0].name).toBe('دوا, باراسيتامول');
    expect(rows[0].note).toBe('line one\nline two');
    expect(rows[1].name).toBe('quote "inside"');
  });

  it('ignores a UTF-8 BOM and blank lines', () => {
    const { headers, rows } = parseCsv('\uFEFFmedicineId,quantity\n\nabc,1\n\n');
    expect(headers).toEqual(['medicineid', 'quantity']);
    expect(rows).toHaveLength(1);
  });

  it('returns empty structures for empty input', () => {
    expect(parseCsv('')).toEqual({ headers: [], rows: [] });
  });
});
