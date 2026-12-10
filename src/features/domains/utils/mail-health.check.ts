import assert from 'node:assert/strict';
import type { DomainRecordItem } from '../types/domains.types.ts';
import { computeMailHealth } from './mail-health.utils.ts';

function rec(partial: Partial<DomainRecordItem> & Pick<DomainRecordItem, 'id' | 'name' | 'type' | 'content'>): DomainRecordItem {
  return {
    domainName: 'example.com',
    subdomain: partial.name === 'example.com' ? '@' : partial.name.replace('.example.com', ''),
    ttl: 1,
    proxied: false,
    ...partial,
  };
}

// 1. Different hostnames each having 1 SPF record -> Good
{
  const health = computeMailHealth('example.com', [
    rec({ id: '1', name: 'example.com', type: 'TXT', content: 'v=spf1 mx ~all' }),
    rec({ id: '2', name: 'sub.example.com', type: 'TXT', content: 'v=spf1 a ~all' }),
    rec({ id: '3', name: 'bounce.example.com', type: 'TXT', content: 'v=spf1 -all' }),
  ]);
  assert.equal(health.checks.spf.status, 'good', 'Different hostnames each with 1 SPF should be Good');
}

// 2. One hostname with 2 SPF records -> Needs attention naming that hostname
{
  const health = computeMailHealth('example.com', [
    rec({ id: '1', name: 'example.com', type: 'TXT', content: 'v=spf1 mx ~all' }),
    rec({ id: '2', name: 'sub.example.com', type: 'TXT', content: 'v=spf1 a ~all' }),
    rec({ id: '3', name: 'sub.example.com', type: 'TXT', content: 'v=spf1 ip4:203.0.113.10 ~all' }),
  ]);
  assert.equal(health.checks.spf.status, 'needs_attention');
  assert.deepEqual(health.checks.spf.affectedHostnames, ['sub.example.com']);
  assert.ok(health.checks.spf.suggestedFix?.content.includes('v=spf1'));
}

// 3. Equal MX priorities -> Good (load sharing is valid)
{
  const health = computeMailHealth('example.com', [
    rec({ id: '1', name: 'example.com', type: 'MX', content: 'mx1.example.com', priority: 10 }),
    rec({ id: '2', name: 'example.com', type: 'MX', content: 'mx2.example.com', priority: 10 }),
  ]);
  assert.equal(health.checks.receiving.status, 'good');
}

// 4. Managed MX -> Managed with no Fix
{
  const health = computeMailHealth('example.com', [
    rec({ id: '1', name: 'example.com', type: 'MX', content: 'mx1.example.net', priority: 10, locked: true }),
    rec({ id: '2', name: 'example.com', type: 'MX', content: 'mx1.example.net', priority: 10, locked: true }),
  ]);
  assert.equal(health.checks.receiving.status, 'managed');
  assert.notEqual(health.checks.receiving.action, 'Fix');
}

// 5. Subdomain without _dmarc is not flagged when root has one
{
  const health = computeMailHealth('example.com', [
    rec({ id: '1', name: 'sub.example.com', type: 'MX', content: 'mx.example.com', priority: 10 }),
    rec({ id: '2', name: '_dmarc.example.com', type: 'TXT', content: 'v=DMARC1; p=quarantine;' }),
  ]);
  assert.equal(health.checks.dmarc.status, 'good');
}

console.log('Mail health check passed all 5 scenarios.');
