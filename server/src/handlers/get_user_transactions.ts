import { db } from '../db';
import { transactionsTable, productsTable, usersTable } from '../db/schema';
import { type GetUserTransactionsInput, type TransactionWithDetails } from '../schema';
import { eq, desc, and, SQL } from 'drizzle-orm';

export async function getUserTransactions(currentUserId: number, input?: GetUserTransactionsInput): Promise<TransactionWithDetails[]> {
  try {
    // First, check if current user is admin by querying their record
    const currentUser = await db.select({ is_admin: usersTable.is_admin })
      .from(usersTable)
      .where(eq(usersTable.id, currentUserId))
      .execute();

    const isAdmin = currentUser[0]?.is_admin || false;

    // Build conditions array for filtering
    const conditions: SQL<unknown>[] = [];

    // Apply user filtering based on permissions
    if (isAdmin) {
      // Admin can see all transactions OR specific user's transactions if user_id provided
      if (input?.user_id) {
        conditions.push(eq(transactionsTable.user_id, input.user_id));
      }
      // If no user_id provided, show all transactions (no user filter added)
    } else {
      // Non-admin users can ONLY see their own transactions, regardless of input.user_id
      conditions.push(eq(transactionsTable.user_id, currentUserId));
    }

    // Apply status filter if provided
    if (input?.status) {
      conditions.push(eq(transactionsTable.status, input.status));
    }

    // Apply pagination values
    const limit = input?.limit || 50; // Default limit
    const offset = input?.offset || 0; // Default offset

    // Build query using a more compatible pattern for TypeScript
    const baseQuery = db
      .select({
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
        // User fields (limited for privacy)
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

    // Execute query with all conditions, ordering, and pagination in one go
    const results = await baseQuery
      .where(conditions.length === 0 ? undefined : (conditions.length === 1 ? conditions[0] : and(...conditions)))
      .orderBy(desc(transactionsTable.created_at))
      .limit(limit)
      .offset(offset)
      .execute();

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
        denomination: parseFloat(result.product.denomination), // Convert numeric to number
        price: parseFloat(result.product.price), // Convert numeric to number
        cost_price: parseFloat(result.product.cost_price) // Convert numeric to number
      },
      user: result.user
    }));
  } catch (error) {
    console.error('Failed to get user transactions:', error);
    throw error;
  }
}