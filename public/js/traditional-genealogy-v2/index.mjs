import { resolveConfig } from './config.mjs';
import { buildFamilyGraph } from './graph-engine.mjs';
import { calculateLayout } from './layout-engine.mjs?v=20261202-all-phai-labels';
import { createA0TilePlan, createContinuousPosterPlan } from './export-plans.mjs';

export function buildTraditionalGenealogyDocument(allMembers, overrides = {}) {
    const config = resolveConfig(
        overrides,
        Array.isArray(allMembers) ? allMembers.length : 0
    );
    const graph = buildFamilyGraph(allMembers);
    const layout = calculateLayout(graph, config);
    const allSourceMembersHaveCards = graph.sourceMemberCount === layout.cards.length;

    if (!allSourceMembersHaveCards && !graph.warnings.some(warning =>
        ['DUPLICATE_ID', 'MISSING_ID', 'INVALID_RECORD'].includes(warning.code)
    )) {
        layout.warnings.push({
            code: 'CARD_COUNT_MISMATCH',
            message: 'Số ô thành viên không khớp số thành viên đầu vào.'
        });
    }

    return {
        config,
        graph,
        layout,
        integrity: {
            sourceMemberCount: graph.sourceMemberCount,
            validUniqueMemberCount: graph.members.length,
            cardCount: layout.cards.length,
            duplicateIds: graph.duplicateIds,
            missingIdCount: graph.missingIdIndices.length,
            invalidRecordCount: graph.invalidRecordIndices.length,
            allValidMembersHaveCards: graph.members.length === layout.cards.length,
            allSourceMembersHaveCards
        }
    };
}

export { createA0TilePlan, createContinuousPosterPlan };
export { filterMembersForTraditionalScope } from './scope-filter.mjs';
export { resolveConfig } from './config.mjs';
export { buildFamilyGraph } from './graph-engine.mjs';
export { calculateLayout } from './layout-engine.mjs';
export { displayMember, yearPart } from './data-adapter.mjs';
