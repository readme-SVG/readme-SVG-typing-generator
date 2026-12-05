'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/index');
const animations = require('../api/animations/index');

function request(query = {}, url = '/api', method = 'GET') {
    const response = {
        headers: {}, statusCode: 200,
        setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
        status(code) { this.statusCode = code; return this; },
        send(body) { this.body = body; return this; },
    };
    handler({ query, url, method }, response);
    return response;
}

test('escapes user text and removes invalid XML characters', () => {
    const res = request({ lines: '<script>\u0000&' });
    assert.equal(res.statusCode, 200);
    assert.match(res.body, /&lt;script&gt;&amp;/);
    assert.doesNotMatch(res.body, /<script>|\u0000/);
    assert.match(res.headers['content-security-policy'], /sandbox/);
});

test('preserves encoded separators, plus signs and percent signs', () => {
    const res = request({ lines: 'a;b;c+d;100%' }, '/api?lines=a%3Bb;c%2Bd;100%25');
    assert.match(res.body, /a;b/);
    assert.match(res.body, /c\+d/);
    assert.match(res.body, /100%/);
});

test('renders supplementary Unicode characters in character animations', () => {
    for (const animation of ['wave', 'matrix']) {
        const res = request({ animation, lines: '😀' });
        assert.match(res.body, /😀/);
        assert.doesNotMatch(res.body, /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u);
    }
});

test('all animations render with bounded, sanitized options', () => {
    for (const animation of Object.keys(animations)) {
        const res = request({ animation, lines: 'hello;world', width: '99999', font: 'constructor', letterSpacing: '\"><script>' });
        assert.equal(res.statusCode, 200, animation);
        assert.match(res.body, /width="1200"/);
        assert.doesNotMatch(res.body, /<script>|function Object/);
    }
});

test('rejects unsupported methods and avoids caching randomized output', () => {
    assert.equal(request({}, '/api', 'POST').statusCode, 405);
    assert.equal(request({ random: 'true' }).headers['cache-control'], 'no-store');
});
