import { describe, expect, it } from '@jest/globals';
import { readVariables, writeVariables } from './variables';

const content = '# keep\nA=1\nB = "two words"\n\n# name: Job\n@daily true\n';

describe('readVariables', () => {
  it('lists them in file order, without quotes', () => {
    expect(readVariables(content)).toEqual([
      { name: 'A', value: '1' },
      { name: 'B', value: 'two words' },
    ]);
  });
});

describe('writeVariables', () => {
  it('leaves an unchanged file as it was', () => {
    expect(writeVariables(content, readVariables(content))).toBe(content);
  });

  it('changes, removes and adds, keeping everything else', () => {
    expect(
      writeVariables(content, [
        { name: 'B', value: 'new' },
        { name: 'C', value: '' },
        { name: 'D', value: ' padded ' },
      ])
    ).toBe('# keep\nB=new\n\nC=""\nD=" padded "\n# name: Job\n@daily true\n');
  });

  it('adds to a file without jobs or a final newline', () => {
    expect(writeVariables('# x', [{ name: 'A', value: '1' }])).toBe(
      '# x\nA=1\n'
    );
  });

  it.each([
    [[{ name: 'A B', value: '1' }]],
    [[{ name: '', value: '1' }]],
    [[{ name: 'A', value: 'x\ny' }]],
    [
      [
        { name: 'A', value: '1' },
        { name: 'A', value: '2' },
      ],
    ],
  ])('refuses %p', (variables) => {
    expect(() => writeVariables(content, variables)).toThrow();
  });
});
