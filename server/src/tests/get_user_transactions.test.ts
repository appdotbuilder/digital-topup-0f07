import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, productsTable, transactionsTable } from '../db/schema';
import { type GetUserTransactionsInput } from '../schema';
import { getUserTransactions } from '../handlers/get_user_transactions';
import { eq } from 'drizzle-orm';

describe('getUserTransactions', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  // Test data setup
  let regularUser: any;
  let adminUser: any;
  let otherUser: any;
  let product: any;
  let transaction1: any;
  let transaction2: any;
  let transaction3: any;

  beforeEach(async () => {
    // Create test users
    const users = await db.insert(usersTable)
      .values([
        {
          email: 'user@example.com',
          password_hash: 'hashedpassword',
          first_name: 'John',
          last_name: 'Doe',
          is_admin: false,
          referral_code: 'REF001'
        },
        {
          email: 'admin@example.com',
          password_hash: 'hashedpassword',
          first_name: 'Admin',
          last_name: 'User',
          is_admin: true,
          referral_code: 'REF002'
        },
        {
          email: 'other@example.com',
          password_hash: 'hashedpassword',
          first_name: 'Other',
          last_name: 'User',
          is_admin: false,
          referral_code: 'REF003'
        }
      ])
      .returning()
      .execute();

    regularUser = users[0];
    adminUser = users[1];
    otherUser = users[2];

    // Create test product
    const products = await db.insert(productsTable)
      .values({
        name: 'Telkomsel 10K',
        description: 'Pulsa Telkomsel 10.000',
        category: 'PULSA',
        provider: 'Telkomsel',
        denomination: '10000.00',
        price: '10500.00',
        cost_price: '10200.00',
        is_active: true,
        sort_order: 1
      })
      .returning()
      .execute();

    product = products[0];

    // Create test transactions
    const transactions = await db.insert(transactionsTable)
      .values([
        {
          user_id: regularUser.id,
          product_id: product.id,
          customer_identifier: '081234567890',
          amount: '10500.00',
          status: 'SUCCESS',
          provider_transaction_id: 'TRX123456789',
          provider_response: '{"status":"SUCCESS","message":"Transaction completed"}',
          notes: 'Test transaction 1'
        },
        {
          user_id: regularUser.id,
          product_id: product.id,
          customer_identifier: '081234567891',
          amount: '10500.00',
          status: 'PENDING',
          provider_transaction_id: null,
          provider_response: null,
          notes: 'Test transaction 2'
        },
        {
          user_id: otherUser.id,
          product_id: product.id,
          customer_identifier: '081234567892',
          amount: '10500.00',
          status: 'SUCCESS',
          provider_transaction_id: 'TRX987654321',
          provider_response: '{"status":"SUCCESS","message":"Transaction completed"}',
          notes: 'Test transaction 3'
        }
      ])
      .returning()
      .execute();

    transaction1 = transactions[0];
    transaction2 = transactions[1];
    transaction3 = transactions[2];
  });

  it('should return user\'s own transactions for regular user', async () => {
    const result = await getUserTransactions(regularUser.id);

    expect(result).toHaveLength(2);
    
    // Verify all returned transactions belong to the user
    result.forEach(transaction => {
      expect(transaction.user_id).toBe(regularUser.id);
    });

    // Verify transaction details
    const successTx = result.find(tx => tx.status === 'SUCCESS');
    expect(successTx).toBeDefined();
    expect(successTx!.customer_identifier).toBe('081234567890');
    expect(successTx!.amount).toBe(10500);
    expect(typeof successTx!.amount).toBe('number');
    
    // Verify product data is included and numeric fields are converted
    expect(successTx!.product.name).toBe('Telkomsel 10K');
    expect(successTx!.product.denomination).toBe(10000);
    expect(successTx!.product.price).toBe(10500);
    expect(successTx!.product.cost_price).toBe(10200);
    expect(typeof successTx!.product.denomination).toBe('number');
    expect(typeof successTx!.product.price).toBe('number');
    expect(typeof successTx!.product.cost_price).toBe('number');
    
    // Verify user data is included (limited fields)
    expect(successTx!.user.id).toBe(regularUser.id);
    expect(successTx!.user.email).toBe('user@example.com');
    expect(successTx!.user.first_name).toBe('John');
    expect(successTx!.user.last_name).toBe('Doe');
  });

  it('should return all transactions for admin user when no user_id specified', async () => {
    const result = await getUserTransactions(adminUser.id);

    expect(result).toHaveLength(3);
    
    // Verify transactions from different users are included
    const userIds = result.map(tx => tx.user_id);
    expect(userIds).toContain(regularUser.id);
    expect(userIds).toContain(otherUser.id);
  });

  it('should return specific user transactions for admin when user_id provided', async () => {
    const input: GetUserTransactionsInput = {
      user_id: regularUser.id
    };

    const result = await getUserTransactions(adminUser.id, input);

    expect(result).toHaveLength(2);
    
    // Verify all returned transactions belong to the specified user
    result.forEach(transaction => {
      expect(transaction.user_id).toBe(regularUser.id);
    });
  });

  it('should not allow regular user to access other user\'s transactions', async () => {
    const input: GetUserTransactionsInput = {
      user_id: otherUser.id
    };

    const result = await getUserTransactions(regularUser.id, input);

    // Regular user should still see their own transactions, not the requested user's transactions
    expect(result).toHaveLength(2);
    
    // Verify all returned transactions belong to the current user, not the requested user
    result.forEach(transaction => {
      expect(transaction.user_id).toBe(regularUser.id);
      expect(transaction.user_id).not.toBe(otherUser.id);
    });
  });

  it('should filter transactions by status', async () => {
    const input: GetUserTransactionsInput = {
      status: 'SUCCESS'
    };

    const result = await getUserTransactions(regularUser.id, input);

    expect(result).toHaveLength(1);
    expect(result[0].status).toBe('SUCCESS');
    expect(result[0].customer_identifier).toBe('081234567890');
  });

  it('should apply limit and offset pagination', async () => {
    const input: GetUserTransactionsInput = {
      limit: 1,
      offset: 0
    };

    const result = await getUserTransactions(regularUser.id, input);

    expect(result).toHaveLength(1);
    
    // Test with offset
    const inputWithOffset: GetUserTransactionsInput = {
      limit: 1,
      offset: 1
    };

    const resultWithOffset = await getUserTransactions(regularUser.id, inputWithOffset);
    
    expect(resultWithOffset).toHaveLength(1);
    expect(result[0].id).not.toBe(resultWithOffset[0].id);
  });

  it('should order transactions by created_at DESC (newest first)', async () => {
    const result = await getUserTransactions(regularUser.id);

    expect(result).toHaveLength(2);
    
    // Verify ordering - newer transaction should come first
    for (let i = 0; i < result.length - 1; i++) {
      expect(result[i].created_at >= result[i + 1].created_at).toBe(true);
    }
  });

  it('should use default pagination when not specified', async () => {
    const result = await getUserTransactions(regularUser.id);

    // Should return results (default limit should be applied)
    expect(result).toHaveLength(2);
  });

  it('should handle admin filtering by status across all users', async () => {
    const input: GetUserTransactionsInput = {
      status: 'SUCCESS'
    };

    const result = await getUserTransactions(adminUser.id, input);

    expect(result).toHaveLength(2); // Both SUCCESS transactions
    result.forEach(transaction => {
      expect(transaction.status).toBe('SUCCESS');
    });
  });

  it('should return empty array when no transactions match filters', async () => {
    const input: GetUserTransactionsInput = {
      status: 'FAILED'
    };

    const result = await getUserTransactions(regularUser.id, input);

    expect(result).toHaveLength(0);
  });

  it('should handle user with no transactions', async () => {
    // Create a new user with no transactions
    const newUsers = await db.insert(usersTable)
      .values({
        email: 'newuser@example.com',
        password_hash: 'hashedpassword',
        first_name: 'New',
        last_name: 'User',
        is_admin: false,
        referral_code: 'REF004'
      })
      .returning()
      .execute();

    const newUser = newUsers[0];
    const result = await getUserTransactions(newUser.id);

    expect(result).toHaveLength(0);
  });
});