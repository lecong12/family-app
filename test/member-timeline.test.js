const test = require('node:test');
const assert = require('node:assert/strict');
const { timelineYear, buildDerivedLifeEvents } = require('../utils/member-timeline');

test('timelineYear reads years from common date formats', () => {
    assert.equal(timelineYear('1980-05-12'), 1980);
    assert.equal(timelineYear('12/08/1978'), 1978);
    assert.equal(timelineYear('0'), null);
    assert.equal(timelineYear(''), null);
});

test('buildDerivedLifeEvents combines birth, children, parent death, biography and death', () => {
    const member = {
        id: '10',
        full_name: 'Nguyễn Văn A',
        birth_date: '1950-01-01',
        death_date: '2020-01-01',
        fid: '1',
        mid: '2',
        biography: '- Năm Canh Thân (1980): Tốt nghiệp đại học'
    };
    const members = [
        member,
        { id: '1', full_name: 'Nguyễn Văn B', death_date: '1990-01-01' },
        { id: '2', full_name: 'Trần Thị C', death_date: '2000-01-01' },
        { id: '11', full_name: 'Nguyễn Văn D', birth_date: '1982-01-01', fid: '10' }
    ];
    const events = buildDerivedLifeEvents(member, members);
    assert.deepEqual(events.map(event => event.year), [1950, 1980, 1990, 2000, 1982, 2020].sort((a, b) => a - b));
    assert.ok(events.some(event => event.title === 'Sinh'));
    assert.ok(events.some(event => event.title === 'Sự kiện (Canh Thân)' && event.body === 'Tốt nghiệp đại học'));
    assert.ok(events.some(event => event.title === 'Cha mất'));
    assert.ok(events.some(event => event.title === 'Mẹ mất'));
    assert.ok(events.some(event => event.title === 'Mất'));
});

test('derived life events exclude events outside the member lifetime', () => {
    const member = { id: '20', birth_date: '1980-01-01', death_date: '2000-01-01' };
    const members = [
        member,
        { id: '21', full_name: 'Child born later', birth_date: '2005-01-01', fid: '20' }
    ];
    assert.equal(buildDerivedLifeEvents(member, members).some(event => event.title.includes('Con')), false);
});
