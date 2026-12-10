import { startOfMonth, format, endOfMonth } from 'date-fns-jalali';
const date = new Date('2024-03-25'); // Farvardin
console.log(format(startOfMonth(date), 'yyyy-MM-dd'));
console.log(format(endOfMonth(date), 'yyyy-MM-dd'));
