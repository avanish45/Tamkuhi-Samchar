import test from 'node:test';
import assert from 'node:assert/strict';
import { splitTitle, isDuplicate, tokens, buildPostHtml, slugAge } from './lib.js';

test('splitTitle separates publisher', () => {
  const r = splitTitle('खड्डा पुलिस ने 29 पेटी शराब पकड़ी - Dainik Jagran');
  assert.equal(r.publisher, 'Dainik Jagran');
  assert.ok(r.title.startsWith('खड्डा'));
});

test('near-duplicate headlines are detected', () => {
  const known = [tokens('कुशीनगर में 482 किलो गांजा बरामद, एक तस्कर गिरफ्तार')];
  assert.equal(isDuplicate('कुशीनगर में 482 किलो गांजा बरामद एक तस्कर गिरफ्तार', known), true);
  assert.equal(isDuplicate('तमकुही में बिजली कटौती से लोग परेशान', known), false);
});

test('post html escapes and attributes source', () => {
  const h = buildPostHtml({ title: 'T', publisher: 'A<b>', link: 'https://x.y/?a=1&b=2', summary: '' });
  assert.ok(h.includes('A&lt;b&gt;'));
  assert.ok(h.includes('rel="nofollow'));
  assert.ok(h.includes('&amp;b=2'));
});

test('slugAge handles bad dates', () => {
  assert.equal(slugAge('nope'), Infinity);
});
