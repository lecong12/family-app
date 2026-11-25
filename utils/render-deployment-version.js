const { version: INITIAL_VERSION } = require('../package.json');
const SUCCESSFUL_DEPLOY_STATUSES = new Set(['live', 'deactivated']);

async function getRenderDeployments({
    apiKey,
    serviceId,
    createdAfter,
    status,
    fetchImpl = globalThis.fetch,
    maxPages = Infinity
}) {
    if (!apiKey) throw new Error('RENDER_API_KEY is not configured.');
    if (!serviceId) throw new Error('RENDER_SERVICE_ID is not available.');
    if (typeof fetchImpl !== 'function') throw new Error('Fetch is not available.');

    const deployments = [];
    const seenCursors = new Set();
    let cursor = null;
    let pageCount = 0;

    do {
        const query = new URLSearchParams({ limit: '100' });
        if (createdAfter) query.set('createdAfter', createdAfter);
        if (status) query.set('status', status);
        if (cursor) query.set('cursor', cursor);

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        let response;
        try {
            response = await fetchImpl(
                `https://api.render.com/v1/services/${encodeURIComponent(serviceId)}/deploys?${query}`,
                {
                    headers: {
                        Authorization: `Bearer ${apiKey}`,
                        Accept: 'application/json'
                    },
                    signal: controller.signal
                }
            );
        } finally {
            clearTimeout(timeout);
        }

        if (!response.ok) {
            throw new Error(`Render API returned HTTP ${response.status} while reading deployments.`);
        }

        const page = await response.json();
        if (!Array.isArray(page)) throw new Error('Render API returned an invalid deployment list.');

        for (const item of page) {
            const deployment = item && (item.deploy || item);
            if (!deployment || typeof deployment.id !== 'string') {
                throw new Error('Render API returned an invalid deployment record.');
            }
            deployments.push(deployment);
        }

        pageCount += 1;
        const lastItem = page[page.length - 1];
        const nextCursor = lastItem && lastItem.cursor;
        if (!nextCursor || pageCount >= maxPages) break;
        if (seenCursors.has(nextCursor)) throw new Error('Render API repeated a deployment cursor.');
        seenCursors.add(nextCursor);
        cursor = nextCursor;
    } while (true);

    return deployments;
}

function getLatestLiveDeployment(deployments) {
    const liveDeployments = deployments
        .filter(deployment => deployment.status === 'live')
        .map(deployment => ({
            ...deployment,
            createdAtTime: new Date(deployment.createdAt).getTime()
        }))
        .filter(deployment => Number.isFinite(deployment.createdAtTime))
        .sort((a, b) => b.createdAtTime - a.createdAtTime);

    if (!liveDeployments.length) {
        throw new Error('Render API did not return a live deployment with a valid creation time.');
    }

    return liveDeployments[0];
}

function countSuccessfulDeploymentsSince(deployments, baseline) {
    const baselineTime = new Date(baseline.createdAt).getTime();
    if (!baseline.id || !Number.isFinite(baselineTime)) {
        throw new Error('The deployment version baseline is invalid.');
    }

    return deployments.filter(deployment => {
        const createdAt = new Date(deployment.createdAt).getTime();
        return deployment.id !== baseline.id
            && Number.isFinite(createdAt)
            && createdAt > baselineTime
            && SUCCESSFUL_DEPLOY_STATUSES.has(deployment.status);
    }).length;
}

function formatDeploymentVersion(patch) {
    if (!Number.isSafeInteger(patch) || patch < 0) {
        throw new Error('The deployment version counter is invalid.');
    }

    const [major, minor, basePatch] = INITIAL_VERSION.split('.');
    const initialPatch = Number(basePatch);
    if (!Number.isSafeInteger(initialPatch) || initialPatch < 0) {
        throw new Error('The initial application version is invalid.');
    }

    return `V${major}.${minor}.${initialPatch + patch}`;
}

module.exports = {
    INITIAL_VERSION,
    getRenderDeployments,
    getLatestLiveDeployment,
    countSuccessfulDeploymentsSince,
    formatDeploymentVersion
};
