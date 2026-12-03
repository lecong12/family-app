const test = require('node:test');
const assert = require('node:assert/strict');
const {
    getVercelDeployments,
    getLatestProductionDeployment,
    countSuccessfulDeploymentsSince,
    countObservedDeployments,
    formatDeploymentVersion
} = require('../utils/vercel-deployment-version');

test('rolls patch version over to the next minor after nine', () => {
    assert.equal(formatDeploymentVersion(0), 'V 1.1.0');
    assert.equal(formatDeploymentVersion(1), 'V 1.1.1');
    assert.equal(formatDeploymentVersion(9), 'V 1.1.9');
    assert.equal(formatDeploymentVersion(10), 'V 1.2.0');
    assert.equal(formatDeploymentVersion(19), 'V 1.2.9');
    assert.equal(formatDeploymentVersion(20), 'V 1.3.0');
});

test('counts successful production deploys after the baseline only', () => {
    const baseline = { id: 'base', createdAt: 1764064800000 };
    const deployments = [
        { uid: 'new-ready', target: 'production', readyState: 'READY', created: 1764072000000 },
        { uid: 'old-ready', target: 'production', readyState: 'READY', created: 1764068400000 },
        { uid: 'failed', target: 'production', readyState: 'ERROR', created: 1764075600000 },
        { uid: 'preview', target: 'preview', readyState: 'READY', created: 1764079200000 },
        { uid: 'base', target: 'production', readyState: 'READY', created: baseline.createdAt }
    ];

    assert.equal(countSuccessfulDeploymentsSince(deployments, baseline), 2);
});

test('counts each observed production deployment once without requiring Vercel API access', async () => {
    let state = null;
    const DeploymentVersion = {
        findOneAndUpdate: (filter, update) => {
            assert.deepEqual(filter, { _id: 'site' });
            if (!state) {
                state = {
                    ...update.$setOnInsert,
                    observedDeploymentIds: []
                };
            }
            if (!state.observedDeploymentIds.includes(update.$addToSet.observedDeploymentIds)) {
                state.observedDeploymentIds.push(update.$addToSet.observedDeploymentIds);
            }
            return {
                lean: async () => ({
                    ...state,
                    observedDeploymentIds: [...state.observedDeploymentIds]
                })
            };
        }
    };

    assert.equal(await countObservedDeployments({ DeploymentVersion, deploymentId: 'deploy-a' }), 0);
    assert.equal(await countObservedDeployments({ DeploymentVersion, deploymentId: 'deploy-a' }), 0);
    assert.equal(await countObservedDeployments({ DeploymentVersion, deploymentId: 'deploy-b' }), 1);
    assert.equal(await countObservedDeployments({ DeploymentVersion, deploymentId: 'deploy-c' }), 2);
});

test('selects the latest ready production deployment as the initial baseline', () => {
    const deployments = [
        { uid: 'older', target: 'production', readyState: 'READY', created: 1764064800000 },
        { uid: 'preview', target: 'preview', readyState: 'READY', created: 1764079200000 },
        { uid: 'failed', target: 'production', readyState: 'ERROR', created: 1764075600000 },
        { uid: 'latest', target: 'production', readyState: 'READY', created: 1764072000000 }
    ];

    assert.equal(getLatestProductionDeployment(deployments).uid, 'latest');
});

test('paginates Vercel deployment results and applies production filters', async () => {
    const requests = [];
    const pages = [
        {
            deployments: [{ uid: 'first', target: 'production', readyState: 'READY' }],
            pagination: { next: 1764064800000 }
        },
        {
            deployments: [{ uid: 'second', target: 'production', readyState: 'READY' }],
            pagination: { next: null }
        }
    ];
    const fetchImpl = async (url, options) => {
        requests.push({ url, options });
        return { ok: true, json: async () => pages[requests.length - 1] };
    };

    const deployments = await getVercelDeployments({
        accessToken: 'test-token',
        projectId: 'prj-test',
        teamId: 'team-test',
        since: 1764061200000,
        fetchImpl
    });

    assert.deepEqual(deployments.map(deployment => deployment.uid), ['first', 'second']);
    assert.match(requests[0].url, /projectId=prj-test/);
    assert.match(requests[0].url, /target=production/);
    assert.match(requests[0].url, /state=READY/);
    assert.match(requests[0].url, /since=1764061200000/);
    assert.match(requests[1].url, /until=1764064800000/);
    assert.match(requests[0].url, /teamId=team-test/);
    assert.equal(requests[0].options.headers.Authorization, 'Bearer test-token');
});

test('reports Vercel API errors instead of returning an empty history', async () => {
    await assert.rejects(
        getVercelDeployments({
            accessToken: 'test-token',
            projectId: 'prj-test',
            fetchImpl: async () => ({ ok: false, status: 403 })
        }),
        /HTTP 403/
    );
});
