import { db } from '../db';
import { transactionsTable, productsTable } from '../db/schema';
import { type CreateTransactionInput, type Transaction } from '../schema';
import { eq } from 'drizzle-orm';

export async function createTransaction(userId: number, input: CreateTransactionInput): Promise<Transaction> {
  try {
    // 1. Validate that the product exists and is active
    const products = await db.select()
      .from(productsTable)
      .where(eq(productsTable.id, input.product_id))
      .execute();

    if (products.length === 0) {
      throw new Error('Product not found');
    }

    const product = products[0];
    
    if (!product.is_active) {
      throw new Error('Product is not active');
    }

    // 2. Get product price for amount calculation
    const amount = parseFloat(product.price);

    // 3. Create transaction record in database with PENDING status
    const result = await db.insert(transactionsTable)
      .values({
        user_id: userId,
        product_id: input.product_id,
        customer_identifier: input.customer_identifier,
        amount: amount.toString(), // Convert number to string for numeric column
        status: 'PENDING',
        provider_transaction_id: null,
        provider_response: null,
        notes: input.notes || null
      })
      .returning()
      .execute();

    const transaction = result[0];

    // 4. TODO: Initiate mock API call to Digiflazz-like provider
    // This would be handled by a separate service/background process

    // Convert numeric fields back to numbers before returning
    return {
      ...transaction,
      amount: parseFloat(transaction.amount) // Convert string back to number
    };
  } catch (error) {
    console.error('Transaction creation failed:', error);
    throw error;
  }
}