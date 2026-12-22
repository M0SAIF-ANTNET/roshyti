import { BadRequestException, ConflictException } from '@nestjs/common';
import { InventoryService, LockedInventoryRow } from './inventory.service';

interface FakeRow extends LockedInventoryRow {
  quantity: number;
  reservedQuantity: number;
}

function makeFakeTx(rows: FakeRow[]) {
  const store = new Map(rows.map((row) => [row.id, { ...row }]));
  const queries: { sql: string; id: string }[] = [];
  const historyWrites: unknown[] = [];
  const reservations: unknown[] = [];

  const tx = {
    $queryRaw: jest.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const id = String(values[0]);
      queries.push({ sql: strings.join('?'), id });
      const row = store.get(id);
      return row ? [{ ...row }] : [];
    }),
    inventory: {
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: { reservedQuantity: { increment: number } } }) => {
        const row = store.get(where.id);
        if (!row) throw new Error('row missing');
        row.reservedQuantity += data.reservedQuantity.increment;
        return { ...row };
      }),
    },
    inventoryHistory: {
      create: jest.fn(async ({ data }: { data: unknown }) => {
        historyWrites.push(data);
        return data;
      }),
    },
    inventoryReservation: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const created = { id: `res-${reservations.length + 1}`, ...data };
        reservations.push(created);
        return created;
      }),
    },
  };

  return { tx, store, queries, historyWrites, reservations };
}

const service = new InventoryService({} as never, {} as never);

describe('InventoryService.reserveLines', () => {
  it('locks the row, then holds the requested units', async () => {
    const { tx, store, queries, reservations } = makeFakeTx([
      { id: '11111111-1111-1111-1111-111111111111', pharmacyId: 'p1', quantity: 10, reservedQuantity: 2, price: '47.50' },
    ]);

    const created = await service.reserveLines(
      tx as never,
      [{ inventoryId: '11111111-1111-1111-1111-111111111111', quantity: 3 }],
      { orderId: 'order-1', actorUserId: 'user-1', ttlMinutes: 30 },
    );

    expect(queries[0].sql).toContain('FOR UPDATE');
    expect(store.get('11111111-1111-1111-1111-111111111111')?.reservedQuantity).toBe(5);
    expect(reservations).toHaveLength(1);
    expect(created[0]).toMatchObject({ inventoryId: '11111111-1111-1111-1111-111111111111', quantity: 3 });
    expect((reservations[0] as { orderId: string }).orderId).toBe('order-1');
  });

  it('refuses to oversell the last units', async () => {
    const { tx, store } = makeFakeTx([
      { id: '22222222-2222-2222-2222-222222222222', pharmacyId: 'p1', quantity: 3, reservedQuantity: 2, price: '10.00' },
    ]);

    await expect(
      service.reserveLines(tx as never, [{ inventoryId: '22222222-2222-2222-2222-222222222222', quantity: 2 }], {
        orderId: 'order-2',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    // The failed attempt must not leave a hold behind.
    expect(store.get('22222222-2222-2222-2222-222222222222')?.reservedQuantity).toBe(2);
  });

  it('locks rows in a stable order so two multi-line orders cannot deadlock', async () => {
    const { tx, queries } = makeFakeTx([
      { id: 'aaaaaaaa-1111-1111-1111-111111111111', pharmacyId: 'p1', quantity: 5, reservedQuantity: 0, price: '5.00' },
      { id: 'bbbbbbbb-1111-1111-1111-111111111111', pharmacyId: 'p2', quantity: 5, reservedQuantity: 0, price: '6.00' },
    ]);

    await service.reserveLines(
      tx as never,
      [
        { inventoryId: 'bbbbbbbb-1111-1111-1111-111111111111', quantity: 1 },
        { inventoryId: 'aaaaaaaa-1111-1111-1111-111111111111', quantity: 1 },
      ],
      { orderId: 'order-3' },
    );

    expect(queries.map((query) => query.id)).toEqual([
      'aaaaaaaa-1111-1111-1111-111111111111',
      'bbbbbbbb-1111-1111-1111-111111111111',
    ]);
  });

  it('rejects a non-positive quantity before touching stock', async () => {
    const { tx, queries } = makeFakeTx([
      { id: '33333333-3333-3333-3333-333333333333', pharmacyId: 'p1', quantity: 5, reservedQuantity: 0, price: '5.00' },
    ]);

    await expect(
      service.reserveLines(tx as never, [{ inventoryId: '33333333-3333-3333-3333-333333333333', quantity: 0 }], {
        orderId: 'order-4',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(queries).toHaveLength(0);
  });

  it('fails when an inventory row disappeared between planning and checkout', async () => {
    const { tx } = makeFakeTx([]);
    await expect(
      service.reserveLines(tx as never, [{ inventoryId: '44444444-4444-4444-4444-444444444444', quantity: 1 }], {
        orderId: 'order-5',
      }),
    ).rejects.toThrow(/no longer exists/);
  });
});
