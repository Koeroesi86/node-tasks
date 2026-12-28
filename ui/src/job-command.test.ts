import { execFileSync } from 'child_process';
import { describe, expect, it } from '@jest/globals';
import { joinCommand, splitCommand } from './job-command';

const value = `it's "a" $HOME \`x\` \\ ~ # ; & | * %`;

describe('joinCommand', () => {
  it.each([
    ['printenv GREETING'],
    ['printenv GREETING && true'],
    ['echo "$GREETING"'],
  ])('gives the value as typed to %p', (command) => {
    const joined = joinCommand({
      variables: [{ name: 'GREETING', value }],
      command,
    });

    expect(execFileSync('/bin/sh', ['-c', joined]).toString()).toBe(
      `${value}\n`
    );
    expect(splitCommand(joined)).toEqual({
      variables: [{ name: 'GREETING', value }],
      command,
    });
  });

  it('writes a prefix for a single command', () => {
    const variables = [
      { name: 'A', value: '1' },
      { name: 'B', value: '' },
    ];

    expect(joinCommand({ variables, command: 'run' })).toBe('A=1 B= run');
    expect(joinCommand({ variables, command: 'a; b' })).toBe(
      'export A=1 B=; a; b'
    );
  });

  it('keeps an unchanged command as written', () => {
    const original = 'A="1"   run';

    expect(joinCommand(splitCommand(original), original)).toBe(original);
  });

  it('drops the variables that were removed', () => {
    expect(joinCommand({ variables: [], command: 'run' }, 'A=1 run')).toBe(
      'run'
    );
  });
});

describe('splitCommand', () => {
  it.each([
    ['run --key=value'],
    ['A=$HOME run'],
    ['A="$(date)" run'],
    ['A=~/x run'],
    ['A=1 first && second'],
    ['A=1 && run'],
    ['A=1 echo "$A"'],
    ['A=1'],
    ['export A; run'],
    ['export A=1 && run'],
  ])('leaves %p as it is', (command) => {
    expect(splitCommand(command)).toEqual({ variables: [], command });
  });
});
