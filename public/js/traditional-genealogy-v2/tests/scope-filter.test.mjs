import test from 'node:test';
import assert from 'node:assert/strict';
import { filterMembersForTraditionalScope } from '../scope-filter.mjs';

test('all scope keeps the complete source list', () => {
    const members = [{ id: 'one' }, { id: 'two' }];

    assert.deepEqual(filterMembersForTraditionalScope(members, { scope: 'all' }), members);
});

test('branch scope includes its members and required ancestors, but not other branches', () => {
    const members = [
        { id: 'founder', branch: '0' },
        { id: 'branch-parent', branch: '1', fid: 'founder' },
        { id: 'branch-child', branch: '1', fid: 'branch-parent' },
        { id: 'other-branch', branch: '2', fid: 'founder' }
    ];

    assert.deepEqual(
        filterMembersForTraditionalScope(members, { scope: 'branch', branch: '1' })
            .map(member => member.id),
        ['founder', 'branch-parent', 'branch-child']
    );
});

test('generation scope keeps the selected generation and its spouses, without ancestors', () => {
    const members = [
        { id: 'parent', generation: 1 },
        { id: 'member', generation: 2, fid: 'parent', pid: 'spouse' },
        { id: 'spouse', generation: 2 },
        { id: 'other', generation: 3 }
    ];

    assert.deepEqual(
        filterMembersForTraditionalScope(members, { scope: 'generation', generation: '2' })
            .map(member => member.id),
        ['member', 'spouse']
    );
});

test('filtered scopes reject missing choices and empty matches', () => {
    assert.throws(
        () => filterMembersForTraditionalScope([], { scope: 'branch', branch: '1' }),
        /Không tìm thấy thành viên/
    );
    assert.throws(
        () => filterMembersForTraditionalScope([], { scope: 'generation', generation: '0' }),
        /Hãy chọn một đời/
    );
});
