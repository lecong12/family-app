const test = require('node:test');
const assert = require('node:assert/strict');
const {
    getRelevantGenealogyMembers,
    isUnsupportedGenealogyAnswer,
    answerGenealogyQuestion
} = require('../utils/genealogy-assistant');
const { answerWithOpenAI } = require('../utils/openai-genealogy');

test('selects only mentioned members and relevant relatives without private profile fields', () => {
    const records = [
        {
            id: 'sang',
            full_name: 'Lê Công Sang',
            gender: 'Nam',
            generation: 10,
            fid: 'ky',
            branch: '1',
            phone: '0123456789',
            address: 'Private address',
            job: 'Private job'
        },
        { id: 'ky', full_name: 'Lê Công Kỷ', gender: 'Nam', generation: 9, fid: 'bien', order: 2 },
        { id: 'ha', full_name: 'Lê Thị Hà Lan', gender: 'Nữ', generation: 10, fid: 'bang' },
        { id: 'bien', full_name: 'Lê Công Biên', gender: 'Nam', generation: 8 },
        { id: 'bang', full_name: 'Lê Công Bằng', gender: 'Nam', generation: 8, fid: 'bien', order: 1 },
        { id: 'unrelated', full_name: 'Trần Văn X', gender: 'Nam', phone: '0987654321' }
    ];

    const context = getRelevantGenealogyMembers(
        'Lê Công Sang và Lê Thị Hà Lan có quan hệ gì?',
        records
    );
    assert.deepEqual(context.map(member => member.id), ['sang', 'ha', 'ky', 'bien', 'bang']);
    assert.ok(context.every(member =>
        !Object.hasOwn(member, 'phone')
        && !Object.hasOwn(member, 'address')
        && !Object.hasOwn(member, 'job')
    ));
    assert.equal(context.find(member => member.id === 'ky').fid, 'bien');
});

test('marks only unsupported local queries for AI fallback', () => {
    const supported = answerGenealogyQuestion('Gia phả có bao nhiêu thành viên?', []);
    const unsupported = answerGenealogyQuestion('Hãy giải thích một khái niệm gia phả chưa hỗ trợ', []);
    assert.equal(isUnsupportedGenealogyAnswer(supported), false);
    assert.equal(isUnsupportedGenealogyAnswer(unsupported), true);
});

test('sends a bounded genealogy prompt to OpenAI and returns its answer', async () => {
    let requestUrl;
    let requestOptions;
    const answer = await answerWithOpenAI('Quan hệ là gì?', [
        { id: '1', full_name: 'Lê Công A', generation: 1 }
    ], {
        apiKey: 'test-key',
        model: 'test-model',
        fetchImpl: async (url, options) => {
            requestUrl = url;
            requestOptions = options;
            return {
                ok: true,
                json: async () => ({
                    choices: [{ message: { content: '  Đây là câu trả lời.  ' } }]
                })
            };
        }
    });

    assert.equal(answer, 'Đây là câu trả lời.');
    assert.equal(requestUrl, 'https://api.openai.com/v1/chat/completions');
    assert.equal(requestOptions.headers.Authorization, 'Bearer test-key');
    const payload = JSON.parse(requestOptions.body);
    assert.equal(payload.model, 'test-model');
    assert.equal(payload.messages[1].content.includes('Quan hệ là gì?'), true);
    assert.equal(payload.messages[1].content.includes('Lê Công A'), true);
    assert.equal(payload.max_tokens, 400);
});

test('surfaces OpenAI errors rather than returning an empty success answer', async () => {
    await assert.rejects(
        answerWithOpenAI('Câu hỏi', [], {
            apiKey: 'test-key',
            fetchImpl: async () => ({
                ok: false,
                status: 429,
                json: async () => ({
                    error: {
                        code: 'insufficient_quota',
                        message: 'You exceeded your current quota.'
                    }
                })
            })
        }),
        /HTTP 429 \(insufficient_quota\): You exceeded your current quota/
    );
    await assert.rejects(
        answerWithOpenAI('Câu hỏi', [], {
            apiKey: 'test-key',
            fetchImpl: async () => ({
                ok: true,
                json: async () => ({ choices: [{ message: { content: ' ' } }] })
            })
        }),
        /empty answer/
    );
});
