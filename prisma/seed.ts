import { resetData } from './seed-data.js';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set.');
await resetData(process.env.DATABASE_URL);
console.log('Every table was emptied and the data of spec/seed.json loaded.');
