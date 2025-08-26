import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, productsTable, transactionsTable } from '../db/schema';
import { type UpdateTransactionStatusInput } from '../schema';
import { updateTransactionStatus } from '../handlers/update_transaction_status';
import { eq } from 'drizzle-orm';

describe('updateTransactionStatus', () => {
  let testUserId: number;
  let testProductId: number;
  let testTransactionId: number;

  beforeEach(async () => {
    await createDB();

    // Create test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        password_hash: 'hashedpassword',
        first_name: 'John',
        last_name: 'Doe',
        referral_code: 'TESTREF123'
      })
      .returning()
      .execute();
    testUserId = userResult[0].id;

    // Create test product
    const productResult = await db.insert(productsTable)
      .values({
        name: 'Test Pulsa',
        category: 'PULSA',
        provider: 'Telkomsel',
        denomination: '10000',
        price: '10500',
        cost_price: '9500'
      })
      .returning()
      .execute();
    testProductId = productResult[0].id;

    // Create test transaction
    const transactionResult = await db.insert(transactionsTable)
      .values({
        user_id: testUserId,
        product_id: testProductId,
        customer_identifier: '081234567890',
        amount: '10500',
        status: 'PENDING'
      })
      .returning()
      .execute();
    testTransactionId = transactionResult[0].id;
  });

  afterEach(resetDB);

  it('should update transaction status successfully', async () => {
    const input: UpdateTransactionStatusInput = {
      id: testTransactionId,
      status: 'SUCCESS'
    };

    const result = await updateTransactionStatus(input);

    expect(result).toBeTruthy();
    expect(result!.id).toEqual(testTransactionId);
    expect(result!.status).toEqual('SUCCESS');
    expect(result!.user_id).toEqual(testUserId);
    expect(result!.product_id).toEqual(testProductId);
    expect(result!.customer_identifier).toEqual('081234567890');
    expect(result!.amount).toEqual(10500); // Numeric conversion
    expect(result!.updated_at).toBeInstanceOf(Date);
  });

  it('should update transaction with all optional fields', async () => {
    const input: UpdateTransactionStatusInput = {
      id: testTransactionId,
      status: 'SUCCESS',
      provider_transaction_id: 'EXT123456',
      provider_response: '{"status": "success", "reference": "ABC123"}',
      notes: 'Transaction completed successfully'
    };

    const result = await updateTransactionStatus(input);

    expect(result).toBeTruthy();
    expect(result!.status).toEqual('SUCCESS');
    expect(result!.provider_transaction_id).toEqual('EXT123456');
    expect(result!.provider_response).toEqual('{"status": "success", "reference": "ABC123"}');
    expect(result!.notes).toEqual('Transaction completed successfully');
  });

  it('should update transaction status to FAILED with error details', async () => {
    const input: UpdateTransactionStatusInput = {
      id: testTransactionId,
      status: 'FAILED',
      provider_response: '{"error": "insufficient_balance"}',
      notes: 'Transaction failed due to insufficient balance'
    };

    const result = await updateTransactionStatus(input);

    expect(result).toBeTruthy();
    expect(result!.status).toEqual('FAILED');
    expect(result!.provider_response).toEqual('{"error": "insufficient_balance"}');
    expect(result!.notes).toEqual('Transaction failed due to insufficient balance');
    expect(result!.provider_transaction_id).toBeNull();
  });

  it('should handle null values for optional fields', async () => {
    const input: UpdateTransactionStatusInput = {
      id: testTransactionId,
      status: 'CANCELLED',
      provider_transaction_id: null,
      provider_response: null,
      notes: null
    };

    const result = await updateTransactionStatus(input);

    expect(result).toBeTruthy();
    expect(result!.status).toEqual('CANCELLED');
    expect(result!.provider_transaction_id).toBeNull();
    expect(result!.provider_response).toBeNull();
    expect(result!.notes).toBeNull();
  });

  it('should persist changes to database', async () => {
    const input: UpdateTransactionStatusInput = {
      id: testTransactionId,
      status: 'PROCESSING',
      provider_transaction_id: 'PROC789'
    };

    await updateTransactionStatus(input);

    // Verify changes persisted in database
    const transactions = await db.select()
      .from(transactionsTable)
      .where(eq(transactionsTable.id, testTransactionId))
      .execute();

    expect(transactions).toHaveLength(1);
    expect(transactions[0].status).toEqual('PROCESSING');
    expect(transactions[0].provider_transaction_id).toEqual('PROC789');
    expect(transactions[0].updated_at).toBeInstanceOf(Date);
    expect(parseFloat(transactions[0].amount)).toEqual(10500);
  });

  it('should return null for non-existent transaction', async () => {
    const input: UpdateTransactionStatusInput = {
      id: 99999, // Non-existent ID
      status: 'SUCCESS'
    };

    const result = await updateTransactionStatus(input);

    expect(result).toBeNull();
  });

  it('should update updated_at timestamp', async () => {
    // Get original transaction
    const originalTransaction = await db.select()
      .from(transactionsTable)
      .where(eq(transactionsTable.id, testTransactionId))
      .execute();

    const originalUpdatedAt = originalTransaction[0].updated_at;

    // Wait a bit to ensure timestamp difference
    await new Promise(resolve => setTimeout(resolve, 10));

    const input: UpdateTransactionStatusInput = {
      id: testTransactionId,
      status: 'SUCCESS'
    };

    const result = await updateTransactionStatus(input);

    expect(result).toBeTruthy();
    expect(result!.updated_at).toBeInstanceOf(Date);
    expect(result!.updated_at.getTime()).toBeGreaterThan(originalUpdatedAt.getTime());
  });

  it('should handle all transaction status values', async () => {
    const statusValues = ['PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', 'CANCELLED'] as const;

    for (const status of statusValues) {
      const input: UpdateTransactionStatusInput = {
        id: testTransactionId,
        status: status
      };

      const result = await updateTransactionStatus(input);

      expect(result).toBeTruthy();
      expect(result!.status).toEqual(status);
    }
  });

  it('should preserve existing data when updating only status', async () => {
    // First update with provider data
    await updateTransactionStatus({
      id: testTransactionId,
      status: 'PROCESSING',
      provider_transaction_id: 'KEEP123',
      notes: 'Keep this note'
    });

    // Then update only status
    const result = await updateTransactionStatus({
      id: testTransactionId,
      status: 'SUCCESS'
    });

    expect(result).toBeTruthy();
    expect(result!.status).toEqual('SUCCESS');
    expect(result!.provider_transaction_id).toEqual('KEEP123');
    expect(result!.notes).toEqual('Keep this note');
  });
});