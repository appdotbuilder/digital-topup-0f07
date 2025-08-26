import { db } from '../db';
import { transactionsTable, productsTable, usersTable } from '../db/schema';
import { type TransactionWithDetails } from '../schema';
import { eq, and } from 'drizzle-orm';

export async function getTransactionById(userId: number, transactionId: number, isAdmin: boolean = false): Promise<TransactionWithDetails | null> {
  try {
    // Build the base query with joins to get related data
    const baseQuery = db.select({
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
      
      // User fields (limited for security)
      user: {
        id: usersTable.id,
        email: usersTable.email,
        first_name: usersTable.first_name,
        last_name: usersTable.last_name
      }
    })
    .from(transactionsTable)
    .innerJoin(productsTable, eq(transactionsTable.product_id, productsTable.id))
    .innerJoin(usersTable, eq(transactionsTable.user_id, usersTable.id));

    // Apply filtering conditions
    const query = isAdmin
      ? baseQuery.where(eq(transactionsTable.id, transactionId))
      : baseQuery.where(
          and(
            eq(transactionsTable.id, transactionId),
            eq(transactionsTable.user_id, userId)
          )
        );

    const results = await query.execute();

    if (results.length === 0) {
      return null;
    }

    const result = results[0];

    // Convert numeric fields back to numbers and construct the response
    return {
      id: result.id,
      user_id: result.user_id,
      product_id: result.product_id,
      customer_identifier: result.customer_identifier,
      amount: parseFloat(result.amount),
      status: result.status,
      provider_transaction_id: result.provider_transaction_id,
      provider_response: result.provider_response,
      notes: result.notes,
      created_at: result.created_at,
      updated_at: result.updated_at,
      product: {
        id: result.product.id,
        name: result.product.name,
        description: result.product.description,
        category: result.product.category,
        provider: result.product.provider,
        denomination: parseFloat(result.product.denomination),
        price: parseFloat(result.product.price),
        cost_price: parseFloat(result.product.cost_price),
        is_active: result.product.is_active,
        sort_order: result.product.sort_order,
        created_at: result.product.created_at,
        updated_at: result.product.updated_at
      },
      user: {
        id: result.user.id,
        email: result.user.email,
        first_name: result.user.first_name,
        last_name: result.user.last_name
      }
    };
  } catch (error) {
    console.error('Get transaction by ID failed:', error);
    throw error;
  }
}