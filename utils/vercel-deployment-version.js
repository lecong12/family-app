const { version: INITIAL_VERSION } = require('../package.json');

async function getVercelDeployments({
    accessToken,
    projectId,
    teamId,
    since,
    fetchImpl = globalThis.fetch,
    maxPages = Infinity
}) {
    if (!accessToken) throw new Error('VERCEL_ACCESS_TOKEN is not configured.');
    if (!projectId) throw new Error('VERCEL_PROJECT_ID is not available.');
    if (typeof fetchImpl !== 'function') throw new Error('Fetch is not available.');

    const deployments = [];
    const seenCursors = new Set();
    let until = null;
    let pageCount = 0;

    do {
        const query = new URLSearchParams({
            projectId,
            target: 'production',
            state: 'READY',
            limit: '100'
        });
        if (teamId) query.set('teamId', teamId);
        if (since !== undefined) query.set('since', String(since));
        if (until !== null) query.set('until', String(until));

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        let response;
        try {
            response = await fetchImpl(`https://api.vercel.com/v7/deployments?${query}`, {
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    Accept: 'application/json'
                },
                signal: controller.signal
            });
        } finally {
            clearTimeout(timeout);
        }

        if (!response.ok) {
            throw new Error(`Vercel API returned HTTP ${response.status} while reading deployments.`);
        }

        const result = await response.json();
        if (!result || !Array.isArray(result.deployments)) {
            throw new Error('Vercel API returned an invalid deployment list.');
        }

        for (const deployment of result.deployments) {
            if (!deployment || typeof deployment.uid !== 'string') {
                throw new Error('Vercel API returned an invalid deployment record.');
            }
            deployments.push(deployment);
        }

        pageCount += 1;
        const nextCursor = result.pagination && result.pagination.next;
        if (nextCursor === null || nextCursor === undefined || pageCount >= maxPages) break;
        if (seenCursors.has(nextCursor)) throw new Error('Vercel API repeated a deployment cursor.');
        seenCursors.add(nextCursor);
        until = nextCursor;
    } while (true);

    return deployments;
}

function getLatestProductionDeployment(deployments) {
    const productionDeployments = deployments
        .filter(deployment =>
            deployment.target === 'production' && deployment.readyState === 'READY'
        )
        .map(deployment => ({
            ...deployment,
            createdAtTime: Number(deployment.created)
        }))
        .filter(deployment => Number.isFinite(deployment.createdAtTime))
        .sort((a, b) => b.createdAtTime - a.createdAtTime);

    if (!productionDeployments.length) {
        throw new Error('Vercel API did not return a ready production deployment.');
    }

    return productionDeployments[0];
}

function countSuccessfulDeploymentsSince(deployments, baseline) {
    const baselineTime = new Date(baseline.createdAt).getTime();
    if (!baseline.id || !Number.isFinite(baselineTime)) {
        throw new Error('The deployment version baseline is invalid.');
    }

    return deployments.filter(deployment =>
        deployment.uid !== baseline.id
        && deployment.target === 'production'
        && deployment.readyState === 'READY'
        && Number.isFinite(Number(deployment.created))
        && Number(deployment.created) > baselineTime
    ).length;
}

async function countObservedDeployments({ DeploymentVersion, deploymentId, now = new Date() }) {
    const observedDeploymentId = String(deploymentId || '').trim();
    if (!DeploymentVersion || !observedDeploymentId) {
        throw new Error('A deployment model and deployment ID are required.');
    }

    const state = await DeploymentVersion.findOneAndUpdate(
        { _id: 'site' },
        {
            $setOnInsert: {
                baselineDeployId: observedDeploymentId,
                baselineCreatedAt: now
            },
            $addToSet: { observedDeploymentIds: observedDeploymentId }
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();

    if (!state?.baselineDeployId) {
        throw new Error('The deployment version state is missing its baseline.');
    }

    const deploymentIds = new Set([
        state.baselineDeployId,
        ...(Array.isArray(state.observedDeploymentIds) ? state.observedDeploymentIds : [])
    ]);
    return deploymentIds.size - 1;
}

function formatDeploymentVersion(patch) {
    if (!Number.isSafeInteger(patch) || patch < 0) {
        throw new Error('The deployment version counter is invalid.');
    }

    const [major, baseMinor, basePatch] = INITIAL_VERSION.split('.');
    const initialMinor = Number(baseMinor);
    const initialPatch = Number(basePatch);
    if (!Number.isSafeInteger(initialMinor) || initialMinor < 0
        || !Number.isSafeInteger(initialPatch) || initialPatch < 0) {
        throw new Error('The initial application version is invalid.');
    }

    const totalPatch = initialPatch + patch;
    const minor = initialMinor + Math.floor(totalPatch / 10);
    const currentPatch = totalPatch % 10;

    return `V ${major}.${minor}.${currentPatch}`;
}

module.exports = {
    INITIAL_VERSION,
    getVercelDeployments,
    getLatestProductionDeployment,
    countSuccessfulDeploymentsSince,
    countObservedDeployments,
    formatDeploymentVersion
};
