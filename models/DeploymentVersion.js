const mongoose = require('mongoose');

const DeploymentVersionSchema = new mongoose.Schema({
    _id: { type: String, default: 'site' },
    baselineDeployId: { type: String, required: true },
    baselineCreatedAt: { type: Date, required: true },
    observedDeploymentIds: { type: [String], default: [] }
}, {
    collection: 'deployment_version_state',
    versionKey: false
});

module.exports = mongoose.models.DeploymentVersion
    || mongoose.model('DeploymentVersion', DeploymentVersionSchema);
