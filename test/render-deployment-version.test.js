const test = require('node:test');
const assert = require('node:assert/strict');
const {
    getRenderDeployments,
    getLatestLiveDeployment,
    countSuccessfulDeploymentsSince,
    formatDeploymentVersion
} = require('../utils/render-deployment-version');

test('formats deployment count as a patch version starting at V1.1.0', () => {
    assert.equal(formatDeploymentVersion(0), 'V1.1.0');
    assert.equal(formatDeploymentVersion(1), 'V1.1.1');
    assert.equal(formatDeploymentVersion(12), 'V1.1.12');
});

test('counts successful deploys after the baseline and ignores failed deploys', () => {
    const baseline = { id: 'base', createdAt: '2026-11-25T10:00:00.000Z' };
    const deployments = [
        { id: 'new-live', status: 'live', createdAt: '2026-11-25T12:00:00.000Z' },
        { id: 'old-deactivated', status: 'deactivated', createdAt: '2026-11-25T11:00:00.000Z' },
        { id: 'failed', status: 'update_failed', createdAt: '2026-11-25T13:00:00.000Z' },
        { id: 'base', status: 'deactivated', createdAt: baseline.createdAt },
        { id: 'older', status: 'deactivated', createdAt: '2026-11-25T09:00:00.000Z' }
    ];

    assert.equal(countSuccessfulDeploymentsSince(deployments, baseline), 2);
});

test('selects the latest live deployment as the initial baseline', () => {
    const deployments = [
        { id: 'older-live', status: 'live', createdAt: '2026-11-25T10:00:00.000Z' },
        { id: 'failed', status: 'update_failed', createdAt: '2026-11-25T12:00:00.000Z' },
        { id: 'latest-live', status: 'live', createdAt: '2026-11-25T11:00:00.000Z' }
    ];

    assert.equal(getLatestLiveDeployment(deployments).id, 'latest-live');
});

test('paginates Render deployment results using the returned cursor', async () => {
    const requests = [];
    const pages = [
        [{ deploy: { id: 'first', status: 'live' }, cursor: 'next-page' }],
        [{ deploy: { id: 'second', status: 'deactivated' }, cursor: null }]
    ];
    const fetchImpl = async (url, options) => {
        requests.push({ url, options });
        return { ok: true, json: async () => pages[requests.length - 1] };
    };

    const deployments = await getRenderDeployments({
        apiKey: 'test-key',
        serviceId: 'srv/test',
        createdAfter: '2026-11-25T10:00:00.000Z',
        fetchImpl
    });

    assert.deepEqual(deployments.map(deployment => deployment.id), ['first', 'second']);
    assert.match(requests[0].url, /services\/srv%2Ftest\/deploys\?/);
    assert.match(requests[0].url, /createdAfter=2026-11-25T10%3A00%3A00.000Z/);
    assert.match(requests[1].url, /cursor=next-page/);
    assert.equal(requests[0].options.headers.Authorization, 'Bearer test-key');
});

test('reports Render API errors instead of returning an empty history', async () => {
    await assert.rejects(
        getRenderDeployments({
            apiKey: 'test-key',
            serviceId: 'srv-test',
            fetchImpl: async () => ({ ok: false, status: 403 })
        }),
        /HTTP 403/
    );
});
