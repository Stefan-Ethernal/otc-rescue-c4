-- On its own, because PostgreSQL does not let the transaction that adds a value to an enum use it as well.
ALTER TYPE "case_status" ADD VALUE 'PARTIALLY_SETTLED' BEFORE 'SETTLED';
