import test from 'node:test';
import assert from 'node:assert/strict';
import { displayMember } from '../data-adapter.mjs';

const display = { birthYear: false, deathYear: false, generation: true };

test('shows only the last three name words through generation five', () => {
    [1, 5].forEach(generation => {
        const result = displayMember(
            { id: '1', full_name: 'Lê Công Thị Minh Anh' },
            display,
            generation
        );
        assert.equal(result.name, 'Thị Minh Anh');
    });
});

test('keeps full names after generation five and short names unchanged', () => {
    assert.equal(
        displayMember({ id: '1', full_name: 'Lê Công Thị Minh Anh' }, display, 6).name,
        'Lê Công Thị Minh Anh'
    );
    assert.equal(
        displayMember({ id: '2', full_name: 'Lê Văn An' }, display, 2).name,
        'Lê Văn An'
    );
});
