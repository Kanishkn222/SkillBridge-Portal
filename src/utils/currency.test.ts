import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCompensationINR, formatINRNumber, parseINRAmount } from './currency';

test('formatINRNumber formats numbers using Indian numbering system', () => {
  assert.equal(formatINRNumber(25000), '25,000');
  assert.equal(formatINRNumber(800000), '8,00,000');
  assert.equal(formatINRNumber(1250000), '12,50,000');
});

test('formatCompensationINR appends /month for internships and /year for full-time', () => {
  assert.equal(formatCompensationINR(25000, 'Internship'), '₹25,000/month');
  assert.equal(formatCompensationINR(800000, 'Full-Time'), '₹8,00,000/year');
});

test('parseINRAmount extracts numeric rupees cleanly', () => {
  assert.equal(parseINRAmount('₹25,000/month'), 25000);
  assert.equal(parseINRAmount('₹8,00,000/year'), 800000);
  assert.equal(parseINRAmount('45000'), 45000);
  assert.equal(parseINRAmount(''), null);
});
