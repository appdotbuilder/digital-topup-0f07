import { db } from '../db';
import { transactionsTable, productsTable, usersTable } from '../db/schema';
import { type GetUserTransactionsInput, type TransactionWithDetails } from '../schema';
import { eq, desc, and, type SQL } from 'drizzle-orm';

export const getAllTransactions = async (input?: GetUserTransactionsInput): Promise<TransactionWithDetails[]> => {
  try {
    // Set default values
    const limit = input?.limit || 50;
    const offset = input?.offset || 0;

    // Build conditions array
    const conditions: SQL<unknown>[] = [];

    if (input?.user_id !== undefined) {
      conditions.push(eq(transactionsTable.user_id, input.user_id));
    }

    if (input?.status) {
      conditions.push(eq(transactionsTable.status, input.status));
    }

    // Build base query with joins and apply all clauses in one chain
    const query = db.select({
      // Transaction fields
      id: transactionsTable.id,
      user_id: transactionsTable.user_id,
      product_id: transactionsTable.product_id,
      customer_identifier: transactionsTable.customer_identifier,
      amount: transactionsTable.amount,
      status: transactionsTable.status,
      provider_transaction_id: transactionsTable.provider_transaction_id,
      provider_response: transactionsTable.provider_response,
      notes: transactionsTable.notes,
      created_at: transactionsTable.created_at,
      updated_at: transactionsTable.updated_at,
      // Product fields
      product: {
        id: productsTable.id,
        name: productsTable.name,
        description: productsTable.description,
        category: productsTable.category,
        provider: productsTable.provider,
        denomination: productsTable.denomination,
        price: productsTable.price,
        cost_price: productsTable.cost_price,
        is_active: productsTable.is_active,
        sort_order: productsTable.sort_order,
        created_at: productsTable.created_at,
        updated_at: productsTable.updated_at
      },
      // User fields
      user: {
        id: usersTable.id,
        email: usersTable.email,
        first_name: usersTable.first_name,
        last_name: usersTable.last_name
      }
    })
    .from(transactionsTable)
    .innerJoin(productsTable, eq(transactionsTable.product_id, productsTable.id))
    .innerJoin(usersTable, eq(transactionsTable.user_id, usersTable.id))
    .where(conditions.length > 0 
      ? (conditions.length === 1 ? conditions[0] : and(...conditions))
      : undefined
    )
    .orderBy(desc(transactionsTable.created_at))
    .limit(limit)
    .offset(offset);

    const results = await query.execute();

    // Transform results to match TransactionWithDetails schema
    return results.map(result => ({
      id: result.id,
      user_id: result.user_id,
      product_id: result.product_id,
      customer_identifier: result.customer_identifier,
      amount: parseFloat(result.amount), // Convert numeric to number
      status: result.status,
      provider_transaction_id: result.provider_transaction_id,
      provider_response: result.provider_response,
      notes: result.notes,
      created_at: result.created_at,
      updated_at: result.updated_at,
      product: {
        ...result.product,
        denomination: parseFloat(result.product.denomination),
        price: parseFloat(result.product.price),
        cost_price: parseFloat(result.product.cost_price)
      },
      user: result.user
    }));
  } catch (error) {
    console.error('Get all transactions failed:', error);
    throw error;
  }
};