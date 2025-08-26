import { db } from '../db';
import { transactionsTable } from '../db/schema';
import { type UpdateTransactionStatusInput, type Transaction } from '../schema';
import { eq, sql } from 'drizzle-orm';

export const updateTransactionStatus = async (input: UpdateTransactionStatusInput): Promise<Transaction | null> => {
  try {
    // Build the update object with only provided fields
    const updateData: any = {
      status: input.status,
      updated_at: sql`NOW()` // Ensure updated_at is set to current timestamp
    };

    // Add optional fields only if provided
    if (input.provider_transaction_id !== undefined) {
      updateData.provider_transaction_id = input.provider_transaction_id;
    }

    if (input.provider_response !== undefined) {
      updateData.provider_response = input.provider_response;
    }

    if (input.notes !== undefined) {
      updateData.notes = input.notes;
    }

    // Update the transaction
    const result = await db.update(transactionsTable)
      .set(updateData)
      .where(eq(transactionsTable.id, input.id))
      .returning()
      .execute();

    if (result.length === 0) {
      return null; // Transaction not found
    }

    // Convert numeric fields back to numbers before returning
    const transaction = result[0];
    return {
      ...transaction,
      amount: parseFloat(transaction.amount) // Convert string back to number
    };
  } catch (error) {
    console.error('Transaction status update failed:', error);
    throw error;
  }
};